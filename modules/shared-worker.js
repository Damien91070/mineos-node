'use strict';
const {spawn,execFile}=require('node:child_process');
const exec=require('node:util').promisify(execFile);
const path=require('node:path');
const active=new Set();
async function run(operation,options,identity,onProgress=()=>{}) {
 if(process.getuid()!==0)throw Error('Root dispatcher required');
 const {uid,gid,username}=identity||{};
 if(![uid,gid].every(n=>Number.isSafeInteger(n)&&n>0&&n<4294967295))throw Error('Invalid identity');
 if(username!==undefined){
  if(typeof username!=='string'||!/^[a-z_][a-z0-9_-]*$/.test(username))throw Error('Invalid username');
  for(const [flag,value] of [['-u',uid],['-g',gid]])if(Number((await exec('/usr/bin/id',[flag,'--',username],{timeout:5000})).stdout.trim())!==value)throw Error('Account identity changed');
 }
 if(!['download','publish','remove'].includes(operation))throw Error('Invalid operation');
 const key=JSON.stringify([options.profilesDir,operation==='download'?options.profile.id: 'spigot_'+options.version,operation==='download'?options.profile.filename:'build']);
 if(active.has(key))throw Error('Operation already active');active.add(key);
 try{return await new Promise((resolve,reject)=>{
  const child=spawn('/usr/bin/setpriv',['--reuid',String(uid),'--regid',String(gid),'--clear-groups','--no-new-privs','--',process.execPath,__filename,operation],{env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'},stdio:['pipe','pipe','pipe']});
  let result, failure, buffer='',stderr='';
  child.on('error',reject);child.stdin.on('error',e=>{failure=e;});
  child.stderr.on('data',b=>{stderr=(stderr+b).slice(-8192);});
  child.stdout.setEncoding('utf8');child.stdout.on('data',s=>{buffer+=s;if(buffer.length>1048576){failure=Error('Worker output limit');child.kill();return;}let i;while((i=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,i);buffer=buffer.slice(i+1);try{const m=JSON.parse(line);if(m.progress){try{onProgress(m.progress);}catch{}}else if(m.error)failure=Error(m.error);else if(Object.hasOwn(m,'result'))result=m.result;else throw Error('Invalid worker message');}catch(e){failure=e;child.kill();}}});
  child.on('close',(code,signal)=>{if(failure||code!==0||result===undefined)reject(failure||Error(stderr.trim()||`Worker failed: ${code}/${signal}`));else resolve(result);});
  child.stdin.end(JSON.stringify(options));
 });}finally{active.delete(key);}
}
module.exports={run};
if(require.main===module)(async()=>{
 if(!process.getuid()||!process.getgid())throw Error('Non-root worker required');
 let input='';for await(const chunk of process.stdin){input+=chunk;if(input.length>1048576)throw Error('Input limit');}
 const options=JSON.parse(input),send=m=>process.stdout.write(JSON.stringify(m)+'\n');let result;
 switch(process.argv[2]){
 case 'download':result=await require('./shared-download').sharedDownload({...options,onProgress:p=>send({progress:p})});break;
 case 'publish':result=await require('./shared-build-publisher').publish(options);break;
 case 'remove':await require('./shared-build-remove').remove(options);result=true;break;
 default:throw Error('Invalid operation');}
 send({result});
})().catch(e=>{process.stdout.write(JSON.stringify({error:e.message})+'\n');process.exitCode=1;});
