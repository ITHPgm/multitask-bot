import { randomInt } from 'node:crypto';
export function coinFlip(){return randomInt(2)===0?'Heads':'Tails';}
