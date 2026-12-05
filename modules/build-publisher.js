'use strict';
const fs=require('node:fs/promises');
const {constants:C}=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const active=new Set();
async function trustedRoot(dir){
 if(!path.isAbsolute(dir)||path.resolve(dir)!==dir||await fs.realpath(dir)!==dir) throw Error('Unsafe profiles path');
 // All ancestors must be controlled by root, without non-root group/world write.
 for(let p=dir;;p=path.dirname(p)){
  const s=await fs.lstat(p);
  if(!s.isDirectory()||s.uid!==0||(s.mode&2)||((s.mode&16)&&s.gid!==0)) throw Error('Untrusted directory: '+p);
  if(p==='/')break;
 }
 return fs.open(dir,C.O_RDONLY|C.O_DIRECTORY|C.O_NOFOLLOW);
}
async function publish({profilesDir,workspace,version,uid,expectedSHA256}){
 if(process.getuid()!==0)throw Error('Publisher requires root');
 if(typeof version!=='string'||!/^\d{1,4}(?:\.\d{1,4}){1,3}$/.test(version)||!Number.isSafeInteger(uid)||uid<=0)throw Error('Invalid build identity or version');
 if(!/^\/tmp\/mineos-build-[a-zA-Z0-9]+$/.test(workspace))throw Error('Invalid workspace');
 if(typeof expectedSHA256!=='string'||!/^\p{ASCII_Hex_Digit}{64}$/u.test(expectedSHA256))throw Error('Expected SHA256 required');
 const key=profilesDir+'/spigot_'+version;
 if(active.has(key))throw Error('Publication active');
 active.add(key);
 let root,srcDir,src,out,stage;
 try{
  root=await trustedRoot(profilesDir);
  const base='/proc/self/fd/'+root.fd;
  const dest=base+'/spigot_'+version;
  try{await fs.lstat(dest);throw Error('Compilation already exists');}catch(e){if(e.code!=='ENOENT')throw e;}
  srcDir=await fs.open(workspace,C.O_RDONLY|C.O_DIRECTORY|C.O_NOFOLLOW);
  const ds=await srcDir.stat();if(ds.uid!==uid||(ds.mode&63))throw Error('Unsafe workspace ownership or mode');
  const name='spigot-'+version+'.jar';
  src=await fs.open('/proc/self/fd/'+srcDir.fd+'/'+name,C.O_RDONLY|C.O_NOFOLLOW|C.O_NONBLOCK);
  const s=await src.stat();if(!s.isFile()||s.uid!==uid||s.nlink!==1||s.size<4||s.size>1024**3)throw Error('Unsafe artifact');
  const magic=Buffer.alloc(4);await src.read(magic,0,4,0);if(!magic.equals(Buffer.from([80,75,3,4])))throw Error('Invalid JAR header');
  stage=await fs.mkdtemp(base+'/.publish-');await fs.chmod(stage,0o700);
  out=await fs.open(stage+'/'+name,C.O_WRONLY|C.O_CREAT|C.O_EXCL|C.O_NOFOLLOW,0o644);
  const hash=crypto.createHash('sha256');let count=0;
  // Explicit positioned reads and writes keep descriptor ownership unambiguous.
  const buf=Buffer.alloc(1024*1024);
  while(count<s.size){const {bytesRead}=await src.read(buf,0,Math.min(buf.length,s.size-count),count);if(!bytesRead)throw Error('Artifact truncated');hash.update(buf.subarray(0,bytesRead));let n=0;while(n<bytesRead){const r=await out.write(buf,n,bytesRead-n,count+n);if(!r.bytesWritten)throw Error('Short write');n+=r.bytesWritten;}count+=bytesRead;}
  const digest=hash.digest('hex');if(digest!==expectedSHA256.toLowerCase()||(await src.stat()).size!==s.size)throw Error('Artifact hash or size mismatch');
  await out.sync();await out.close();out=null;
  await fs.chmod(stage,0o755);
  // Trusted parent plus in-process lock; external root writers must not race publication.
  try{await fs.lstat(dest);throw Error('Compilation already exists');}catch(e){if(e.code!=='ENOENT')throw e;}
  await fs.rename(stage,dest);stage=null;
  return {filename:name,size:count,sha256:digest};
 }finally{
  try{if(out)await out.close();if(src)await src.close();if(srcDir)await srcDir.close();if(stage)await fs.rm(stage,{recursive:true,force:true});}finally{try{if(root)await root.close();}finally{active.delete(key);}}
 }
}
module.exports={publish};
