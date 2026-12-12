import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import { config } from '../config.js';

export async function extractAudioFromVideo(videoBuffer) {
  if(!Buffer.isBuffer(videoBuffer)||videoBuffer.length>20*1024*1024) throw new Error('Video must be 20 MB or smaller.');
  const dir=await mkdtemp(path.join(os.tmpdir(),'ith-video-audio-'));
  const input=path.join(dir,`${randomUUID()}.mp4`);
  const output=path.join(dir,'audio.mp3');
  try {
    await writeFile(input,videoBuffer);
    await new Promise((resolve,reject)=>{
      const child=spawn(config.integrations.ffmpegPath,['-y','-i',input,'-vn','-ac','1','-ar','16000','-b:a','48k','-t','600',output],{stdio:['ignore','ignore','pipe']});
      let errorText='';
      const timer=setTimeout(()=>{child.kill('SIGKILL');reject(new Error('Video audio extraction timed out.'));},120000);
      child.stderr.on('data',chunk=>{errorText+=chunk.toString().slice(0,1500);});
      child.on('error',error=>{clearTimeout(timer);reject(new Error(`FFmpeg is unavailable: ${error.message}`));});
      child.on('close',code=>{clearTimeout(timer);code===0?resolve():reject(new Error(`Could not extract the video's audio: ${errorText.slice(0,250)}`));});
    });
    const buffer=await readFile(output);
    if(!buffer.length||buffer.length>20*1024*1024) throw new Error('The extracted audio is empty or too large.');
    return buffer;
  } finally { await rm(dir,{recursive:true,force:true}); }
}
