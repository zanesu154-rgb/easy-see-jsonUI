import {parse} from './core.js';
import {stripFormatting} from './text.js';
const decode=bytes=>new TextDecoder().decode(bytes);
export function normalizeModule(path){const parts=[];for(const part of path.split('/')){if(part==='..'){if(!parts.length)throw Error('模块路径越界：'+path);parts.pop();}else if(part&&part!=='.')parts.push(part);}return parts.join('/');}
export function resolveModule(from,specifier,sources){
 if(specifier.startsWith('@minecraft/'))return specifier;
 if(!specifier.startsWith('.'))throw Error('不支持外部模块：'+specifier);
 const path=normalizeModule(from.slice(0,from.lastIndexOf('/')+1)+specifier);
 for(const candidate of [path,path+'.js',path+'/index.js'])if(Object.hasOwn(sources,candidate))return candidate;
 throw Error('未找到模块：'+specifier+'（来自 '+from+'）');
}
// Only manifest-declared entry points run. Merely browsing/importing a pack never executes it.
export function scriptProject(files){
 const packs=[],sources=Object.create(null),names=Object.create(null),packNames=new Map(),items=[],entities=Object.create(null);
 for(const [path,bytes] of files){
  if(/\.[cm]?js$/i.test(path))sources[path]=decode(bytes);
  if(/(?:^|\/)texts\/zh_CN\.lang$/i.test(path))for(const line of decode(bytes).split(/\r?\n/)){const index=line.indexOf('=');if(index>0){const key=line.slice(0,index).trim(),value=stripFormatting(line.slice(index+1).split('##')[0].trim()),root=path.slice(0,path.lastIndexOf('texts/'));names[key]=value;if(!packNames.has(root))packNames.set(root,Object.create(null));packNames.get(root)[key]=value;}}
 }
 for(const [path,bytes] of files){
  if(/(?:^|\/)manifest.json$/i.test(path)){const manifest=parse(decode(bytes)).data,root=path.slice(0,-'manifest.json'.length);for(const mod of manifest?.modules||[])if(mod.type==='script'&&typeof mod.entry==='string'){
   const entry=normalizeModule(root+mod.entry);packs.push({id:entry,entry,root,name:packNames.get(root)?.[manifest.header?.name]||(manifest.header?.name&&!/[.]name$/.test(manifest.header.name)?manifest.header.name:root.replace(/\/$/,''))||'行为包',missing:!Object.hasOwn(sources,entry)});
  }}
  if(/(?:^|\/)items\/.*\.json$/i.test(path)){const item=parse(decode(bytes)).data?.['minecraft:item'];if(item?.description?.identifier){const id=item.description.identifier,value=item.components?.['minecraft:display_name']?.value;items.push({id,...(item.description.menu_category?.is_hidden_in_commands?{hidden:true}:{}),name:names[value]||stripFormatting(value||'')||names['item.'+id+'.name']||names['item.'+id]||id});}}
  if(/(?:^|\/)entities\/.*\.json$/i.test(path)){const entity=parse(decode(bytes)).data?.['minecraft:entity'],inventory=entity?.components?.['minecraft:inventory'];if(inventory&&typeof entity.description?.identifier==='string')entities[entity.description.identifier]={size:Number.isInteger(inventory.inventory_size)?inventory.inventory_size:5,containerType:String(inventory.container_type||'none')};}
 }
 return {packs,sources,items,entities};
}
const mentions=(code,id)=>code.includes('"'+id+'"')||code.includes("'"+id+"'");
// Chest screens drawn on an entity the script spawns. Which item opens them is only known by trying, so every item the
// scripts mention is a candidate; the ones named next to the spawning code come first.
export function containerActions(project,loaded){
 if(!Object.keys(project.entities||{}).length)return [];
 const sources=loaded.map(file=>project.sources[file]||''),spawning=sources.filter(source=>/\.spawnEntity\s*\(/.test(source)).join('\n');
 if(!spawning)return [];
 const all=sources.join('\n'),near=[],far=[];
 for(const item of project.items)if(!item.hidden){if(mentions(spawning,item.id))near.push(item);else if(mentions(all,item.id))far.push(item);}
 return [...near,...far].map(item=>({event:'openContainer',item:item.id,label:'手持并打开 '+item.name}));
}
// Packs whose own scripts may open the container with this title: the ones that write the title out come first.
export function openingPacks(project,title){
 const escaped=title&&JSON.stringify(title).slice(1,-1).replace(/[^ -~]/g,char=>'\\u'+char.charCodeAt(0).toString(16).padStart(4,'0'));
 return project.packs.filter(pack=>!pack.missing).map(pack=>{
  const files=Object.keys(project.sources).filter(file=>file.startsWith(pack.root)),items=containerActions(project,files).map(action=>action.item);
  return {entry:pack.entry,items,named:Boolean(title)&&files.some(file=>project.sources[file].includes(title)||project.sources[file].includes(escaped))};
 }).filter(pack=>pack.items.length).sort((a,b)=>b.named-a.named);
}
// Scripts that open chest screens in an import that has no such screen. Templates and lone behaviour packs look like this.
export function screenlessPacks(project,routes){
 if(!project||routes.some(route=>route.kind==='container'&&route.sample!=='普通箱子'))return [];
 return openingPacks(project).map(pack=>project.packs.find(item=>item.entry===pack.entry).name);
}
// Conservative candidates: item definitions referenced by reachable scripts. Actual events come from subscriptions.
export function actionCandidates(project,loaded,events){
 const result=containerActions(project,loaded);
 for(const event of events){
  if(['itemUse','itemCompleteUse','itemReleaseUse'].includes(event.name)){
   const code=loaded.map(file=>project.sources[file]||'').filter(source=>source.includes('\"'+event.name+'\"')||source.includes("'"+event.name+"'")||source.includes('.'+event.name)).join('\n');
   const candidates=[...project.items],known=new Set(candidates.map(item=>item.id));
   for(const match of code.matchAll(/(?:typeId\s*(?:===|!==|==|!=)\s*|case\s+)(["'])([a-z0-9_.-]+:[a-z0-9_./-]+)\1/g)){if(!known.has(match[2])){known.add(match[2]);candidates.push({id:match[2],name:match[2]});}}
   for(const match of code.matchAll(/\bconst\s+(\w+)\s*=\s*(["'])([a-z0-9_.-]+:[a-z0-9_./-]+)\2/g)){if(!known.has(match[3])&&new RegExp('typeId\\s*(?:===|!==|==|!=)\\s*'+match[1]+'\\b').test(code)){known.add(match[3]);candidates.push({id:match[3],name:match[3]});}}
   for(const item of candidates)if(code.includes('"'+item.id+'"')||code.includes("'"+item.id+"'"))result.push({event:event.name,item:item.id,label:(event.name==='itemUse'?'右键 ':event.name==='itemReleaseUse'?'松开 ':'完成使用 ')+item.name,approximate:true});
  }else if(event.name==='playerDimensionChange')for(const dimension of ['overworld','nether','the_end'])result.push({event:event.name,dimension,label:'进入 '+dimension});
  else if(['playerSpawn','playerJoin','scriptEventReceive'].includes(event.name))result.push({event:event.name,phase:event.name==='scriptEventReceive'?event.phase:undefined,label:({playerSpawn:'玩家出生',playerJoin:'玩家加入',scriptEventReceive:'发送脚本事件'})[event.name]});
 }
 return result.filter((value,index,list)=>list.findIndex(other=>other.event===value.event&&other.item===value.item&&other.dimension===value.dimension&&other.phase===value.phase)===index);
}
