import { timingSafeEqual } from 'node:crypto';
import { config } from '../src/config.js';
import { handleUpdate } from '../src/bot.js';
export default async function handler(req,res) {
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({ok:false});}
  const supplied=req.headers['x-telegram-bot-api-secret-token'];
  const a=Buffer.from(typeof supplied==='string'?supplied:'');
  const b=Buffer.from(config.webhookSecret);
  if(!config.webhookSecret || a.length!==b.length || !timingSafeEqual(a,b)) return res.status(401).json({ok:false});
  try { await handleUpdate(req.body && typeof req.body==='object'?req.body:{}); return res.status(200).json({ok:true}); }
  catch(error){ console.error('Telegram update failed:',error.message); return res.status(500).json({ok:false}); }
}
