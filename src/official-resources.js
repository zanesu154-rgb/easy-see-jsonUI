import {ResourceCache} from './resource-cache.js';
import {projectResourcePaths,resourcePath} from './resource-overrides.js';
import {VANILLA,isVanilla} from './resources.js';
import {parse} from './core.js';
import {officialIndex} from './official-index.js';

export const OFFICIAL_REF=officialIndex.ref;
export const officialCache=new ResourceCache(OFFICIAL_REF);
// The path index only lists UI and textures; the pinned reference also provides this language file.
const TEXTS=['texts/zh_CN.lang'];
const ROOTS=[`https://raw.githubusercontent.com/Mojang/bedrock-samples/${OFFICIAL_REF}/resource_pack/`,`https://cdn.jsdelivr.net/gh/Mojang/bedrock-samples@${OFFICIAL_REF}/resource_pack/`];

// Shared vanilla files whose name does not follow from their namespace.
const SHARED={common_tabs:'ui_template_tabs',common_buttons:'ui_template_buttons',common_toggles:'ui_template_toggles',common_dialogs:'ui_template_dialogs',common_art:'ui_art_assets_common',common_store:'store_common',gameplay:'gameplay_common',hud_crosshair:'hud_crosshair_overlay',scoreboard:'scoreboards'};

const TIMEOUT=10000,HEDGE=2500,CONCURRENCY=24;
// The address that answered last goes first, so a blocked one is only waited for once.
let preferred=0;
function request(root,path,fetcher) {
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),TIMEOUT);
  const promise=(async()=>{try{
    const response=await fetcher(root+path,{signal:controller.signal});
    if(!response.ok)throw Error(response.status+' '+path);
    return new Uint8Array(await response.arrayBuffer());
  }finally{clearTimeout(timer);}})();
  return {promise,abort:()=>controller.abort()};
}
// Try the second address when the first fails or stays silent, and use whichever answers.
function fromRoots(path,fetcher,hedge=HEDGE) {
  return new Promise((resolve,reject)=>{
    const order=[preferred,...ROOTS.keys()].filter((root,i,all)=>all.indexOf(root)===i),running=[];
    let next=0,failures=0,timer;
    const start=()=>{
      clearTimeout(timer);if(next>=order.length)return;
      const root=order[next++],attempt=request(ROOTS[root],path,fetcher);running.push(attempt);
      if(next<order.length)timer=setTimeout(start,hedge);
      attempt.promise.then(bytes=>{clearTimeout(timer);preferred=root;resolve(bytes);running.forEach(other=>other!==attempt&&other.abort());},
        error=>{if(++failures===order.length)reject(error);else start();});
    };
    start();
  });
}

export async function downloadOfficial(path,{fetcher=fetch,cache=officialCache,stats={cached:0,downloaded:0},writes,hedge}={}) {
  try{const hit=await cache.get(path);if(hit){stats.cached++;return hit;}}catch{}
  const bytes=await fromRoots(path,fetcher,hedge);stats.downloaded++;
  // Saving must not delay the preview.
  const saved=Promise.resolve().then(()=>cache.put(path,bytes)).catch(()=>{});writes?.push(saved);
  return bytes;
}

