'use strict';
const fs = require('node:fs/promises');
const {spawn} = require('node:child_process');
const path = require('node:path');
const active = new Set();
function validateVersion(version) {
  if (typeof version !== 'string' || !/^\d{1,4}(?:\.\d{1,4}){1,3}$/.test(version)) throw new Error('Invalid Minecraft version');
  return version;
}
async function withWorkspace({version, uid, gid}, work) {
  validateVersion(version);
  if (![uid,gid].every(n=>Number.isSafeInteger(n)&&n>0&&n<4294967295)) throw new Error('Invalid build identity');
  if (active.has(version)) throw new Error('Build already active');
  active.add(version);
  let dir;
  try {
    dir=await fs.mkdtemp('/tmp/mineos-build-');
    await fs.chmod(dir,0o700);
    await fs.chown(dir,uid,gid);
    return await work(dir);
  } finally {
    try { if(dir) await fs.rm(dir,{recursive:true,force:true}); }
    finally {active.delete(version);}
  }
}
function javaHome(version=25) {
  if (![8,17,21,25].includes(version)) throw Error('Unsupported JDK');
  return `/usr/lib/jvm/java-${version}-temurin-amd64`;
}
function runProcess({dir,uid,gid,binary,args,javaVersion=25,timeout=Number(process.env.BUILD_TIMEOUT ?? 900),grace=10,onOutput=()=>{}}) {
  if (![uid,gid].every(n=>Number.isSafeInteger(n)&&n>0&&n<4294967295)) throw new Error('Invalid build identity');
  if (!Number.isInteger(timeout)||timeout<1||timeout>86400||!Number.isInteger(grace)||grace<1||grace>60) throw new Error('Invalid build timeout');
  if (typeof dir !== 'string' || !/^\/tmp\/mineos-build-[a-zA-Z0-9]+$/.test(dir)) throw new Error('Invalid workspace');
  const home=javaHome(javaVersion);
  return new Promise((resolve,reject)=>{
    const child=spawn('/usr/bin/setpriv',['--reuid',String(uid),'--regid',String(gid),'--clear-groups','--no-new-privs','--',binary,...args],{cwd:dir,detached:true,env:{PATH:home+'/bin:/usr/bin:/bin',HOME:dir,JAVA_TOOL_OPTIONS:'-Duser.home='+dir,JAVA_HOME:home,LANG:'C.UTF-8'},stdio:['ignore','pipe','pipe']});
    let expired=false, failure, forceTimer;
    function signalGroup(signal){if(child.pid)try{process.kill(-child.pid,signal);}catch(e){if(e.code!=='ESRCH')failure=e;}}
    const timer=setTimeout(()=>{expired=true;signalGroup('SIGTERM');forceTimer=setTimeout(()=>signalGroup('SIGKILL'),grace*1000);},timeout*1000);
    for(const stream of [child.stdout,child.stderr]) stream.on('data',data=>{try{onOutput(data.toString());}catch{}});
    child.once('error',e=>{failure=e;});
    child.once('exit',()=>{clearTimeout(timer);clearTimeout(forceTimer);signalGroup('SIGKILL');});
    child.once('close',(code,signal)=>{clearTimeout(timer);clearTimeout(forceTimer);if(failure)reject(failure);else if(expired)reject(new Error('BuildTools timeout'));else if(code===0)resolve();else reject(new Error(`BuildTools failed: ${code ?? signal}`));});
  });
}
function runJava({dir,uid,gid,version,onOutput,timeout,javaVersion=25}) {
  validateVersion(version);
  return runProcess({dir,uid,gid,timeout,onOutput,javaVersion,binary:javaHome(javaVersion)+'/bin/java',args:['-Xms512M','-jar',path.join(dir,'BuildTools.jar'),'--rev',version]});
}
module.exports={validateVersion,withWorkspace,runJava,runProcess,javaHome};
