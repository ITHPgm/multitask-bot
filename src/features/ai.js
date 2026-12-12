import { config } from '../config.js';
export async function askAi(prompt, mode='answer') {
  if(!config.openAiKey) throw new Error('AI is not configured. Add OPENAI_API_KEY.');
  const text=String(prompt||'').trim();
  if(!text||text.length>12000) throw new Error('Send a prompt of up to 12,000 characters.');
  const instructions=mode==='summarize'
    ? 'Summarise the supplied content accurately. Preserve important facts and do not invent details.'
    : 'Answer clearly and accurately. State uncertainty when needed. Do not claim to have performed real-world actions.';
  const response=await fetch('https://api.openai.com/v1/responses',{
    method:'POST',
    headers:{authorization:`Bearer ${config.openAiKey}`,'content-type':'application/json'},
    body:JSON.stringify({model:config.openAiModel,instructions,input:text,max_output_tokens:1000}),
    signal:AbortSignal.timeout(30000)
  });
  const data=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error((data?.error?.message||`AI provider error (${response.status}).`).slice(0,250));
  const result=(data.output||[]).flatMap(x=>x.content||[]).filter(x=>x.type==='output_text').map(x=>x.text).join('\n').trim();
  if(!result) throw new Error('The AI provider returned an empty response.');
  return result.slice(0,3900);
}
