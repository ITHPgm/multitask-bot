import { randomInt } from 'node:crypto';
export function createPassword(lengthValue='18') {
  const n = Number(lengthValue);
  if (!Number.isInteger(n) || n < 12 || n > 64) throw new Error('Choose a password length from 12 to 64.');
  const groups = ['ABCDEFGHJKLMNPQRSTUVWXYZ','abcdefghijkmnopqrstuvwxyz','23456789','!@#$%&*_-+='];
  const all = groups.join('');
  const output = groups.map(group=>group[randomInt(group.length)]);
  while (output.length<n) output.push(all[randomInt(all.length)]);
  for(let i=output.length-1;i>0;i--){const j=randomInt(i+1);[output[i],output[j]]=[output[j],output[i]];}
  return output.join('');
}
