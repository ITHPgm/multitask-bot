import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';

function requireFlutterwave() {
  if (!config.flutterwave.secretKey) throw new Error('Flutterwave is not configured. Add FLW_SECRET_KEY.');
}
export const createTransactionReference = () => `ITHBOT-${Date.now()}-${randomUUID()}`;

export async function createCheckout({ txRef, amount, currency, email, name, planCode }) {
  requireFlutterwave();
  const amountText=Number(amount).toFixed(2);
  const currencyCode=String(currency).toUpperCase();
  const emailAddress=String(email).trim().toLowerCase();
  const hashedSecret=createHash('sha256').update(config.flutterwave.secretKey,'utf8').digest('hex');
  const payloadHash=createHash('sha256').update(`${amountText}${currencyCode}${emailAddress}${txRef}${hashedSecret}`,'utf8').digest('hex');
  const payload = {
    tx_ref: txRef,
    amount: amountText,
    payload_hash: payloadHash,
    currency:currencyCode,
    redirect_url: config.flutterwave.callbackUrl,
    payment_options: config.flutterwave.paymentOptions,
    customer: { email:emailAddress, name },
    customizations: {
      title: config.botName,
      description: `${planCode.toUpperCase()} subscription`,
      logo: undefined
    },
    meta: { telegram_product: 'ith-multitask-bot', plan_code: planCode }
  };

  const response = await fetch('https://api.flutterwave.com/v3/payments', {
    method: 'POST',
    headers: { authorization: `Bearer ${config.flutterwave.secretKey}`, 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000)
  });
  const body = await response.json().catch(() => ({}));
  const link = body?.data?.link;
  if (!response.ok || body.status !== 'success' || typeof link !== 'string') {
    throw new Error(`Flutterwave could not create checkout (${response.status}).`);
  }
  return link;
}

export async function verifyTransaction(transactionId) {
  requireFlutterwave();
  if (!/^\d+$/.test(String(transactionId))) throw new Error('Invalid Flutterwave transaction ID.');
  const response = await fetch(`https://api.flutterwave.com/v3/transactions/${encodeURIComponent(transactionId)}/verify`, {
    headers: { authorization: `Bearer ${config.flutterwave.secretKey}`, accept: 'application/json' },
    signal: AbortSignal.timeout(20000)
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.status !== 'success' || !body.data) {
    throw new Error(`Flutterwave transaction verification failed (${response.status}).`);
  }
  return body.data;
}

export function validWebhookHash(supplied, rawBody) {
  const secretHash = config.flutterwave.secretHash;
  if (!secretHash || typeof supplied !== 'string' || !Buffer.isBuffer(rawBody)) return false;
  // Current Flutterwave webhook contract: HMAC-SHA256(raw request body), Base64 encoded.
  const expected = createHmac('sha256', secretHash).update(rawBody).digest('base64');
  const actualBuffer = Buffer.from(supplied, 'utf8');
  const expectedBuffer = Buffer.from(expected, 'utf8');
  return actualBuffer.length === expectedBuffer.length && timingSafeEqual(actualBuffer, expectedBuffer);
}
