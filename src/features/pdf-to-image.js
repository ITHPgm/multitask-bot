import { spawn } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { config } from '../config.js';
import { randomUUID } from 'node:crypto';

function run(command,args,timeout=120000) {
  return new Promise((resolve,reject)=>{
    const child=spawn(command,args,{stdio:['ignore','ignore','pipe']});
    let stderr=''; const timer=setTimeout(()=>{child.kill('SIGKILL');reject(new Error('PDF conversion timed out.'));},timeout);
    child.stderr.on('data',chunk=>{stderr+=chunk.toString().slice(0,2000);});
    child.on('error',error=>{clearTimeout(timer);reject(new Error(`PDF converter unavailable: ${error.message}`));});
    child.on('close',code=>{clearTimeout(timer);if(code===0)resolve();else reject(new Error(`PDF conversion failed: ${stderr.slice(0,300)}`));});
  });
}
export async function pdfToImages(pdfBuffer) {
  if(!Buffer.isBuffer(pdfBuffer)||pdfBuffer.length>15*1024*1024||pdfBuffer.subarray(0,5).toString()!=='%PDF-') throw new Error('Send a valid PDF of 15 MB or less.');
  const dir=await mkdtemp(path.join(os.tmpdir(),'ith-pdf-'));
  const input=path.join(dir,`${randomUUID()}.pdf`);
  const prefix=path.join(dir,'page');
  try {
    const {writeFile}=await import('node:fs/promises');
    await writeFile(input,pdfBuffer);
    await run(config.integrations.pdfToPpmPath,['-f','1','-l','31','-png','-r','120',input,prefix]);
    const names=(await readdir(dir)).filter(name=>/^page-\d+\.png$/i.test(name)).sort((a,b)=>Number(a.match(/\d+/)[0])-Number(b.match(/\d+/)[0]));
    if(!names.length||names.length>30) throw new Error('PDF must contain between 1 and 30 pages.');
    const pages=await Promise.all(names.map(async name=>({name,buffer:await readFile(path.join(dir,name))})));
    const outputBytes=pages.reduce((sum,page)=>sum+page.buffer.length,0);
    if(outputBytes>50*1024*1024||pages.some(page=>page.buffer.length>9*1024*1024)) throw new Error('The converted PDF images are too large to send safely. Try a smaller PDF or fewer pages.');
    return {pages,cleanup:()=>rm(dir,{recursive:true,force:true})};
  } catch(error) {
    await rm(dir,{recursive:true,force:true});
    throw error;
  }
}
