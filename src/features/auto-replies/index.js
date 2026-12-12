import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rulesFile = fileURLToPath(new URL('./replies.json', import.meta.url));
let cache = null;
let cachedAt = 0;

function normalize(text) {
  return String(text||'').normalize('NFKC').toLocaleLowerCase('en')
    .replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/gu,' ').trim();
}
async function getRules() {
  if(cache && Date.now()-cachedAt < 5000) return cache;
  const raw=await readFile(rulesFile,'utf8');
  const rules=JSON.parse(raw);
  if(!Array.isArray(rules)) throw new Error('Auto-replies JSON must contain an array.');
  cache=rules; cachedAt=Date.now(); return cache;
}
export async function findAutomaticReply(message) {
  const input=normalize(message);
  if(!input || input.startsWith('/')) return null;
  const rules=await getRules();
  for(const rule of rules) {
    if(!rule.enabled || !Array.isArray(rule.triggers) || typeof rule.response!=='string') continue;
    const triggers=rule.triggers.map(normalize).filter(Boolean);
    const match=rule.match==='contains'
      ? triggers.some(trigger=>input.includes(trigger))
      : rule.match==='keywords'
        ? triggers.some(trigger=>new RegExp(`(^|\\s)${trigger.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}($|\\s)`,'u').test(input))
        : triggers.includes(input);
    if(match) return rule.response.slice(0,3900);
  }
  return null;
}
