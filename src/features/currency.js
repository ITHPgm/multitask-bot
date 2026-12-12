export async function convertCurrency(amountValue, fromValue, toValue) {
  const amount = Number(amountValue);
  const from = String(fromValue || '').trim().toUpperCase();
  const to = String(toValue || '').trim().toUpperCase();
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1e12) throw new Error('Enter a valid positive amount. Example: /convert 100 USD NGN');
  if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) throw new Error('Use three-letter currency codes.');
  if (from === to) return {amount,from,to,rate:1,result:amount,date:'same currency'};
  const response = await fetch(`https://api.frankfurter.dev/v2/rate/${from.toLowerCase()}/${to.toLowerCase()}`, {signal:AbortSignal.timeout(12000)});
  const data = await response.json().catch(()=>({}));
  if (!response.ok || !Number.isFinite(data.rate)) throw new Error('That currency pair is not available.');
  return {amount,from,to,rate:data.rate,result:amount*data.rate,date:data.date};
}
