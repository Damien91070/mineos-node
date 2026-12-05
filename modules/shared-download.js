'use strict';
const fs=require('node:fs/promises'), {constants:C}=require('node:fs');
const path=require('node:path'), crypto=require('node:crypto');
const {download,validateName}=require('./download-manager');
const active=new Set();
async function openDir(p){return fs.open(p,C.O_RDONLY|C.O_DIRECTORY|C.O_NOFOLLOW);}
const fd=h=>'/proc/self/fd/'+h.fd;
async function sharedDownload(options){
 if(process.getuid()===0||process.getgid()===0)throw Error('Non-root identity required');
 const {profilesDir,profile}=options;
 if(!path.isAbsolute(profilesDir)||path.resolve(profilesDir)!==profilesDir)throw Error('Invalid profiles path');
 const id=validateName(profile.id,'profile ID'), name=validateName(profile.filename,'filename');
 const key=path.join(profilesDir,id,name);
 if(active.has(key))throw Error('Download already active');
 active.add(key);
 let root,dir,stage,stageDir,stagePath,src,out,tmp,created=false;
 try{
  if(await fs.realpath(profilesDir)!==profilesDir)throw Error('Unsafe profiles path');
  root=await openDir(profilesDir);
  const child=fd(root)+'/'+id;
  try{await fs.mkdir(child,{mode:0o755});}catch(e){if(e.code!=='EEXIST')throw e;}
  dir=await openDir(child);
  const dest=fd(dir)+'/'+name;
  try{await fs.lstat(dest);throw Error('Destination already exists');}catch(e){if(e.code!=='ENOENT')throw e;}
  stage=await fs.mkdtemp('/tmp/mineos-shared-download-');
  const result=await download({...options,profilesDir:stage,onProgress:p=>{if(p.percent!==100)options.onProgress?.(p);}});
  src=await fs.open(result.filepath,C.O_RDONLY|C.O_NOFOLLOW|C.O_NONBLOCK);
  const s=await src.stat();if(!s.isFile()||s.nlink!==1||s.size!==result.size)throw Error('Invalid staged file');
  // Pin a private staging directory on the destination filesystem.
  stagePath=await fs.mkdtemp(fd(dir)+'/.publish-');
  stageDir=await openDir(stagePath);
  const ss=await stageDir.stat();if(ss.uid!==process.getuid()||(ss.mode&63))throw Error('Unsafe publication staging');
  tmp=fd(stageDir)+'/artifact.part';
  out=await fs.open(tmp,C.O_WRONLY|C.O_CREAT|C.O_EXCL|C.O_NOFOLLOW,0o600);created=true;
  const hash=crypto.createHash('sha256'),buf=Buffer.alloc(1024*1024);let pos=0;
  while(pos<s.size){const {bytesRead}=await src.read(buf,0,Math.min(buf.length,s.size-pos),pos);if(!bytesRead)throw Error('Truncated staged file');hash.update(buf.subarray(0,bytesRead));let n=0;while(n<bytesRead){const r=await out.write(buf,n,bytesRead-n,pos+n);if(!r.bytesWritten)throw Error('Short write');n+=r.bytesWritten;}pos+=bytesRead;}
  if(hash.digest('hex')!==result.sha256)throw Error('Publication checksum mismatch');
  await out.chmod(0o644);await out.sync();
  for(const [p,h] of [[profilesDir,root],[path.join(profilesDir,id),dir]]){const a=await fs.lstat(p),b=await h.stat();if(!a.isDirectory()||a.dev!==b.dev||a.ino!==b.ino)throw Error('Directory changed');}
  await fs.link(tmp,dest); // atomic no-overwrite publication
  try{options.onProgress?.({percent:100,received:pos,total:pos,percentage:1,size:{total:pos,transferred:pos}});}catch(e){console.error(e.message);}
  return {...result,filepath:key};
 }finally{
  try{if(out)await out.close();if(created)await fs.unlink(tmp);if(src)await src.close();if(stageDir){const a=await fs.lstat(stagePath).catch(e=>{if(e.code==='ENOENT')return null;throw e;}),b=await stageDir.stat();if(a&&a.dev===b.dev&&a.ino===b.ino)await fs.rmdir(stagePath);}}finally{if(stageDir)await stageDir.close();if(dir)await dir.close();if(root)await root.close();if(stage)await fs.rm(stage,{recursive:true,force:true});active.delete(key);}
 }
}
module.exports={sharedDownload};
