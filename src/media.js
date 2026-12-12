import path from 'node:path';
import archiver from 'archiver';
import { PassThrough } from 'node:stream';
import { downloadTelegramFile, telegramUpload, sendMessage } from './telegram.js';
import { imageToText } from './features/ocr.js';
import { removeBackground } from './features/background-remover.js';
import { audioToText } from './features/audio-to-text.js';
import { extractAudioFromVideo } from './features/video-to-audio.js';
import { pdfToImages } from './features/pdf-to-image.js';
import { extractVideoFrames } from './features/video-frames.js';
import { getUser, saveUser } from './store.js';

const MAX_TELEGRAM_DOWNLOAD=20*1024*1024;

function fileFromMessage(message) {
  if(message.photo?.length) {
    const photo=message.photo.at(-1);
    return {id:photo.file_id,name:'image.jpg',mime:'image/jpeg',kind:'image',max:10*1024*1024};
  }
  const doc=message.document;
  if(doc) {
    const name=path.basename(doc.file_name||'upload.bin').replace(/[^\w.-]/g,'_');
    const mime=String(doc.mime_type||'application/octet-stream').toLowerCase();
    if(mime==='application/pdf'||name.toLowerCase().endsWith('.pdf')) return {id:doc.file_id,name,mime:'application/pdf',kind:'pdf',max:15*1024*1024};
    if(/^image\/(jpeg|png|webp)$/.test(mime)||/\.(jpe?g|png|webp)$/i.test(name)) return {id:doc.file_id,name,mime:mime.startsWith('image/')?mime:'image/jpeg',kind:'image',max:10*1024*1024};
    if(mime.startsWith('video/')||(/\.(mp4|mov|m4v|webm)$/i.test(name)&&!mime.startsWith('audio/'))) return {id:doc.file_id,name,mime:mime.startsWith('video/')?mime:'video/mp4',kind:'video',max:MAX_TELEGRAM_DOWNLOAD};
    if(mime.startsWith('audio/')||/\.(mp3|m4a|mp4a|ogg|oga|wav)$/i.test(name)) return {id:doc.file_id,name,mime:mime.startsWith('audio/')?mime:'audio/mpeg',kind:'audio',max:MAX_TELEGRAM_DOWNLOAD};
  }
  if(message.voice) return {id:message.voice.file_id,name:'voice.ogg',mime:'audio/ogg',kind:'audio',max:MAX_TELEGRAM_DOWNLOAD};
  if(message.audio) return {id:message.audio.file_id,name:message.audio.file_name||'audio.mp3',mime:message.audio.mime_type||'audio/mpeg',kind:'audio',max:MAX_TELEGRAM_DOWNLOAD};
  if(message.video) return {id:message.video.file_id,name:'video.mp4',mime:'video/mp4',kind:'video',max:MAX_TELEGRAM_DOWNLOAD};
  return null;
}
function zipBuffers(files) {
  return new Promise((resolve,reject)=>{
    const archive=archiver('zip',{zlib:{level:6}});
    const stream=new PassThrough();
    const chunks=[];
    stream.on('data',chunk=>chunks.push(chunk));
    stream.on('end',()=>resolve(Buffer.concat(chunks)));
    stream.on('error',reject);
    archive.on('error',reject);
    archive.pipe(stream);
    for(const file of files) archive.append(file.buffer,{name:file.name});
    archive.finalize();
  });
}
async function parseFramePayload(raw) {
  if(!raw||String(raw).trim().toLowerCase()==='all') return [];
  const pieces=raw.split(',').map(v=>v.trim()).filter(Boolean);
  if(!pieces.length||pieces.length>12) throw new Error('Provide up to 12 timestamps, or use /frames all.');
  return pieces.map(piece=>{
    let seconds;
    if(/^\d+(?:\.\d+)?$/.test(piece)) seconds=Number(piece);
    else {
      const parts=piece.split(':').map(Number);
      if(parts.some(x=>!Number.isFinite(x)||x<0)||parts.length<2||parts.length>3||parts.slice(1).some(x=>x>=60)) {
        throw new Error('Use timestamps like 00:01:25 or 1:25.');
      }
      seconds=parts.reduce((acc,value)=>acc*60+value,0);
    }
    if(!Number.isFinite(seconds)||seconds<0||seconds>86400) throw new Error('Video timestamps must be within 24 hours.');
    return seconds;
  });
}

