import { randomInt } from 'node:crypto';
export function randomNumber(minValue,maxValue) {
  const min=Number(minValue), max=Number(maxValue);
  if(!Number.isSafeInteger(min)||!Number.isSafeInteger(max)||min>max||max-min>1_000_000_000) throw new Error('Use two whole numbers in a range no larger than 1,000,000,000.');
  return min+randomInt(max-min+1);
}
