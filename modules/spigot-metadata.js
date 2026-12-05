'use strict';
const JDKS=[8,17,21,25];
function validateVersion(v){if(typeof v!=='string'||!/^\d{1,4}(?:\.\d{1,4}){1,2}$/.test(v))throw Error('Invalid Spigot version');}
function selectMetadata(version,m,{allowLegacy=false}={}){
 validateVersion(version);
 if(!m||typeof m.name!=='string'||!m.refs||!['BuildData','Bukkit','CraftBukkit','Spigot'].every(k=>typeof m.refs[k]==='string'&&/^[a-f0-9]{40}$/i.test(m.refs[k])))throw Error('Invalid Spigot metadata');
 let java;
 if(m.javaVersions===undefined){if(version!=='1.8.8')throw Error('Missing Java range');java=8;}
 else {const r=m.javaVersions;if(!Array.isArray(r)||r.length!==2||!r.every(Number.isSafeInteger)||r[0]>r[1])throw Error('Invalid Java range');java=JDKS.find(j=>j+44>=r[0]&&j+44<=r[1]);}
 if(!java)throw Error('No compatible JDK');
 const sha256=m.hashes?.Spigot;
 if(sha256!==undefined&&(typeof sha256!=='string'||!/^[a-f0-9]{64}$/i.test(sha256)))throw Error('Invalid Spigot checksum');
 if(!sha256&&allowLegacy!==true)throw Error('Official checksum missing');
 return {version,java,sha256:sha256?.toLowerCase()??null,verifiedReference:!!sha256,revision:m.name,refs:{...m.refs}};
}
async function getMetadataOnce(version,options={}){
 validateVersion(version);
 const {secureRequest}=require('./secure-transport');
 const r=await secureRequest(`https://hub.spigotmc.org/versions/${version}.json`,{allowedHosts:['hub.spigotmc.org'],timeout:30000});
 try{if(r.status!==200){const e=Error(`Spigot HTTP ${r.status}`);e.status=r.status;throw e;}let n=0;const chunks=[];for await(const c of r.body){n+=c.length;if(n>1048576)throw Error('Metadata too large');chunks.push(c);}return selectMetadata(version,JSON.parse(Buffer.concat(chunks).toString('utf8')),options);}finally{r.body.destroy();}
}
function transient(e){
 return [408,429,500,502,503,504,522,524].includes(e.status)||
 ['ECONNRESET','ECONNREFUSED','ETIMEDOUT','EAI_AGAIN','EPIPE','ERR_STREAM_PREMATURE_CLOSE','ABORT_ERR'].includes(e.code||e.cause?.code)||
 ['TimeoutError','AbortError'].includes(e.name);
}
async function getMetadata(version,options={}){
 validateVersion(version);
 for(let i=0;;i++){
  try{return await getMetadataOnce(version,options);}
  catch(e){if(i>=2||!transient(e))throw e;console.warn(`[SPIGOT] ${version}: retry ${i+1}/2 (${e.message})`);await new Promise(r=>setTimeout(r,1000*(i+1)));}
 }
}
module.exports={selectMetadata,getMetadata};
