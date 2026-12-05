'use strict';
const fs=require('node:fs/promises'), path=require('node:path'), crypto=require('node:crypto');
const manager=require('./build-manager'), {run}=require('./shared-worker'), {getMetadata}=require('./spigot-metadata'), {download}=require('./download-manager');
let busy=false;
async function build({profilesDir,version,uid,gid,onOutput=()=>{}}){
 manager.validateVersion(version);
 if(![uid,gid].every(n=>Number.isSafeInteger(n)&&n>0&&n<4294967295))throw Error('Invalid build identity');
 if(busy)throw Error('Another compilation is active');
 busy=true;let staging;
 try{
  const meta=await getMetadata(version,{allowLegacy:process.env.BUILD_ALLOW_LEGACY_UNVERIFIED==='true'});
  try{await fs.lstat(path.join(profilesDir,'spigot_'+version));throw Error('Compilation already exists');}catch(e){if(e.code!=='ENOENT')throw e;}
  staging=await fs.mkdtemp('/tmp/mineos-bt-source-');
  const source=await download({profilesDir:staging,profile:{id:'BuildTools-latest',filename:'BuildTools.jar',url:'https://hub.spigotmc.org/jenkins/job/BuildTools/lastSuccessfulBuild/artifact/target/BuildTools.jar'},allowedHosts:['hub.spigotmc.org','github.com','release-assets.githubusercontent.com','objects.githubusercontent.com']});
  onOutput('[BUILD] Java '+meta.java+'; BuildTools SHA256 observed: '+source.sha256+'\n');
  return await manager.withWorkspace({version,uid,gid},async dir=>{
   const jar=path.join(dir,'BuildTools.jar');await fs.copyFile(source.filepath,jar);await fs.chown(jar,uid,gid);await fs.chmod(jar,0o600);
   await manager.runJava({dir,uid,gid,version,javaVersion:meta.java,timeout:Number(process.env.BUILD_TIMEOUT??1800),onOutput});
   const artifact=path.join(dir,'spigot-'+version+'.jar');
   const {constants:C}=require('node:fs');
   const h=await fs.open(artifact,C.O_RDONLY|C.O_NOFOLLOW|C.O_NONBLOCK);
   let digest;
   try{const s=await h.stat();if(!s.isFile()||s.uid!==uid||s.nlink!==1||s.size<4||s.size>1024**3)throw Error('Unsafe artifact');const hash=crypto.createHash('sha256');const b=Buffer.alloc(1024*1024);let pos=0;while(pos<s.size){const {bytesRead}=await h.read(b,0,Math.min(b.length,s.size-pos),pos);if(!bytesRead)throw Error('Truncated artifact');hash.update(b.subarray(0,bytesRead));pos+=bytesRead;}digest=hash.digest('hex');}finally{await h.close();}
   if(meta.sha256&&digest!==meta.sha256)throw Error('Official checksum mismatch');
   const result=await run('publish',{profilesDir,workspace:dir,version,expectedSHA256:meta.sha256??digest},{uid,gid});
   return {...result,verification:meta.sha256?'OFFICIAL':'LOCAL ONLY'};
  });
 }finally{try{if(staging)await fs.rm(staging,{recursive:true,force:true});}finally{busy=false;}}
}
module.exports={build};
