'use strict';
const fs=require('node:fs/promises'),{constants:C}=require('node:fs'),path=require('node:path');
const fd=h=>'/proc/self/fd/'+h.fd;
const open=p=>fs.open(p,C.O_RDONLY|C.O_DIRECTORY|C.O_NOFOLLOW);
async function same(p,h){const a=await fs.lstat(p),b=await h.stat();if(!a.isDirectory()||a.dev!==b.dev||a.ino!==b.ino)throw Error('Directory changed');}
async function remove({profilesDir,version}){
 const uid=process.getuid();if(!uid||!process.getgid())throw Error('Non-root required');
 if(typeof version!=='string'||!/^\d{1,4}(?:\.\d{1,4}){1,3}$/.test(version))throw Error('Invalid version');
 if(!path.isAbsolute(profilesDir)||path.resolve(profilesDir)!==profilesDir||await fs.realpath(profilesDir)!==profilesDir)throw Error('Unsafe profiles path');
 let root,dir;try{
 root=await open(profilesDir);const target=fd(root)+'/spigot_'+version;dir=await open(target);
 const d=await dir.stat();if(d.uid!==uid||(d.mode&0o022))throw Error('Unsafe compilation owner or mode');
 const name='spigot-'+version+'.jar',entries=await fs.readdir(fd(dir));
 if(entries.length!==1||entries[0]!==name)throw Error('Unexpected compilation contents');
 const file=fd(dir)+'/'+name,s=await fs.lstat(file);
 if(!s.isFile()||s.uid!==uid||s.nlink!==1||(s.mode&0o022))throw Error('Unsafe artifact');
 await same(profilesDir,root);await same(target,dir);
 const t=await fs.lstat(file);if(t.dev!==s.dev||t.ino!==s.ino||!t.isFile())throw Error('Artifact changed');
 await fs.unlink(file);await same(target,dir);await fs.rmdir(target);
 }finally{try{if(dir)await dir.close();}finally{if(root)await root.close();}}
}
module.exports={remove};
if(require.main===module)remove(JSON.parse(process.argv[2])).catch(e=>{console.error(e.message);process.exitCode=1;});