export async function setPendingMedia(userId,action,payload='') {
  await saveUser(userId,{pendingAction:action,pendingPayload:payload||null});
}
export async function handlePendingMedia(message,user) {
  const pending=user.pendingAction;
  if(!pending) return false;
  const chatId=message.chat.id;
  const file=fileFromMessage(message);
  if(!file) {
    if(message.text?.startsWith('/cancel')) {
      await saveUser(user.id,{pendingAction:null,pendingPayload:null});
      await sendMessage(chatId,'Media task cancelled.');
    } else {
      await sendMessage(chatId,`Please upload the file for ${pending}. Use /cancel to cancel.`);
    }
    return true;
  }

  const expected={
    ocr:'image',background_remover:'image',transcribe:'audio or video',pdf_images:'pdf',video_frames:'video'
  }[pending];
  const matches = pending==='transcribe' ? ['audio','video'].includes(file.kind) : file.kind===expected;
  if(!matches) {
    await sendMessage(chatId,`That file type does not match this task. Please upload a ${expected} file.`);
    return true;
  }
  await saveUser(user.id,{pendingAction:null,pendingPayload:null});
  await sendMessage(chatId,'File received. Processing it now…');
  const {buffer}=await downloadTelegramFile(file.id,file.max);
  const isPng=buffer.subarray(0,8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]));
  const isJpeg=buffer.length>=3 && buffer[0]===0xff && buffer[1]===0xd8 && buffer[2]===0xff;
  const isWebp=buffer.subarray(0,4).toString()==='RIFF' && buffer.subarray(8,12).toString()==='WEBP';
  const isPdf=buffer.subarray(0,5).toString()==='%PDF-';
  const isMp4=buffer.length>=12 && buffer.subarray(4,8).toString()==='ftyp';
  const isWebm=buffer.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]));
  const isOgg=buffer.subarray(0,4).toString()==='OggS';
  const isWav=buffer.subarray(0,4).toString()==='RIFF' && buffer.subarray(8,12).toString()==='WAVE';
  const isMp3=buffer.subarray(0,3).toString()==='ID3' || (buffer.length>1 && buffer[0]===0xff && (buffer[1]&0xe0)===0xe0);
  const validSignature = file.kind==='image' ? (isPng||isJpeg||isWebp) : file.kind==='pdf' ? isPdf : file.kind==='video' ? (isMp4||isWebm) : file.kind==='audio' ? (isOgg||isWav||isMp3||isMp4||isWebm) : false;
  if(!validSignature) throw new Error('The uploaded file content does not match its declared media format. Please upload a valid supported file.');
  if(pending==='ocr') {
    const text=await imageToText(buffer,file.mime);
    await sendMessage(chatId,`EXTRACTED TEXT\n\n${text}`);
    return true;
  }
  if(pending==='background_remover') {
    const output=await removeBackground(buffer);
    await telegramUpload('sendDocument',{chat_id:chatId,caption:'Background removed.'},'document',output,'background-removed.png','image/png');
    return true;
  }
  if(pending==='transcribe') {
    const audioBuffer=file.kind==='video'?await extractAudioFromVideo(buffer):buffer;
    const text=await audioToText(audioBuffer,file.kind==='video'?'video-audio.mp3':file.name,file.kind==='video'?'audio/mpeg':file.mime);
    await sendMessage(chatId,`TRANSCRIPTION\n\n${text}`);
    return true;
  }
  if(pending==='pdf_images') {
    const result=await pdfToImages(buffer);
    try {
      for(let i=0;i<result.pages.length;i++) {
        await telegramUpload('sendPhoto',{chat_id:chatId,caption:`PDF page ${i+1} of ${result.pages.length}`},'photo',result.pages[i].buffer,result.pages[i].name,'image/png');
      }
      const zip=await zipBuffers(result.pages);
      await telegramUpload('sendDocument',{chat_id:chatId,caption:'All converted PDF pages in one ZIP archive.'},'document',zip,'pdf-pages.zip','application/zip');
    } finally { await result.cleanup(); }
    return true;
  }
  if(pending==='video_frames') {
    const times=await parseFramePayload(user.pendingPayload);
    const result=await extractVideoFrames(buffer,times);
    try {
      for(let i=0;i<result.frames.length;i++) {
        await telegramUpload('sendPhoto',{chat_id:chatId,caption:`Video frame ${i+1} of ${result.frames.length}`},'photo',result.frames[i].buffer,result.frames[i].name,'image/jpeg');
      }
    } finally { await result.cleanup(); }
    return true;
  }
  return false;
}
