import { randomUUID } from 'node:crypto';
import { config } from './config.js';
import { telegram, sendMessage, answerCallback } from './telegram.js';
import { ensureUser, getUser, saveUser, getUsers, incrementUsage, consumeRateLimit, createPendingPayment, attachCheckoutUrl, addFeedback, deleteUserProfile, storageMode } from './store.js';
import { PLANS, effectivePlan, canUseFeature, isTrialActive, isSubscriptionActive, dailyLimitFor } from './plans.js';
import { createCheckout, createTransactionReference } from './billing/flutterwave.js';
import { processVerifiedPayment } from './billing/process-payment.js';
import { FEATURES, FEATURE_BY_COMMAND, CATEGORIES, getCategoryFeatures } from './features/index.js';
import { findAutomaticReply } from './features/auto-replies/index.js';
import { cleanText, hasSensitiveMaterial, isValidEmail, verifyAdminPasskey } from './security.js';
import { telegramUpload } from './telegram.js';
import { setPendingMedia, handlePendingMedia } from './media.js';

const USER_COMMANDS = [
  ['start','Start the bot'],['help','Show help and instructions'],['cancel','Cancel a pending file task'],['categories','Browse feature categories'],
  ['tools','Browse all tools'],['plans','View subscription plans'],['buy','Start a paid subscription'],
  ['status','View account and trial status'],['ai','Ask the AI assistant'],['summarize','Summarise text'],
  ['calc','Calculate an expression'],['weather','Check weather'],['convert','Convert currencies'],
  ['qr','Generate a QR code'],['shorten','Shorten a URL'],['count','Analyse text'],
  ['password','Generate a secure random password'],['uuid','Generate a UUID'],
  ['random','Generate a random number'],['coinflip','Flip a coin'],['dice','Roll dice'],['choose','Choose from a list'],['sportsquiz','Sports quick quiz'],['unit','Convert units'],['slug','Create an SEO slug'],
  ['hash','Create a SHA-256 hash'],['split','Split a bill'],['translate','Translate text'],
  ['ocr','Extract text from an image'],['tts','Convert text to speech'],
  ['transcribe','Transcribe audio or video to text'],['pdfimages','Convert PDF pages to images'],
  ['removebg','Remove an image background'],['frames','Extract screenshots from a video'],
  ['feedback','Send feedback to the administrator'],['contact','Contact support'],['support','Show support contact'],
  ['terms','Read terms of service'],['privacy','Read privacy notice'],['refunds','Read refund policy'],
  ['paysupport','Get payment support'],['id','Show your Telegram ID'],['delete_me','Request account data deletion']
].map(([command,description])=>({command,description}));

const ADMIN_COMMANDS = [
  {command:'admin_login',description:'Admin: unlock protected commands'},
  {command:'admin_logout',description:'Admin: lock admin commands'},
  {command:'stats',description:'Admin: view bot statistics'},
  {command:'grant',description:'Admin: grant a subscription'},
  {command:'revoke',description:'Admin: revoke a subscription'},
  {command:'suspend',description:'Admin: suspend a user'},
  {command:'unsuspend',description:'Admin: restore a user'}
];

