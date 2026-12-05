'use strict';
const fs = require('node:fs');
const path = require('node:path');
const safeName = s => typeof s === 'string' && s.length > 0 && s !== '.' && s !== '..' && !/[\/\\\x00-\x1f\x7f]/.test(s);
function createCache({providers, profilesDir, ttl=300000, retryDelay=30000, concurrency=2, now=Date.now}={}) {
    if (!providers || !Object.keys(providers).length || !path.isAbsolute(profilesDir) || !Number.isInteger(concurrency) || concurrency<1 || !Number.isFinite(ttl) || ttl<0 || !Number.isFinite(retryDelay) || retryDelay<0) throw new Error('Invalid cache configuration');
    const states = new Map(Object.entries(providers).map(([group,load])=>[group,{load,items:null,next:0,error:null}]));
    let active=null;
    function snapshot() {
        const profiles=[], status={};
        for (const [group,s] of states) {
            status[group]={count:s.items?.length||0,stale:!!s.error,error:s.error};
            for (const p of s.items||[]) {
                let downloaded=false;
                try { downloaded=fs.lstatSync(path.join(profilesDir,p.id,p.filename)).isFile(); } catch(e) { if(e.code!=='ENOENT' && e.code!=='ENOTDIR') throw e; }
                profiles.push({...structuredClone(p),downloaded});
            }
        }
        return {profiles,status};
    }
    async function refresh(force) {
        const pending=[...states].filter(([,s])=>force||now()>=s.next);
        let cursor=0;
        async function worker(){
            while(cursor<pending.length){
                const [group,s]=pending[cursor++];
                try {
                    const items=await s.load(profilesDir);
                    if(!Array.isArray(items)||!items.length) throw new Error('Empty or invalid catalog');
                    const ids=new Set();
                    for(const p of items){
                        if(p.group!==group||!safeName(p.id)||!safeName(p.filename)||ids.has(p.id)) throw new Error('Invalid or duplicate profile');
                        ids.add(p.id);
                    }
                    // Providers currently return partial catalogs on individual errors.
                    // Reject disappearing IDs until providers expose completeness explicitly.
                    if(s.items?.some(p=>!ids.has(p.id))) throw new Error('Catalog lost existing IDs; retaining previous catalog');
                    s.items=structuredClone(items); s.error=null; s.next=now()+ttl;
                }catch(e){s.error=String(e?.message||e?.code||e);s.next=now()+retryDelay;}
            }
        }
        await Promise.all(Array.from({length:Math.min(concurrency,pending.length)},worker));
        return snapshot();
    }
    return {get({force=false}={}){if(!active)active=refresh(force).finally(()=>{active=null;});return active.then(()=>snapshot());},snapshot};
}
module.exports={createCache};
