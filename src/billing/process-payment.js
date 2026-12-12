import { verifyTransaction } from './flutterwave.js';
import { getPaymentByReference, markPaymentSuccessful } from '../store.js';

export async function processVerifiedPayment({ transactionId, txRef }) {
  if (!transactionId || !txRef) throw new Error('Missing transaction details.');
  const pending = await getPaymentByReference(String(txRef));
  if (!pending) throw new Error('No matching pending checkout was found.');
  if (pending.payment_status === 'successful') {
    if(String(pending.flutterwave_transaction_id)!==String(transactionId)) throw new Error('Transaction ID does not match the recorded successful payment.');
    return { alreadyProcessed:true, telegramId:String(pending.telegram_id), planCode:pending.plan_code };
  }
  if (pending.payment_status !== 'pending') throw new Error('This checkout is no longer pending.');
  const tx = await verifyTransaction(transactionId);

  const verified = String(tx.status).toLowerCase() === 'successful' &&
    String(tx.tx_ref) === String(txRef) &&
    String(tx.currency).toUpperCase() === pending.currency &&
    Number(tx.amount) === Number(pending.amount) && String(tx.id) === String(transactionId);

  if (!verified) throw new Error('Flutterwave verification did not match the pending order.');

  return markPaymentSuccessful({
    txRef: String(txRef),
    transactionId: String(tx.id),
    amount: Number(pending.amount),
    currency: pending.currency
  });
}
