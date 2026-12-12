import 'dotenv/config';
import { config } from '../src/config.js';
if(!config.appUrl||!config.webhookSecret) throw new Error('Set APP_URL and TELEGRAM_WEBHOOK_SECRET.');
const response=await fetch(`https://api.telegram.org/bot${config.botToken}/setWebhook`,{
  method:'POST',headers:{'content-type':'application/json'},
  body:JSON.stringify({url:`${config.appUrl}/api/webhook`,secret_token:config.webhookSecret,allowed_updates:['message','callback_query']})
});
const data=await response.json();
if(!response.ok||!data.ok) throw new Error(data.description||'Could not set webhook.');
console.log('Telegram webhook registered.');
