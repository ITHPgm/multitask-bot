import 'dotenv/config';
import { config } from '../src/config.js';
import { telegram } from '../src/telegram.js';

const users=[
  ['start','Start the bot'],['help','Show help'],['cancel','Cancel a pending upload'],['categories','Browse categories'],['tools','Browse tools'],
  ['plans','View subscription plans'],['status','View plan status'],['ai','Ask AI'],['summarize','Summarise text'],
  ['calc','Calculator'],['weather','Weather'],['convert','Currency converter'],['qr','Generate QR'],
  ['shorten','Shorten URL'],['count','Text statistics'],['password','Password generator'],['uuid','UUID'],
  ['random','Random number'],['coinflip','Flip a coin'],['dice','Roll dice'],['choose','Choose from a list'],['sportsquiz','Sports quick quiz'],['unit','Unit converter'],['slug','Slug generator'],['hash','SHA-256 hash'],
  ['split','Split a bill'],['translate','Translate text'],['ocr','Image OCR'],['tts','Text to speech'],
  ['transcribe','Transcribe audio or video to text'],['pdfimages','PDF to images'],['removebg','Remove image background'],
  ['frames','Video screenshots'],['feedback','Send feedback'],['contact','Contact support'],['support','Show support contact'],
  ['terms','Terms'],['privacy','Privacy'],['refunds','Refund policy'],['paysupport','Payment support'],['id','Telegram ID'],['delete_me','Request account deletion']
].map(([command,description])=>({command,description}));
if(config.adminIds.size && !config.adminPasskeySha256) throw new Error('Set ADMIN_PASSKEY_SHA256 before exposing admin commands.');
const admins=[
  ['admin_login','Unlock administrator commands'],['admin_logout','Lock administrator commands'],
  ['stats','View bot statistics'],['grant','Grant a subscription'],['revoke','Revoke a subscription'],['suspend','Suspend a user'],['unsuspend','Restore a user']
].map(([command,description])=>({command,description}));
await telegram('setMyCommands',{scope:{type:'all_private_chats'},commands:users});
for(const id of config.adminIds) {
  await telegram('setMyCommands',{scope:{type:'chat',chat_id:Number(id)},commands:[...users,...admins]});
}
console.log('User commands installed globally; admin commands installed only in ADMIN_IDS chats.');
