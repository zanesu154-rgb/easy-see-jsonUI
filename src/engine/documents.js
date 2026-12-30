import {cached} from '../cache.js';
import {parse} from '../core.js';
import {isVanilla} from '../resources.js';
import {vanillaRootIndex} from '../vanilla-root-index.js';
import {sameDefinition} from '../baseline.js';
import {applyVariables,flatScope} from './variables.js';
import {platformVariables} from './platform.js';
import {packRank,packRoot} from './packs.js';
import {withNamespace} from './namespace.js';

const decode=bytes=>new TextDecoder().decode(bytes);
export const record=value=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));

// Every definition in every pack, indexed by "namespace.name".
export function documents(files){return cached(files,'engine:documents',()=>{
 const docs=new Map(),index=new Map();
 for(const [file,bytes]of files){
  if(!/\.json$/i.test(file)||file.includes('/textures/'))continue;
  const data=withNamespace(file,parse(decode(bytes)).data);if(!data?.namespace)continue;docs.set(file,data);
  for(const [name,obj]of Object.entries(data))if(record(obj)&&!name.startsWith('$')){
   const key=data.namespace+'.'+name.split('@')[0],list=index.get(key)||[];
   list.push({file,name,obj,namespace:data.namespace});index.set(key,list);
  }
 }
 return {docs,index};
});}

// "a/b/c" addresses a control nested inside definition a. Find it as written, before any path overrides.
export function nestedDefinition(files,namespace,address,originFile){
 const [root,...names]=address.split('/');
 for(const layer of [...definitionLayers(files,namespace+'.'+root,originFile).layers].reverse()){
  let found={...layer,path:[layer.name]};
  for(const name of names){
   const list=Array.isArray(found?.obj.controls)?found.obj.controls:[];let next;
   list.forEach((entry,i)=>{if(record(entry))for(const [key,obj]of Object.entries(entry))if(!next&&record(obj)&&key.split('@')[0]===name)next={...found,name:key,obj,path:[...found.path,'controls',i,key]};});
   found=next;if(!found)break;
  }
  if(found)return found;
 }
}

// Files a pack leaves out of its own _ui_defs.json are not loaded by the game: old copies and backups live there.
function leftOut(files,file){
 const root=packRoot(files,file),listed=cached(files,'engine:ui-defs:'+root,()=>{const bytes=files.get((root&&!root.endsWith('/')?root+'/':root)+'ui/_ui_defs.json'),list=bytes&&parse(decode(bytes)).data?.ui_defs;return Array.isArray(list)?new Set(list):null;});
 const at=file.indexOf('ui/',root.length);
 return Boolean(listed&&at>=0&&!listed.has(file.slice(at))&&!vanillaRootIndex.files[file.split('/').at(-1)]);
}

// Definitions of one control, lowest layer first. One pack contributes at most one layer.
export function definitionLayers(files,key,originFile){
 const all=documents(files).index.get(key)||[];
 const cache=cached(files,'engine:layers',()=>new Map()),cacheKey=key+'\n'+(all.some(item=>item.file===originFile)?originFile:'');
 if(cache.has(cacheKey))return cache.get(cacheKey);
 const packs=new Map(),conflicts=[];
 for(const item of all){
  const root=packRoot(files,item.file),previous=packs.get(root);
  if(!previous){packs.set(root,item);continue;}
  const skipped=leftOut(files,item.file);if(skipped!==leftOut(files,previous.file)){if(!skipped)packs.set(root,item);continue;}
  if(item.file!==previous.file&&!sameDefinition(item.obj,previous.obj)&&!isVanilla(item.file))conflicts.push(item.file,previous.file);
  // Within a pack, prefer the file being resolved, then the later definition.
  if(previous.file!==originFile)packs.set(root,item);
 }
 const layers=[...packs.values()].sort((a,b)=>packRank(files,a.file)-packRank(files,b.file));
 const result={layers,conflicts:[...new Set(conflicts)]};
 cache.set(cacheKey,result);return result;
}

// Palette values are fallback lookups, not copied into every control.
export function globalVariables(files){return cached(files,'engine:globals',()=>[...files]
 .filter(([path])=>/(^|\/)ui\/_global_variables\.json$/.test(path))
 .sort(([a],[b])=>packRank(files,a)-packRank(files,b))
 .reduce((scope,[,bytes])=>flatScope(applyVariables(scope,parse(decode(bytes)).data)),{...platformVariables}));}
