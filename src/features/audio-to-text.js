import { config } from '../config.js';
export async function audioToText(audioBuffer,fileName='audio.ogg',mimeType='audio/ogg') {
  if(!config.openAiKey) throw new Error('Audio transcription requires OPENAI_API_KEY.');
  const form=new FormData();
  form.set('model',config.transcriptionModel);
  form.set('file',new Blob([audioBuffer],{type:mimeType}),fileName);
  const response=await fetch('https://api.openai.com/v1/audio/transcriptions',{
    method:'POST',headers:{authorization:`Bearer ${config.openAiKey}`},body:form,signal:AbortSignal.timeout(120000)
  });
  const data=await response.json().catch(()=>({}));
  if(!response.ok||!data.text) throw new Error(`Audio transcription failed (${response.status}).`);
  return String(data.text).slice(0,3900);
}
