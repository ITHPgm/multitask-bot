import { processVerifiedPayment } from '../src/billing/process-payment.js';
import { sendMessage } from '../src/telegram.js';
export default async function handler(req,res) {
  if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).send('Method not allowed.');}
  const txId=String(req.query?.transaction_id||'').slice(0,80);
  const txRef=String(req.query?.tx_ref||'').slice(0,100);
  const status=String(req.query?.status||'').toLowerCase();
  if(status==='successful' && /^\d+$/.test(txId) && txRef) {
    try {
      const result=await processVerifiedPayment({transactionId:txId,txRef});
      if(!result.alreadyProcessed) try { await sendMessage(Number(result.telegramId),`Payment verified. ${result.planCode.toUpperCase()} access is active.`); } catch {}
      return res.status(200).send('Payment verification completed. Return to Telegram and use /status.');
    } catch(error) {
      console.error('Payment callback verification failed:',error.message);
      return res.status(400).send('Payment could not be verified. Contact support with your transaction reference.');
    }
  }
  return res.status(200).send('Payment was not confirmed. Return to Telegram and check /status.');
}
