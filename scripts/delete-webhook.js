import 'dotenv/config';
import { config } from '../src/config.js';
const response=await fetch(`https://api.telegram.org/bot${config.botToken}/deleteWebhook`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({drop_pending_updates:false})});
const data=await response.json();
if(!response.ok||!data.ok) throw new Error(data.description||'Could not delete webhook.');
console.log('Webhook deleted.');