function utcNowSql(value = new Date()) { return value.toISOString().slice(0,19).replace('T',' '); }
function isAdminId(id) { return config.adminIds.has(String(id)); }
function isAdminUnlocked(user) {
  if(!isAdminId(user.id)) return false;
  if(!config.adminPasskeySha256) return false;
  return Boolean(user.adminSessionUntil && new Date(user.adminSessionUntil).getTime()>Date.now());
}
function helpText() {
  return `Welcome to ${config.botName}.\n\nUse /categories to browse tools. Send a message like /weather Ibadan, Nigeria or /ai Explain APIs.\n\nFree utilities include calculator, weather, currency, QR codes, URL shortening, text statistics, password and developer tools. Paid tiers add AI, translation and media productivity tools.\n\nCommands: /plans, /status, /feedback, /contact, /terms, /privacy.`;
}
function trialLabel(user) {
  if(isTrialActive(user)) return `7-day trial active until ${new Date(user.trialEndsAt).toUTCString()}`;
  if(isSubscriptionActive(user)) return `${PLANS[user.planCode]?.label || user.planCode} active until ${new Date(user.subscriptionExpiresAt).toUTCString()}`;
  return 'Free plan';
}
function mainMenuKeyboard() {
  return {inline_keyboard:[
    [{text:'Browse categories',callback_data:'menu:categories'},{text:'View plans',callback_data:'menu:plans'}],
    [{text:'Send feedback',callback_data:'menu:feedback'},{text:'Contact support',callback_data:'menu:contact'}]
  ]};
}
async function promptRegistration(chatId, step) {
  const prompts={
    first_name:'Let’s set up your account. What is your first name?',
    last_name:'What is your last name?',
    email:'What email address should be associated with your account?',
    country:'Which country are you currently in? Please enter the country name.',
    terms:'Please read /terms and /privacy. Do you agree to the terms and privacy notice?'
  };
  await sendMessage(chatId,prompts[step]||prompts.first_name,step==='terms'?{reply_markup:{inline_keyboard:[[{text:'I agree',callback_data:'registration:accept'},{text:'I do not agree',callback_data:'registration:decline'}]]}}:{});
}
async function beginTrial(userId) {
  const existing=await getUser(userId);
  if(existing?.registrationCompletedAt) return existing;
  if(existing?.trialStartedAt) {
    // Re-registration after account deletion may restore the profile, but never restart the free trial.
    const acceptedAt=utcNowSql(new Date());
    return saveUser(userId,{registrationStep:'complete',registrationCompletedAt:acceptedAt,termsAcceptedAt:acceptedAt});
  }
  if(!existing || existing.registrationStep!=='terms' || !existing.firstName || !existing.lastName || !existing.email || !existing.country) {
    throw new Error('Complete every registration step before starting the trial.');
  }
  const started=new Date();
  const ends=new Date(started.getTime()+7*24*60*60*1000);
  return saveUser(userId,{
    registrationStep:'complete',
    registrationCompletedAt:utcNowSql(started),
    termsAcceptedAt:utcNowSql(started),
    trialStartedAt:utcNowSql(started),
    trialEndsAt:utcNowSql(ends),
    planCode:'free',
    subscriptionStatus:'trialing',
    isPaid:0
  });
}
async function handleRegistrationMessage(message,user) {
  const chatId=message.chat.id;
  const messageLimit=['feedback','contact'].includes(user.registrationStep)?2000:160;
  let text;
  try { text=cleanText(message.text,messageLimit); }
  catch(error) { await sendMessage(chatId,error.message); return true; }
  switch(user.registrationStep) {
    case 'first_name':
      if(text.length<2) { await sendMessage(chatId,'Please enter a first name with at least 2 characters.'); return true; }
      await saveUser(user.id,{firstName:text.slice(0,80),registrationStep:'last_name'});
      await promptRegistration(chatId,'last_name'); return true;
    case 'last_name':
      if(text.length<2) { await sendMessage(chatId,'Please enter a last name with at least 2 characters.'); return true; }
      await saveUser(user.id,{lastName:text.slice(0,80),registrationStep:'email'});
      await promptRegistration(chatId,'email'); return true;
    case 'email':
      if(!isValidEmail(text)) { await sendMessage(chatId,'That email address does not look valid. Please try again.'); return true; }
      await saveUser(user.id,{email:text.toLowerCase(),registrationStep:'country'});
      await promptRegistration(chatId,'country'); return true;
    case 'country':
      if(text.length<2||text.length>100) { await sendMessage(chatId,'Please enter a valid country name.'); return true; }
      await saveUser(user.id,{country:text.slice(0,100),registrationStep:'terms'});
      await promptRegistration(chatId,'terms'); return true;
    case 'feedback':
    case 'contact':
      if(hasSensitiveMaterial(text)) {
        await sendMessage(chatId,'Your message appears to contain sensitive credentials or payment data. Please remove those details before sending feedback.');
        return true;
      }
      await addFeedback(user.id,`${user.registrationStep.toUpperCase()}: ${text}`);
      await saveUser(user.id,{registrationStep:'complete'});
      for(const adminId of config.adminIds) {
        try { await sendMessage(adminId,`New ${user.registrationStep} from ${user.firstName} ${user.lastName} (ID ${user.id}, @${user.username||'no-username'}):\n\n${text}`); } catch {}
      }
      await sendMessage(chatId,'Thank you. Your message has been sent to the support team.');
      return true;
    default:return false;
  }
}
async function requireRegistration(chatId,user) {
  if(user.registrationCompletedAt && user.termsAcceptedAt) return true;
  await sendMessage(chatId,'Please complete your short registration before using the tools. Send /start to continue.');
  return false;
}
async function checkUserRateLimit(chatId,user) {
  const allowed=await consumeRateLimit(user.id,'messages',config.rateLimitPerMinute,60);
  if(!allowed) await sendMessage(chatId,'You are sending requests too quickly. Please wait a moment and try again.');
  return allowed;
}
async function runFeature(chatId,user,feature,input,rawArgs) {
  if(!canUseFeature(user,feature.code)) {
    await sendMessage(chatId,`${feature.title} is available on a paid plan. Your current plan is ${effectivePlan(user)}. Use /plans to compare plans.`);
    return;
  }
  if(hasSensitiveMaterial(input)) {
    await sendMessage(chatId,'This message appears to contain a password, access token, payment-card number, private key or other sensitive information. I did not forward it to any external service. Remove those details and try again.');
    return;
  }
  const used=await incrementUsage(user.id,feature.code);
  const limit=dailyLimitFor(user);
  if(Number.isFinite(limit)&&used>limit) {
    await sendMessage(chatId,`You have reached the daily allowance for your plan (${limit} requests). It resets at 00:00 UTC. Use /plans to upgrade.`);
    return;
  }
  try {
    let result;
    if(feature.code==='currency') {
      const parts=rawArgs;
      if(parts.length!==3) throw new Error('Usage: /convert amount FROM TO (example: /convert 100 USD NGN)');
      result=await feature.run(parts[0],parts[1],parts[2]);
      await sendMessage(chatId,`${result.amount.toLocaleString('en-US')} ${result.from} = ${result.result.toLocaleString('en-US',{maximumFractionDigits:4})} ${result.to}\nRate: 1 ${result.from} = ${result.rate} ${result.to}\nRate date: ${result.date}\nRates are indicative, not payment quotes.`);
      return;
    }
    if(feature.code==='random') {
      if(rawArgs.length!==2) throw new Error('Usage: /random minimum maximum');
      result=feature.run(rawArgs[0],rawArgs[1]);
    } else if(feature.code==='unit') {
      if(rawArgs.length!==3) throw new Error('Usage: /unit value FROM TO (example: /unit 10 km mi)');
      result=feature.run(rawArgs[0],rawArgs[1],rawArgs[2]);
    } else if(feature.code==='bill-split') {
      if(rawArgs.length<2||rawArgs.length>3) throw new Error('Usage: /split total people [tipPercent]');
      result=feature.run(rawArgs[0],rawArgs[1],rawArgs[2]||'0');
    } else if(feature.code==='ai'||feature.code==='summarize') {
      result=await feature.run(input);
    } else if(feature.code==='translate') {
      const separator=input.indexOf('|');
      if(separator<1) throw new Error('Usage: /translate target-language | text to translate');
      result=await feature.run(input.slice(separator+1).trim(),input.slice(0,separator).trim());
    } else if(feature.code==='password') {
      result=feature.run(rawArgs[0]||'18');
    } else if(feature.code==='uuid') {
      result=feature.run();
    } else {
      result=await feature.run(feature.code==='dice'&&!input?'1d6':input);
    }
    if(feature.code==='qr') {
      await telegram('sendPhoto',{chat_id:chatId,photo:result,caption:'QR code generated. Do not encode passwords or confidential data in a third-party QR service.'});
    } else if(feature.code==='weather') {
      await sendMessage(chatId,`WEATHER — ${result.place}\n\n${result.description}\nTemperature: ${result.temperature}${result.unit}\nFeels like: ${result.feelsLike}${result.unit}\nHumidity: ${result.humidity}%\nWind: ${result.wind} ${result.windUnit}\nLocal time: ${result.localTime} (${result.timezone})`);
    } else if(feature.code==='text-stats') {
      await sendMessage(chatId,`TEXT STATISTICS\n\nWords: ${result.words}\nCharacters: ${result.characters}\nCharacters without spaces: ${result.charactersNoSpaces}\nLines: ${result.lines}\nSentences: ${result.sentences}\nEstimated reading time: ${result.readingMinutes} minute(s)`);
    } else if(feature.code==='unit') {
      await sendMessage(chatId,`${result.value} ${result.from} = ${result.result} ${result.to}`);
    } else if(feature.code==='bill-split') {
      await sendMessage(chatId,`Bill: ${result.total.toFixed(2)}\nTip: ${result.tipAmount.toFixed(2)} (${result.tipPercent}%)\nTotal: ${result.payable.toFixed(2)}\nPeople: ${result.people}\nEach person pays: ${result.perPerson.toFixed(2)}`);
    } else {
      await sendMessage(chatId,String(result));
    }
  } catch(error) {
    await sendMessage(chatId,`I could not complete that request: ${String(error.message||'Please try again.').slice(0,350)}`);
  }
}
async function showPlans(chatId,user) {
  const rows=Object.values(PLANS).filter(plan=>plan.code!=='free').map(plan=>[
    {text:`${plan.label} — ${plan.price===null?'Price not configured':`$${plan.price.toFixed(2)} / month`}`,callback_data:`plan:${plan.code}`}
  ]);
  await sendMessage(chatId,`SUBSCRIPTION PLANS\n\nYour current access: ${trialLabel(user)}\n\nFree: daily utility allowance.\nStarter: AI, summarisation, translation and OCR.\nPro: Starter features plus text-to-speech and audio transcription.\nUltimate: every currently registered tool.\n\nAll paid prices are configured by the operator in USD. The third tier includes all paid tools; rate limiting still protects the service from abuse.`,{reply_markup:{inline_keyboard:rows}});
}
async function startCheckout(chatId,user,planCode) {
  const plan=PLANS[planCode];
  if(!plan||planCode==='free') { await sendMessage(chatId,'That subscription tier is not valid. Use /plans.'); return; }
  if(!user.email) { await sendMessage(chatId,'Complete registration first using /start so the checkout can use your email address.'); return; }
  if(!user.termsAcceptedAt) { await sendMessage(chatId,'Please read /terms and accept the terms before starting checkout.'); return; }
  if(!plan.price) { await sendMessage(chatId,`${plan.label} checkout is not configured yet. The operator must set PLAN_${planCode.toUpperCase()}_USD in .env.`); return; }
  let callbackIsSecure=false;
  try { callbackIsSecure=new URL(config.flutterwave.callbackUrl).protocol==='https:'; } catch {}
  if(!config.flutterwave.secretKey || !config.flutterwave.secretHash || !callbackIsSecure) {
    await sendMessage(chatId,'Checkout is currently disabled, kindly try again later!'); return;
  }
  if(config.flutterwave.currency!=='USD') { await sendMessage(chatId,'Paid plans are configured in USD, but FLW_CURRENCY is not USD. Ask the operator to correct the payment configuration.'); return; }
  const txRef=createTransactionReference();
  await createPendingPayment({txRef,telegramId:user.id,planCode,amount:plan.price,currency:'USD'});
  try {
    const checkoutUrl=await createCheckout({
      txRef,amount:plan.price,currency:'USD',email:user.email,
      name:`${user.firstName} ${user.lastName}`.trim(),planCode
    });
    await attachCheckoutUrl(txRef,checkoutUrl);
    await sendMessage(chatId,`Your ${plan.label} checkout has been created.\nAmount: $${plan.price.toFixed(2)} USD\n\nOpen this secure Flutterwave checkout link to pay:\n${checkoutUrl}\n\nYour plan will activate only after the server verifies the successful transaction. Reference: ${txRef}`);
  } catch(error) {
    await sendMessage(chatId,`Checkout could not be created: ${error.message.slice(0,250)}. No subscription access has been granted.`);
  }
}
async function handleCommand(message,user) {
  const chatId=message.chat.id;
  const [raw='',...args]=message.text.trim().split(/\s+/u);
  const command=raw.split('@')[0].slice(1).toLowerCase();
  const input=args.join(' ').trim();
  if(['start','help','cancel','terms','privacy','refunds','support','paysupport','id','plans','status','admin_login','admin_logout','stats','grant','revoke','suspend','unsuspend','feedback','contact','categories','tools','buy','delete_me'].includes(command)===false && !FEATURE_BY_COMMAND.has(command)) {
    await sendMessage(chatId,'I do not recognise that command. Use /help or /categories.'); return;
  }
  switch(command) {
    case 'cancel':
      await saveUser(user.id,{pendingAction:null,pendingPayload:null,registrationStep:user.registrationCompletedAt?'complete':user.registrationStep});
      await sendMessage(chatId,'Pending action cancelled.');
      return;
    case 'start': {
      const current=await getUser(user.id);
      if(current.registrationCompletedAt) await sendMessage(chatId,`${helpText()}\n\nYour access: ${trialLabel(current)}`,{reply_markup:mainMenuKeyboard()});
      else {
        const step=(!current.registrationCompletedAt||['not_started','deleted',null,''].includes(current.registrationStep))?'first_name':current.registrationStep;
        await saveUser(user.id,{registrationStep:step});
        await promptRegistration(chatId,step);
      }
      return;
    }
    case 'help': await sendMessage(chatId,helpText()); return;
    case 'terms':
      await sendMessage(chatId,`TERMS OF SERVICE\n\n1. Use the bot lawfully and do not abuse, disrupt or bypass security or usage limits.\n2. Tool outputs are informational and may contain errors. Verify important decisions independently.\n3. AI results are generated and may be inaccurate; do not treat them as professional advice.\n4. Paid access is time-limited and activates only after Flutterwave server-side verification. The current implementation grants one month per successful payment and requires a new checkout to renew; automatic recurring billing is not enabled.\n5. Refund requests are handled under the /refunds policy and applicable law.\n6. Do not submit passwords, payment-card details, private keys, health records or other sensitive information.\n7. Some features send supplied content to external providers. See /privacy.\n8. The service may be changed, suspended or retired with reasonable notice where practicable.\n\nBy accepting registration terms or purchasing a plan, you agree to these terms. Contact ${config.supportContact} for help.`); return;
    case 'privacy':
      await sendMessage(chatId,`PRIVACY NOTICE\n\nThe bot stores your Telegram ID, profile details, email, country, registration and terms status, plan/trial dates, payment references and usage counters. Feedback is stored to respond to your request.\n\nFeature inputs are processed to complete the requested task. AI prompts and audio transcription go to OpenAI; translation goes to the configured LibreTranslate server; OCR goes to OCR.Space; background removal goes to remove.bg; text-to-speech goes to ElevenLabs; QR content goes to the QR image provider; and shortened URLs go to the URL-shortening provider. Weather and currency lookups send the requested location or currency pair to their data providers. PDF/video conversions may run locally through Poppler/FFmpeg where enabled. Do not submit sensitive personal information. The bot applies a heuristic filter for common credentials and payment-card patterns, but it cannot reliably identify every secret in free text, images, audio or video.\n\nThe operator should publish its identity, retention schedule, data-subject request channel and provider list before public launch. Use /contact to reach the operator. Payment records may need to be retained for accounting, disputes and fraud prevention.`); return;
    case 'refunds':
      await sendMessage(chatId,`REFUND POLICY\n\nContact ${config.supportContact} with your Telegram ID, transaction reference and a clear description of the issue. Do not send full card details or passwords. Refund eligibility is assessed under the applicable consumer protection rules, Flutterwave processing rules and the circumstances of the transaction. Cancellation of a renewal does not automatically refund a completed payment. The operator must publish final jurisdiction-specific terms before accepting live payments.`); return;
    case 'support':
    case 'paysupport': await sendMessage(chatId,`SUPPORT\n\n${config.supportContact}\n\nFor payment help, include your Telegram ID (/id) and transaction reference. Never share passwords, card numbers, CVV, recovery phrases or secret API keys.`); return;
    case 'id': await sendMessage(chatId,`Telegram user ID: ${user.id}\nChat ID: ${chatId}`); return;
    case 'plans': await showPlans(chatId,user); return;
    case 'buy': await startCheckout(chatId,user,(args[0]||'').toLowerCase()); return;
    case 'delete_me':
      await saveUser(user.id,{pendingAction:'delete_account',pendingPayload:null});
      await sendMessage(chatId,'This will remove your profile details and disable access. Payment transaction records may be retained where required for accounting, fraud prevention or disputes. Confirm account data deletion?',{reply_markup:{inline_keyboard:[[{text:'Confirm deletion',callback_data:'account:delete'},{text:'Keep my account',callback_data:'account:keep'}]]}});
      return;
    case 'status':
      await sendMessage(chatId,`ACCOUNT STATUS\n\nPlan: ${effectivePlan(user).toUpperCase()}\nAccess: ${trialLabel(user)}\nPaid flag (is_paid): ${user.is_paid}\nEmail: ${user.email||'Not registered'}\nCountry: ${user.country||'Not registered'}\n\nUse /plans to upgrade.`);
      return;
    case 'categories':
    case 'tools': {
      const buttons=CATEGORIES.map(category=>[{text:category,callback_data:`category:${category}`}]);
      await sendMessage(chatId,'Choose a category to view the available tools:',{reply_markup:{inline_keyboard:buttons}}); return;
    }
    case 'feedback':
    case 'contact':
      await saveUser(user.id,{registrationStep:command,pendingAction:null,pendingPayload:null});
      await sendMessage(chatId,command==='feedback'?'Send your feedback in your next message (up to 2,000 characters).':'Send your inquiry in your next message (up to 2,000 characters).'); return;
    case 'admin_login':
      if(!isAdminId(user.id)) { await sendMessage(chatId,'Not authorised.'); return; }
      try { await telegram('deleteMessage',{chat_id:chatId,message_id:message.message_id}); } catch {}
      if(!config.adminPasskeySha256) { await sendMessage(chatId,'Admin access is locked because ADMIN_PASSKEY_SHA256 is not configured.'); return; }
      if(!verifyAdminPasskey(args.join(' '))) { await sendMessage(chatId,'Passkey rejected.'); return; }
      await saveUser(user.id,{adminSessionUntil:utcNowSql(new Date(Date.now()+8*60*60*1000))});
      await sendMessage(chatId,'Administrator session unlocked for 8 hours.'); return;
    case 'admin_logout':
      if(isAdminId(user.id)) await saveUser(user.id,{adminSessionUntil:null});
      await sendMessage(chatId,'Administrator session locked.'); return;
    case 'stats': {
      if(!isAdminUnlocked(user)) { await sendMessage(chatId,'Not authorised or administrator session is locked.'); return; }
      const users=await getUsers();
      const paid=users.filter(item=>isSubscriptionActive(item)).length;
      const trials=users.filter(item=>isTrialActive(item)).length;
      await sendMessage(chatId,`ADMIN STATS\n\nUsers: ${users.length}\nPaid subscribers: ${paid}\nActive trials: ${trials}\nStorage: ${storageMode}\n`);
      return;
    }
    case 'grant': {
      if(!isAdminUnlocked(user)) { await sendMessage(chatId,'Not authorised or administrator session is locked.'); return; }
      const [target,planCode='ultimate',daysText='30']=args;
      const days=Number(daysText);
      if(!/^\d+$/.test(target||'')||!['starter','pro','ultimate'].includes(planCode)||!Number.isInteger(days)||days<1||days>3650){await sendMessage(chatId,'Usage: /grant TELEGRAM_ID [starter|pro|ultimate] [days]');return;}
      await saveUser(target,{isPaid:1,planCode,subscriptionStatus:'active',subscriptionExpiresAt:utcNowSql(new Date(Date.now()+days*86400000))});
      await sendMessage(chatId,`Granted ${planCode} access to ${target} for ${days} days.`);return;
    }
    case 'revoke': {
      if(!isAdminUnlocked(user)) { await sendMessage(chatId,'Not authorised or administrator session is locked.'); return; }
      const target=args[0];
      if(!/^\d+$/.test(target||'')){await sendMessage(chatId,'Usage: /revoke TELEGRAM_ID');return;}
      await saveUser(target,{isPaid:0,planCode:'free',subscriptionStatus:'cancelled',subscriptionExpiresAt:null});
      await sendMessage(chatId,`Access revoked for ${target}.`);return;
    }
    case 'suspend':
    case 'unsuspend': {
      if(!isAdminUnlocked(user)) { await sendMessage(chatId,'Not authorised or administrator session is locked.'); return; }
      const target=args[0];
      if(!/^\d+$/.test(target||'')){await sendMessage(chatId,`Usage: /${command} TELEGRAM_ID`);return;}
      await saveUser(target,{role:command==='suspend'?'suspended':'user'});
      await sendMessage(chatId,`Account ${target} role changed to ${command==='suspend'?'suspended':'user'}.`);
      return;
    }
  }
  if(user.role==='suspended') { await sendMessage(chatId,'This account is temporarily restricted. Contact support for assistance.'); return; }
  if(!await requireRegistration(chatId,user)) return;
  const feature=FEATURE_BY_COMMAND.get(command);
  if(!feature) return;
  if(['ocr','transcribe','pdf-images','background-remover','video-frames'].includes(feature.code)) {
    if(!canUseFeature(user,feature.code)) { await sendMessage(chatId,`${feature.title} requires a higher plan. Use /plans.`); return; }
    const mediaUsed=await incrementUsage(user.id,feature.code);
    const mediaLimit=dailyLimitFor(user);
    if(Number.isFinite(mediaLimit)&&mediaUsed>mediaLimit) { await sendMessage(chatId,`You have reached the daily allowance for your plan (${mediaLimit} requests).`); return; }
    const actionMap={ocr:'ocr',transcribe:'transcribe','pdf-images':'pdf_images','background-remover':'background_remover','video-frames':'video_frames'};
    const payload=feature.code==='video-frames'?input:'';
    if(feature.code==='video-frames' && !payload) {
      await sendMessage(chatId,'Send /frames all to detect scene changes, or /frames 00:01:25, 00:02:40 to capture selected timestamps.');
    }
    await setPendingMedia(user.id,actionMap[feature.code],payload);
    const instructions={ocr:'Upload a JPG, PNG or WebP image. The image is sent to the configured OCR service; do not upload private IDs or confidential records.',transcribe:'Upload audio, a voice message or a video with speech. Video audio is extracted first, then sent to OpenAI for transcription.', 'pdf-images':'Upload a PDF (up to 15 MB). Each page is sent individually and all pages are also returned in a ZIP. Conversion is local.', 'background-remover':'Upload a JPG, PNG or WebP image. The image is sent to remove.bg; do not upload confidential images.', 'video-frames':'Upload an MP4 video. Use /frames all for up to 12 scene screenshots, or give timestamps such as /frames 00:00:10, 00:00:35. Processing is local.'};
    await sendMessage(chatId,`${feature.title}: ${instructions[feature.code]} Use /cancel to cancel.`);
    return;
  }
  if(feature.code==='tts') {
    if(!canUseFeature(user,feature.code)) { await sendMessage(chatId,'Text-to-speech requires the Pro or Ultimate plan. Use /plans.'); return; }
    const ttsUsed=await incrementUsage(user.id,feature.code);
    const ttsLimit=dailyLimitFor(user);
    if(Number.isFinite(ttsLimit)&&ttsUsed>ttsLimit) { await sendMessage(chatId,`You have reached the daily allowance for your plan (${ttsLimit} requests).`); return; }
    if(!input) { await sendMessage(chatId,'Usage: /tts text to convert into speech'); return; }
    if(hasSensitiveMaterial(input)) { await sendMessage(chatId,'This text appears to contain sensitive material and was not sent to the speech provider.'); return; }
    try {
      const audio=await feature.run(input);
      await telegramUpload('sendAudio',{chat_id:chatId,title:'Text to speech'},'audio',audio,'speech.mp3','audio/mpeg');
    } catch(error) { await sendMessage(chatId,`Text-to-speech failed: ${String(error.message||'Please try again.').slice(0,250)}`); }
    return;
  }
  let safeInput='';
  try { safeInput=input?cleanText(input,config.maxMessageLength):''; }
  catch(error) { await sendMessage(chatId,error.message); return; }
  await runFeature(chatId,user,feature,safeInput,args);
}
async function handleCallback(query) {
  const chatId=query.message?.chat?.id;
  const userId=query.from?.id;
  if(!chatId||!userId) { await answerCallback(query.id,'Action unavailable.'); return; }
  if(query.message?.chat?.type!=='private') { await answerCallback(query.id,'Please use the bot in a private chat.'); return; }
  const user=await ensureUser(query.from);
  const callbackAllowed=await consumeRateLimit(user.id,'callbacks',10,60);
  if(!callbackAllowed) { await answerCallback(query.id,'Too many actions. Please wait.'); await sendMessage(chatId,'Please slow down and try again in a moment.'); return; }
  const data=String(query.data||'');
  if(data==='account:delete') {
    if(user.pendingAction!=='delete_account') { await answerCallback(query.id,'No pending deletion request.'); return; }
    await deleteUserProfile(user.id);
    await answerCallback(query.id,'Profile details deleted.');
    await sendMessage(chatId,'Your profile details have been removed and bot access disabled. Retained transaction records are limited to payment/accounting obligations.');
    return;
  }
  if(data==='account:keep') {
    if(user.pendingAction!=='delete_account') { await answerCallback(query.id,'No pending deletion request.'); return; }
    await saveUser(user.id,{pendingAction:null,pendingPayload:null});
    await answerCallback(query.id,'Account kept.'); await sendMessage(chatId,'Your account has not been changed.'); return;
  }
  if(data==='registration:accept') {
    if(user.registrationStep!=='terms') { await answerCallback(query.id,'Registration is not waiting for terms acceptance.'); return; }
    try {
      const updated=await beginTrial(user.id);
      await answerCallback(query.id,updated?.trialStartedAt?'Your registration is already complete.':'Registration complete. Your 7-day trial has started.');
      await sendMessage(chatId,`Registration complete. Your 7-day full-access trial is active.\n\n${helpText()}`,{reply_markup:mainMenuKeyboard()});
    } catch(error) { await answerCallback(query.id,'Please complete registration first.'); await sendMessage(chatId,error.message); }
    return;
  }
  if(data==='registration:decline') {
    if(user.registrationStep!=='terms') { await answerCallback(query.id,'Registration is not waiting for terms acceptance.'); return; }
    await saveUser(user.id,{registrationStep:'terms'});
    await answerCallback(query.id,'Terms were not accepted.');
    await sendMessage(chatId,'You must accept the terms and privacy notice to use the tools. Review /terms and /privacy before continuing.');
    return;
  }
  if(data==='menu:categories') {
    await answerCallback(query.id);
    await sendMessage(chatId,'Choose a category:',{reply_markup:{inline_keyboard:CATEGORIES.map(category=>[{text:category,callback_data:`category:${category}`}])}});
    return;
  }
  if(data==='menu:plans') { await answerCallback(query.id); await showPlans(chatId,user); return; }
  if(data==='menu:feedback'||data==='menu:contact') {
    const action=data==='menu:feedback'?'feedback':'contact';
    await saveUser(user.id,{registrationStep:action,pendingAction:null,pendingPayload:null});
    await answerCallback(query.id);
    await sendMessage(chatId,action==='feedback'?'Send your feedback in your next message (up to 2,000 characters).':'Send your inquiry in your next message (up to 2,000 characters).');
    return;
  }
  if(data.startsWith('category:')) {
    const category=data.slice(9);
    const features=getCategoryFeatures(category);
    await answerCallback(query.id);
    await sendMessage(chatId,`${category.toUpperCase()}\n\n${features.map(f=>`/${f.command} — ${f.title} (${f.access})`).join('\n')||'No tools yet.'}`);
    return;
  }
  if(data.startsWith('plan:')) {
    const planCode=data.slice(5);
    await answerCallback(query.id);
    await startCheckout(chatId,user,planCode); return;
  }
  await answerCallback(query.id,'Unknown action.');
}

