import { config } from '../config.js';
export async function translateText(text,to,from='auto') {
  if(!config.integrations.libreTranslateUrl) throw new Error('Translation is disabled. Configure LIBRETRANSLATE_URL first.');
  const content=String(text||'').trim();
  const target=String(to||'').trim().toLowerCase();
  if(!content||content.length>5000||!target||!/^[a-z-]{2,12}$/.test(target)) throw new Error('Usage: /translate target-language | text');
  const response=await fetch(`${config.integrations.libreTranslateUrl}/translate`,{
    method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({q:content,source:from,target,format:'text',...(config.integrations.libreTranslateKey?{api_key:config.integrations.libreTranslateKey}:{})}),
    signal:AbortSignal.timeout(30000)
  });
  const data=await response.json().catch(()=>({}));
  if(!response.ok||!data.translatedText) throw new Error('Translation provider failed. Check its configuration.');
  return data.translatedText.slice(0,3900);
}
