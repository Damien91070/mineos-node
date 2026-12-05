'use strict';
const fs=require('node:fs/promises'),{constants:C}=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const fd=h=>'/proc/self/fd/'+h.fd;
const openDir=p=>fs.open(p,C.O_RDONLY|C.O_DIRECTORY|C.O_NOFOLLOW);
async function same(p,h){const a=await fs.lstat(p),b=await h.stat();if(!a.isDirectory()||a.dev!==b.dev||a.ino!==b.ino)throw Error('Directory changed');}
async function publish({profilesDir,workspace,version,expectedSHA256}){
 if(!process.getuid()||!process.getgid())throw Error('Non-root required');
 if(typeof version!=='string'||!/^\d{1,4}(?:\.\d{1,4}){1,3}$/.test(version)||typeof expectedSHA256!=='string'||!/^[a-f0-9]{64}$/i.test(expectedSHA256))throw Error('Invalid version or checksum');
 if(!path.isAbsolute(profilesDir)||path.resolve(profilesDir)!==profilesDir||await fs.realpath(profilesDir)!==profilesDir)throw Error('Unsafe profiles path');
 if(!/^\/tmp\/mineos-build-[a-zA-Z0-9]+$/.test(workspace))throw Error('Invalid workspace');
 const name='spigot-'+version+'.jar',folder='spigot_'+version;
 let root,work,src,dir,stage,out,stagePath,dest,created=false,linked=false;
 try{
  root=await openDir(profilesDir);work=await openDir(workspace);
  const w=await work.stat();if(w.uid!==process.getuid()||(w.mode&63))throw Error('Unsafe workspace');
  src=await fs.open(fd(work)+'/'+name,C.O_RDONLY|C.O_NOFOLLOW|C.O_NONBLOCK);
  const s=await src.stat();if(!s.isFile()||s.uid!==process.getuid()||s.nlink!==1||s.size<4||s.size>1024**3)throw Error('Unsafe artifact');
  const magic=Buffer.alloc(4);if((await src.read(magic,0,4,0)).bytesRead!==4||!magic.equals(Buffer.from([80,75,3,4])))throw Error('Invalid JAR header');
  stagePath=await fs.mkdtemp(fd(root)+'/.build-publish-');stage=await openDir(stagePath);
  const st=await stage.stat();if(st.uid!==process.getuid()||(st.mode&63))throw Error('Unsafe staging');
  out=await fs.open(fd(stage)+'/artifact',C.O_WRONLY|C.O_CREAT|C.O_EXCL|C.O_NOFOLLOW,0o600);
  const hash=crypto.createHash('sha256'),buf=Buffer.alloc(1024*1024);let pos=0;
  while(pos<s.size){const {bytesRead}=await src.read(buf,0,Math.min(buf.length,s.size-pos),pos);if(!bytesRead)throw Error('Truncated artifact');hash.update(buf.subarray(0,bytesRead));let n=0;while(n<bytesRead){const r=await out.write(buf,n,bytesRead-n,pos+n);if(!r.bytesWritten)throw Error('Short write');n+=r.bytesWritten;}pos+=bytesRead;}
  const digest=hash.digest('hex');if(digest!==expectedSHA256.toLowerCase()||(await src.stat()).size!==s.size)throw Error('Checksum mismatch');
  await out.chmod(0o644);await out.sync();await same(profilesDir,root);
  dest=fd(root)+'/'+folder;await fs.mkdir(dest,{mode:0o755});created=true;dir=await openDir(dest);
  const d=await dir.stat();if(d.uid!==process.getuid()||(d.mode&0o022))throw Error('Unsafe destination');
  await same(profilesDir,root);await same(dest,dir);await fs.link(fd(stage)+'/artifact',fd(dir)+'/'+name);linked=true;
  return {filename:name,size:pos,sha256:digest};
 }finally{
  const cleanup=async(fn)=>{try{await fn();}catch(e){console.error('[CLEANUP]',e.message);}};
  if(out)await cleanup(()=>out.close());
  if(stage){await cleanup(()=>fs.unlink(fd(stage)+'/artifact'));await cleanup(async()=>{await same(stagePath,stage);await fs.rmdir(stagePath);});await cleanup(()=>stage.close());}
  if(created&&!linked&&dir)await cleanup(async()=>{await same(dest,dir);await fs.rmdir(dest);});
  for(const h of [dir,src,work,root])if(h)await cleanup(()=>h.close());
 }
}
module.exports={publish};
