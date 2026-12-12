import { config } from '../config.js';
export async function imageToText(imageBuffer,mimeType='image/jpeg') {
  if(!config.integrations.ocrSpaceKey) throw new Error('OCR is disabled. Configure OCR_SPACE_API_KEY.');
  if(!Buffer.isBuffer(imageBuffer)||imageBuffer.length>10*1024*1024||!/^image\/(jpeg|png|webp|gif)$/.test(mimeType)) throw new Error('Send a supported image up to 10 MB.');
  const form=new FormData();
  form.set('apikey',config.integrations.ocrSpaceKey);
  form.set('base64Image',`data:${mimeType};base64,${imageBuffer.toString('base64')}`);
  form.set('language','eng');
  form.set('isOverlayRequired','false');
  const response=await fetch('https://api.ocr.space/parse/image',{method:'POST',body:form,signal:AbortSignal.timeout(45000)});
  const data=await response.json().catch(()=>({}));
  const text=(data.ParsedResults||[]).map(item=>item.ParsedText||'').join('\n').trim();
  if(!response.ok||data.IsErroredOnProcessing||!text) throw new Error('OCR could not extract text from this image.');
  return text.slice(0,3900);
}
