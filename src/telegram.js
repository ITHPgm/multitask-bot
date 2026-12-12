import { config } from './config.js';

const API_ROOT = `https://api.telegram.org/bot${config.botToken}`;
export async function telegram(method, payload = {}) {
  const response = await fetch(`${API_ROOT}/${method}`, {
    method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(payload),
    signal:AbortSignal.timeout(30000)
  });
  const result=await response.json().catch(()=>({}));
  if(!response.ok||!result.ok) throw new Error(`Telegram ${method} failed: ${(result.description||`HTTP ${response.status}`).slice(0,250)}`);
  return result.result;
}
export const sendMessage=(chatId,text,extra={})=>telegram('sendMessage',{chat_id:chatId,text:String(text).slice(0,4000),...extra});
export const answerCallback=(callbackQueryId,text='')=>telegram('answerCallbackQuery',{callback_query_id:callbackQueryId,text:String(text).slice(0,180)});

export async function telegramUpload(method,fields,fileField,fileBuffer,fileName,mimeType) {
  const form=new FormData();
  for(const [key,value] of Object.entries(fields||{})) {
    if(value!==undefined&&value!==null) form.set(key,typeof value==='string'?value:JSON.stringify(value));
  }
  form.set(fileField,new Blob([fileBuffer],{type:mimeType}),fileName);
  const response=await fetch(`${API_ROOT}/${method}`,{method:'POST',body:form,signal:AbortSignal.timeout(60000)});
  const result=await response.json().catch(()=>({}));
  if(!response.ok||!result.ok) throw new Error(`Telegram ${method} failed: ${(result.description||`HTTP ${response.status}`).slice(0,250)}`);
  return result.result;
}

export async function downloadTelegramFile(fileId,maxBytes=20*1024*1024) {
  const info=await telegram('getFile',{file_id:fileId});
  if(!info?.file_path) throw new Error('Telegram did not return a downloadable file path.');
  if(Number(info.file_size||0)>maxBytes) throw new Error(`That file exceeds the ${Math.floor(maxBytes/1024/1024)} MB size limit.`);
  const response=await fetch(`https://api.telegram.org/file/bot${config.botToken}/${info.file_path}`,{signal:AbortSignal.timeout(60000)});
  if(!response.ok) throw new Error('Could not download the file from Telegram.');
  const buffer=Buffer.from(await response.arrayBuffer());
  if(buffer.length>maxBytes) throw new Error(`That file exceeds the ${Math.floor(maxBytes/1024/1024)} MB size limit.`);
  return {buffer,filePath:info.file_path};
}
