'use strict';
const {createCache}=require('./profile-cache');
const {run}=require('./shared-worker');
const hosts=Object.freeze({
 mojang:['piston-data.mojang.com','launcher.mojang.com'],
 forge:['maven.minecraftforge.net','files.minecraftforge.net'],
 paper:['fill-data.papermc.io'],folia:['fill-data.papermc.io'],velocity:['fill-data.papermc.io'],
 bungeecord:['github.com','release-assets.githubusercontent.com','objects.githubusercontent.com'],
 spigot:['hub.spigotmc.org','github.com','release-assets.githubusercontent.com','objects.githubusercontent.com']
});
function createIntegration({sources,profilesDir,downloader=(options,identity)=>{const {onProgress,...payload}=options;return run('download',payload,identity,onProgress);}}) {
 const providers={};
 for(const group of Object.keys(hosts)) {
  const source=sources[group];
  if(!source || source.request_args || typeof source.handler!=='function') throw Error('Unsupported provider: '+group);
  providers[group]=dir=>new Promise((resolve,reject)=>source.handler(dir,(err,items)=>err?reject(err):resolve(items)));
 }
 const cache=createCache({providers,profilesDir});
 return {cache,async fetch(selection,onProgress,identity){
  if(!selection || typeof selection.id!=='string' || typeof selection.group!=='string') throw Error('Invalid profile selection');
  const profile=cache.snapshot().profiles.find(p=>p.id===selection.id&&p.group===selection.group);
  if(!profile || !Object.hasOwn(hosts,profile.group)) throw Error('Unknown profile');
  if(!profile.filename.endsWith('.jar')) throw Error('Only JAR downloads supported');
  if(profile.group!=='spigot'&&!profile.sha1&&!profile.sha256) throw Error('Missing checksum');
  return downloader({profilesDir,profile,allowedHosts:hosts[profile.group],onProgress:state=>{
   const received=state.received??state.size?.transferred??0;
   const total=state.total??state.size?.total??null;
   const percent=state.percent??(total?Math.min(99,Math.round(received/total*100)):null);
   onProgress?.({...profile,progress:{...state,received,total,percent}});
  }},identity);
 }};
}
module.exports={createIntegration};