// Definitions are needed as a whole to lay a screen out. With `definitionsOnly`, textures are
// returned as a list instead of being downloaded; `vanillaTextures` also lists every texture
// that the vanilla definitions mention, not only those of the project.
export async function loadOfficial(project,{fetcher=fetch,progress=()=>{},index=officialIndex,simulation={},extraTextures=[],fontPages=[],cache=officialCache,limit=160,definitionsOnly=false,vanillaTextures=true}={}) {
  const available=new Set(index.paths),overridden=projectResourcePaths(project),skipped=new Set();
  if(index===officialIndex)TEXTS.forEach(path=>available.add(path));
  const resources=new Map(),failed=[],queue=new Set(['ui/_global_variables.json','ui/ui_common.json','ui/ui_template_buttons.json','ui/server_form.json',...TEXTS]);
  const byName=new Map(),named=(name,path)=>byName.has(name)?byName.get(name).push(path):byName.set(name,[path]);
  for(const path of available)if(path.startsWith('ui/')&&path.endsWith('.json')){const name=path.split('/').at(-1).slice(0,-5);named(name,path);if(/^ui\/ui_[^/]+$/.test(path))named(name.slice(3),path);}
  const addNamespace=ns=>{if(Object.hasOwn(SHARED,ns))queue.add('ui/'+SHARED[ns]+'.json');byName.get(ns)?.forEach(path=>queue.add(path));};
  const addTexture=value=>{
    if(typeof value!=='string'||!/^textures\/[\w/.-]+$/.test(value))return;
    const image=/\.(png|jpe?g|json)$/i.test(value)?value:value+'.png';queue.add(image);
    if(/\.(png|jpe?g)$/i.test(image))queue.add(image.replace(/\.(png|jpe?g)$/i,'.json'));
  };
  let collectTextures=true;
  function walk(value) {
    if(typeof value==='string') {
      for(const match of value.matchAll(/(?:@|^)([A-Za-z_][\w:-]*)\.[\w-]+/g))addNamespace(match[1]);
      if(collectTextures)addTexture(value);
    } else if(value&&typeof value==='object')for(const [key,x]of Object.entries(value)){for(const match of key.matchAll(/@([\w:-]+)\./g))addNamespace(match[1]);walk(x);}
  }
  const inspect=bytes=>walk(parse(new TextDecoder().decode(bytes)).data);
  for(const [path,bytes]of project) {
    if(isVanilla(path)){if(path.startsWith(VANILLA+'ui/')&&path.endsWith('.json')){collectTextures=vanillaTextures;inspect(bytes);collectTextures=true;}continue;}
    if(/\.json$/i.test(path)){if(resourcePath(path)?.startsWith('ui/'))queue.add(resourcePath(path));inspect(bytes);}
    else if(/\.[cm]?js$/i.test(path))for(const match of new TextDecoder().decode(bytes).matchAll(/['"`](textures\/[\w/.-]+)['"`]/g))addTexture(match[1]);
  }
  walk(simulation);extraTextures.forEach(addTexture);
  fontPages.filter(path=>/^font\/[\w.-]+\.png$/i.test(path)).forEach(path=>queue.add(path));
  collectTextures=vanillaTextures;
  const stats={cached:0,downloaded:0},writes=[],isDefinition=path=>/^(ui|texts)\//.test(path);
  const done=new Set();let attempted=0,seen=0;const definitions=[],others=[];
  // Queue entries are only ever added, so continue after the last one looked at.
  const collect=()=>{
    if(queue.size===seen)return;
    for(const path of [...queue].slice(seen)) {
      if((overridden.has(path)&&!isDefinition(path))||project.has(VANILLA+path)){done.add(path);skipped.add(path);}
      else if(available.has(path))(isDefinition(path)?definitions:others).push(path);
    }
    seen=queue.size;
  };
  const fetchOne=async path=>{
    done.add(path);progress({done:done.size,pending:queue.size-done.size});
    try{const bytes=await downloadOfficial(path,{fetcher,cache,stats,writes});resources.set(VANILLA+path,bytes);if(path.startsWith('ui/'))inspect(bytes);}catch(e){failed.push({path,error:e.message});}
  };
  await new Promise(resolve=>{
    let active=0;
    const pump=()=>{
      collect();
      while(active<CONCURRENCY&&attempted<limit) {
        // Definitions come first, so an interrupted download still lays out correctly.
        const path=definitions.shift()||(definitionsOnly?undefined:others.shift());if(!path)break;
        attempted++;active++;fetchOne(path).then(()=>{active--;pump();});
      }
      if(!active)resolve();
    };
    pump();
  });
  await Promise.all(writes);
  return {...stats,resources,failed,skipped:[...skipped],ref:OFFICIAL_REF,limited:definitions.length>0||(!definitionsOnly&&others.length>0),textures:others.filter(path=>!path.endsWith('.json'))};
}
