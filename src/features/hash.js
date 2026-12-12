import { createHash } from 'node:crypto';
export function hashText(value) {
  const text=String(value||'');
  if(!text||text.length>50000) throw new Error('Send up to 50,000 characters.');
  return createHash('sha256').update(text,'utf8').digest('hex');
}