export async function handleUpdate(update) {
  if(update.callback_query) { await handleCallback(update.callback_query); return; }
  if(update.pre_checkout_query) {
    await telegram('answerPreCheckoutQuery',{pre_checkout_query_id:update.pre_checkout_query.id,ok:false,error_message:'This bot uses secure Flutterwave checkout links, not Telegram invoices.'});
    return;
  }
  const message=update.message;
  if(!message?.from||!message.chat) return;
  if(message.chat.type!=='private') {
    await sendMessage(message.chat.id,'Please use this bot in a private chat to protect your registration and account details.');
    return;
  }
  const user=await ensureUser(message.from);
  if(!await checkUserRateLimit(message.chat.id,user)) return;
  if(message.photo||message.document||message.voice||message.audio||message.video) {
    if(!await requireRegistration(message.chat.id,user)) return;
    if(!user.pendingAction) { await sendMessage(message.chat.id,'Use /ocr, /removebg, /transcribe, /pdfimages or /frames before uploading a file.'); return; }
    const pendingFeatureCode={ocr:'ocr',transcribe:'transcribe',pdf_images:'pdf-images',background_remover:'background-remover',video_frames:'video-frames'}[user.pendingAction];
    if(pendingFeatureCode && !canUseFeature(user,pendingFeatureCode)) {
      await saveUser(user.id,{pendingAction:null,pendingPayload:null});
      await sendMessage(message.chat.id,'Your access to this feature has expired. Use /plans to subscribe.');
      return;
    }
    try { await handlePendingMedia(message,user); }
    catch(error) { await sendMessage(message.chat.id,`Media processing failed: ${String(error.message||'Please try again.').slice(0,300)}`); }
    return;
  }
  if(message.text && !message.text.startsWith('/')) {
    if(['not_started','deleted'].includes(user.registrationStep)) {
      const greeting=await findAutomaticReply(message.text);
      if(greeting) await sendMessage(message.chat.id,greeting);
      else await sendMessage(message.chat.id,'Welcome. Send /start to register and unlock the bot tools.');
      return;
    }
    if(user.registrationStep!=='complete') {
      const handled=await handleRegistrationMessage(message,user);
      if(handled) return;
    }
    if(['feedback','contact'].includes(user.registrationStep)) {
      await handleRegistrationMessage(message,user); return;
    }
    if(user.pendingAction) {
      if(message.text.trim().toLowerCase()==='/cancel') { await saveUser(user.id,{pendingAction:null,pendingPayload:null}); await sendMessage(message.chat.id,'Pending action cancelled.'); return; }
      await sendMessage(message.chat.id,`Please upload the file for ${user.pendingAction}, or send /cancel.`);
      return;
    }
    const reply=await findAutomaticReply(message.text);
    if(reply) { await sendMessage(message.chat.id,reply); return; }
    if(user.registrationCompletedAt) await sendMessage(message.chat.id,'I can help with tools and questions. Use /help or /categories.');
    return;
  }
  if(message.text?.startsWith('/')) {
    const current=await getUser(user.id);
    await handleCommand(message,current||user);
  }
}
