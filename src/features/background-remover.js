import { config } from '../config.js';
export async function removeBackground(imageBuffer) {
  if(!config.integrations.removeBgKey) throw new Error('Background removal is disabled. Configure REMOVE_BG_API_KEY.');
  const form=new FormData();
  form.set('size','auto');
  form.set('image_file',new Blob([imageBuffer]),'image.png');
  const response=await fetch('https://api.remove.bg/v1.0/removebg',{
    method:'POST',headers:{'X-Api-Key':config.integrations.removeBgKey},body:form,signal:AbortSignal.timeout(60000)
  });
  if(!response.ok) throw new Error(`Background removal provider failed (${response.status}).`);
  return Buffer.from(await response.arrayBuffer());
}
