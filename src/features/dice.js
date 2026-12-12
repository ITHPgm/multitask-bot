import { randomInt } from 'node:crypto';
export function rollDice(value='1d6'){
  const match=String(value||'1d6').trim().match(/^(\d{1,2})?d(\d{1,4})$/i);
  if(!match) throw new Error('Usage: /dice [number]d[sides], e.g. /dice 2d6.');
  const count=Number(match[1]||1), sides=Number(match[2]);
  if(count<1||count>10||sides<2||sides>1000) throw new Error('Roll 1–10 dice, each with 2–1,000 sides.');
  const rolls=Array.from({length:count},()=>randomInt(sides)+1);
  return `${rolls.join(' + ')} = ${rolls.reduce((a,b)=>a+b,0)}`;
}
