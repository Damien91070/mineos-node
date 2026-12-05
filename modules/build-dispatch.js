'use strict';
const fs=require('node:fs/promises'), path=require('node:path');
const exec=require('node:util').promisify(require('node:child_process').execFile);
const ops=require('./build-operations');
const {validateVersion}=require('./build-manager');
const active=new Set();
async function dispatch({command,args,username,uid,gid,profilesDir,serversDir,admin=process.env.USER_NAME}){
 if(![uid,gid].every(n=>Number.isSafeInteger(n)&&n>0&&n<4294967295)||typeof username!=='string'||!/^[a-z_][a-z0-9_-]*$/.test(username))throw Error('Invalid identity');
 if(!args||args.type!=='spigot')throw Error('Invalid build type');
 const version=validateVersion(args.version);
 const key=profilesDir+'/'+version;
 if(active.has(key))throw Error('Operation already active');
 active.add(key);
 try{
  if(command==='delete_build'){
   if(!admin||username!==admin)throw Error('Administrator required');
    await require('./shared-worker').run('remove',{profilesDir,version},{username,uid,gid});return 'Compilation deleted';
  }
  if(command!=='copy_to_server')throw Error('Invalid operation');
  const serverName=args.server_name;
  if(typeof serverName!=='string'||!serverName.length||serverName.length>200||serverName==='.'||serverName==='..'||/[\/\\\x00-\x1f\x7f]/.test(serverName))throw Error('Invalid server name');
  const dest=path.join(serversDir,serverName);
  const s=await fs.lstat(dest);
  if(!s.isDirectory()||s.gid===0||await fs.realpath(dest)!==dest)throw Error('Unsafe server directory');
  const groups=(await exec('/usr/bin/id',['-G','--',username],{timeout:5000})).stdout.trim().split(/\s+/).map(Number);
  if(!groups.includes(s.gid))throw Error('Server group membership required');
  const actualUid=Number((await exec('/usr/bin/id',['-u','--',username],{timeout:5000})).stdout.trim());
  const actualGid=Number((await exec('/usr/bin/id',['-g','--',username],{timeout:5000})).stdout.trim());
  if(actualUid!==uid||actualGid!==gid)throw Error('Account identity changed');
  const groupArgs=s.gid===gid?['--clear-groups']:['--groups',String(s.gid)];
  const payload=JSON.stringify({profilesDir,serversDir,version,serverName,expectedGid:s.gid});
  const {stdout}=await exec('/usr/bin/setpriv',['--reuid',String(uid),'--regid',String(gid),...groupArgs,'--no-new-privs','--',process.execPath,path.join(__dirname,'build-operations.js'),payload],{timeout:300000,maxBuffer:1024*1024,env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'}});
  const r=JSON.parse(stdout);return `Copied: ${r.copied.length}; skipped (existing): ${r.skipped.length}`;
 }finally{active.delete(key);}
}
module.exports={dispatch};
