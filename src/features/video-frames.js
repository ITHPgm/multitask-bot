import { spawn } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import { config } from '../config.js';

function run(args) {
  return new Promise((resolve,reject)=>{
    const child=spawn(config.integrations.ffmpegPath,args,{stdio:['ignore','ignore','pipe']});
    let err=''; child.stderr.on('data',b=>{err+=b.toString().slice(0,1500);});
    const timer=setTimeout(()=>{child.kill('SIGKILL');reject(new Error('Video processing timed out.'));},180000);
    child.on('error',e=>{clearTimeout(timer);reject(new Error(`FFmpeg is unavailable: ${e.message}`));});
    child.on('close',code=>{clearTimeout(timer);code===0?resolve():reject(new Error(`Video processing failed: ${err.slice(0,250)}`));});
  });
}
export async function extractVideoFrames(videoBuffer,timestamps=[]) {
  if(!Buffer.isBuffer(videoBuffer)||videoBuffer.length>45*1024*1024) throw new Error('Video must be 45 MB or smaller.');
  const dir=await mkdtemp(path.join(os.tmpdir(),'ith-video-'));
  const input=path.join(dir,`${randomUUID()}.mp4`);
  const {writeFile}=await import('node:fs/promises');
  try {
    await writeFile(input,videoBuffer);
    if(timestamps.length>0) {
      const captures=[];
      for(let i=0;i<Math.min(timestamps.length,12);i++){
        const seconds=Number(timestamps[i]);
        if(!Number.isFinite(seconds)||seconds<0) throw new Error('Video timestamp is invalid.');
        const output=path.join(dir,`frame-${String(i+1).padStart(2,'0')}.jpg`);
        await run(['-y','-ss',String(seconds),'-i',input,'-frames:v','1','-q:v','3',output]);
        captures.push(output);
      }
    } else {
      await run(['-y','-i',input,'-t','600','-vf',"select='gt(scene,0.30)',scale=1280:-1",'-vsync','vfr','-frames:v','12',path.join(dir,'frame-%02d.jpg')]);
    }
    const names=(await readdir(dir)).filter(name=>/^frame-\d+\.jpg$/.test(name)).sort();
    if(!names.length) throw new Error('No frames could be extracted.');
    return {frames:await Promise.all(names.map(async name=>({name,buffer:await readFile(path.join(dir,name))}))),cleanup:()=>rm(dir,{recursive:true,force:true})};
  } catch(error) { await rm(dir,{recursive:true,force:true}); throw error; }
}
