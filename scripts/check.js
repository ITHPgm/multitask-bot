import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
const roots=['src','api','scripts'];
const targets=[];
async function scan(dir){
 for(const entry of await readdir(dir,{withFileTypes:true})){
  const full=path.join(dir,entry.name);
  if(entry.isDirectory()) await scan(full);
  else if(full.endsWith('.js')) targets.push(full);
 }
}
for(const root of roots) await scan(root);
targets.push('server.js');
let failed=false;
for(const file of targets){
 const result=spawnSync(process.execPath,['--check',file],{encoding:'utf8'});
 if(result.status!==0){failed=true;process.stderr.write(`${file}\n${result.stderr}`);}
}
if(failed) process.exit(1);
console.log(`Syntax checked ${targets.length} JavaScript files.`);
