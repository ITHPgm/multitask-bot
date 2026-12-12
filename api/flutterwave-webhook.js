import { validWebhookHash } from '../src/billing/flutterwave.js';
import { processVerifiedPayment } from '../src/billing/process-payment.js';
import { sendMessage } from '../src/telegram.js';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '1mb',
      verify: (req, _res, buffer) => { req.rawBody = Buffer.from(buffer); }
    }
  }
};
export default async function handler(req,res) {
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).end();}
  if(!validWebhookHash(req.headers['flutterwave-signature'], req.rawBody)) return res.status(401).end();
  try {
    const data=req.body?.data||{};
    const transactionStatus=String(data.status||'').toLowerCase();
    const eventType=String(req.body?.type||req.body?.event||'').toLowerCase();
    if(transactionStatus && !['successful','succeeded'].includes(transactionStatus)) return res.status(200).json({received:true,ignored:true});
    if(eventType.includes('failed')||eventType.includes('cancel')) return res.status(200).json({received:true,ignored:true});
    const txRef=data.tx_ref||data.reference;
    if(data.id && /^\d+$/.test(String(data.id)) && txRef) {
      const outcome=await processVerifiedPayment({transactionId:data.id,txRef});
      if(!outcome.alreadyProcessed) {
        try { await sendMessage(Number(outcome.telegramId),`Payment verified. Your ${outcome.planCode.toUpperCase()} plan is active. Use /status to see your account details.`); } catch {}
      }
    }
    return res.status(200).json({received:true});
  } catch(error) {
    console.error('Flutterwave webhook processing failed:',error.message);
    // Non-200 signals Flutterwave to retry. Do not grant access unless verification succeeds.
    return res.status(500).json({received:false});
  }
}
