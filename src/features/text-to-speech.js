import { config } from '../config.js';
export async function textToSpeech(text) {
  if(!config.integrations.elevenLabsKey||!config.integrations.elevenLabsVoiceId) throw new Error('Text-to-speech is disabled. Configure ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID.');
  const response=await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(config.integrations.elevenLabsVoiceId)}`,{
    method:'POST',headers:{'xi-api-key':config.integrations.elevenLabsKey,'content-type':'application/json','accept':'audio/mpeg'},
    body:JSON.stringify({text:String(text||'').slice(0,4000),model_id:'eleven_multilingual_v2'}),
    signal:AbortSignal.timeout(60000)
  });
  if(!response.ok) throw new Error(`Text-to-speech provider failed (${response.status}).`);
  return Buffer.from(await response.arrayBuffer());
}
