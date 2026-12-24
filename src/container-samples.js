import {officialPaths,officialState} from './official-paths.js';
import {expressionTree} from './expression.js';
import {resolveScene} from './resolver.js';
import {cached} from './cache.js';
import {isVanilla} from './resources.js';

// Script-driven chest screens choose what to show from the item names in their slots, so without
// data they are blank. These samples are read from the screen's own bindings; no script is run.
const ITEM_NAMES=new Set(['#hover_text','#item_name']);
const itemName=tree=>tree?.type==='ref'&&ITEM_NAMES.has(tree.value);
const literal=tree=>tree?.type==='literal'&&typeof tree.value==='string'&&tree.value!=='';
// The item name itself, or the name with pieces such as colour codes removed.
const derivedName=tree=>itemName(tree)||tree?.type==='binary'&&tree.op==='-'&&literal(tree.right)&&derivedName(tree.left);

// Texts the item name has to contain for the expression to hold, or null when it depends on something else.
export function requiredName(tree){
 if(tree?.type==='binary'&&tree.op==='and'){const left=requiredName(tree.left),right=requiredName(tree.right);return left&&right?[...left,...right]:null;}
 if(tree?.type==='unary'&&tree.op==='not'&&tree.value?.type==='binary'&&tree.value.op==='='){
  for(const [cut,whole]of [[tree.value.left,tree.value.right],[tree.value.right,tree.value.left]])
   if(itemName(whole)&&cut?.type==='binary'&&cut.op==='-'&&itemName(cut.left)&&literal(cut.right))return [cut.right.value];
 }
 if(tree?.type==='binary'&&tree.op==='='){
  if(derivedName(tree.left)&&literal(tree.right))return [tree.right.value];
  if(derivedName(tree.right)&&literal(tree.left))return [tree.left.value];
 }
 return null;
}
const bindings=obj=>(Array.isArray(obj.bindings)?obj.bindings:[]).filter(binding=>typeof binding?.source_property_name==='string');
const children=obj=>(Array.isArray(obj.controls)?obj.controls:[]).flatMap(entry=>entry&&typeof entry==='object'?Object.entries(entry):[]).filter(([,child])=>child&&typeof child==='object');
const slotScope=(obj,scope)=>({collection:obj.collection_name||scope.collection,slot:Number.isInteger(obj.collection_index)?obj.collection_index:scope.slot});

function condition(obj,{collection,slot}){
 if(collection!=='container_items'||slot===undefined)return null;
 const names=bindings(obj).filter(binding=>binding.target_property_name==='#visible').map(binding=>requiredName(expressionTree(binding.source_property_name).tree));
 return names.length&&names.every(Boolean)?names.flat():null;
}

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const cutLength=tree=>tree?.type==='binary'&&tree.op==='*'&&literal(tree.left)?Number(/^%\.(\d+)s$/.exec(tree.left.value)?.[1]??NaN):NaN;
// The item name for which an expression gives `target`: `skip` free characters, then `text`, or a known `start`.
export function nameFor(tree,target){
 if(itemName(tree))return {skip:0,text:target};
 if(tree?.type!=='binary')return null;
 if(tree.op==='-'&&literal(tree.right))return target.includes(tree.right.value)?null:nameFor(tree.left,target);
 // "x minus its first N characters" leaves N characters free.
 if(tree.op==='-'&&same(tree.right?.right,tree.left)&&cutLength(tree.right)>=0){const inner=nameFor(tree.left,target);return inner?.text!==undefined&&!inner.skip?{skip:cutLength(tree.right),text:inner.text}:null;}
 if(tree.op==='+'&&literal(tree.left))return target.startsWith(tree.left.value)?nameFor(tree.right,target.slice(tree.left.value.length)):null;
 if(cutLength(tree)>=target.length){const inner=nameFor(tree.right,target);return inner?.text!==undefined&&!inner.skip?{start:inner.text}:null;}
 return null;
}

// "page:1" and "page:2" are alternatives of one family, "|camp:a|" belongs to another.
const family=names=>names.map(name=>name.replace(/:[^:]*$/,':')).join('\n');
function texts(obj){
 const found=new Set();
 const walk=node=>{if(node.type==='label'&&typeof node.text==='string'&&/^[^#$]/.test(node.text))found.add(node.text);for(const [,child]of children(node))walk(child);};
 walk(obj);return found;
}
const interactive=obj=>obj.type==='label'||obj.type==='button'||children(obj).some(([,child])=>interactive(child));
// Texts that switch a page off, such as the marker of an overlay in front of it.
function excluded(obj){
 const found=[],walk=tree=>{
  if(tree?.type==='unary'&&tree.op==='not'){const names=requiredName(tree.value);if(names)found.push(...names);}
  if(tree?.type==='binary'){if(tree.op==='and'){walk(tree.left);walk(tree.right);}else if(tree.op==='=')for(const [cut,whole]of [[tree.left,tree.right],[tree.right,tree.left]])if(itemName(whole)&&cut?.op==='-'&&itemName(cut.left)&&literal(cut.right))found.push(cut.right.value);}
 };
 for(const binding of bindings(obj))if(['#visible','#enabled'].includes(binding.target_property_name))walk(expressionTree(binding.source_property_name).tree);
 return found;
}

// Parts shared by several pages, such as a chapter list, wait for their own text in the same slot.
// Pick the one that shows most of the page's own texts; overlays the page excludes stay closed.
function companions(page,pages){
 const groups=new Map(),blocked=excluded(page.obj),own=texts(page.obj),names=[];
 if(!blocked.length)return names;
 for(const other of pages)if(other.scope.slot===page.scope.slot&&family(other.names)!==family(page.names)){const key=family(other.names);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(other);}
 const size=pages.filter(other=>family(other.names)===family(page.names)).length;
 for(const group of groups.values()){
  if(group.length>=size)continue;
  const members=group.filter(other=>excluded(other.obj).some(text=>blocked.includes(text)));
  const score=other=>[...texts(other.obj)].filter(text=>[...own].some(mine=>text===mine||text.startsWith(mine+'.')||mine.startsWith(text+'.'))).length;
  const best=members.sort((a,b)=>score(b)-score(a))[0];if(best)names.push(...best.names);
 }
 return names;
}

function samplePage(page,pages,root,paths){
 const slots=new Map(),state=index=>{if(!slots.has(index))slots.set(index,{names:[],start:'',skip:0,text:undefined});return slots.get(index);};
 state(page.scope.slot).names.push(...page.names,...companions(page,pages));
 const nameOf=({names,start,skip,text})=>text===undefined?names.join('')||start:(statusCode(start,text)).slice(0,skip).padEnd(skip,'|')+text;
 const open=(slot,names)=>slots.has(slot)&&names.every(name=>nameOf(slots.get(slot)).includes(name));
 // A status badge is often picked by one letter. Follow the state named by the frame when the pack has that badge.
 const badges=new Map();
 const statusCode=(start,text)=>{const badge=badges.get(start),letter=/_([a-z])[a-z]+$/.exec(text)?.[1];return badge&&letter&&paths?.has(badge+letter)?letter:start;};
 const used=new Map();
 const walk=(node,parent)=>{
  const scope=slotScope(node,parent),slot=scope.collection==='container_items'?scope.slot:undefined;
  if(slot!==undefined&&typeof node.texture==='string'&&node.texture.startsWith('textures/'))for(const binding of bindings(node))if(binding.target_property_name==='#texture'){
   // Start from the texture written in the control: the name that makes the binding return it.
   const wanted=nameFor(expressionTree(binding.source_property_name).tree,node.texture),current=wanted&&state(slot);
   if(wanted?.text!==undefined&&current.text===undefined&&!current.names.length)Object.assign(current,{skip:wanted.skip,text:wanted.text});
   else if(wanted?.start&&!current.start){current.start=wanted.start;if(wanted.start.length===1&&node.texture.endsWith(wanted.start))badges.set(wanted.start,node.texture.slice(0,-1));}
  }
  // Copies of one row at different positions: give each slot a position no earlier slot has.
  const rows=new Map();
  for(const [key,child]of children(node)){
   const inner=slotScope(child,scope),names=condition(child,inner);if(!names)continue;
   const list=rows.get(inner.slot)||[];list.push({key,child,names});rows.set(inner.slot,list);
  }
  for(const [index,list]of rows){
   // Two images in the same place, such as an open and a closed arrow: one of them is always shown.
   const place=({child})=>child.type==='image'&&JSON.stringify([child.offset,child.size]);
   if(slots.has(index)&&slots.get(index).text===undefined&&!list.some(item=>open(index,item.names))){
    const first=list.find(item=>place(item)&&list.some(other=>other!==item&&place(other)===place(item)&&other.child.texture!==item.child.texture));
    if(first)slots.get(index).names.push(...first.names);
   }
   if(slots.has(index)||!interactive(list[0].child))continue;
   const group=family(list[0].names)+JSON.stringify(list[0].names.map(name=>name.replace(/\d+/g,'')));const taken=used.get(group)||new Set();used.set(group,taken);
   const choice=list.find(item=>!taken.has(item.names.join('\n')))||list[0];taken.add(choice.names.join('\n'));state(index).names.push(...choice.names);
  }
  for(const [,child]of children(node)){
   const inner=slotScope(child,scope),names=condition(child,inner);
   if(!names||open(inner.slot,names))walk(child,scope);
  }
 };
 walk(root,{});
 const items=Array.from({length:Math.max(...slots.keys())+1},(_,index)=>slots.has(index)&&nameOf(slots.get(index))?{name:nameOf(slots.get(index))}:null);
 while(items.length&&!items.at(-1))items.pop();
 return items;
}
function pageTitle(obj){
 let title;const walk=node=>{for(const [key,child]of children(node)){if(title)return;if(key.split('@')[0]==='title'&&child.type==='label'&&typeof child.text==='string'&&/^[^#$]/.test(child.text))title=child.text;}for(const [,child]of children(node))if(!title)walk(child);};
 walk(obj);return title||[...texts(obj)][0];
}

// The outermost controls that wait for an item name; each one is a page the script can open.
export function containerPages(root,paths){
 const pages=[];
 const walk=(name,obj,parent)=>{
  const scope=slotScope(obj,parent),names=condition(obj,scope);
  if(names){pages.push({id:name.split('@')[0],obj,scope,names});return;}
  for(const [key,child]of children(obj))walk(key,child,scope);
 };
 if(root)walk('',root,{});
 // Several controls can wait for the same text, for example a page and its scroll bar.
 const unique=new Map();for(const page of pages){const key=page.scope.slot+'\n'+page.names.join('\n');if(!unique.has(key))unique.set(key,page);}
 // Parts that only accompany another page are not pages of their own.
 const list=[...unique.values()],shared=new Set(list.flatMap(page=>companions(page,list)));
 const within=page=>list.some(other=>other!==page&&other.scope.slot===page.scope.slot&&page.names.every(name=>other.names.some(text=>text.includes(name))));
 const own=list.filter(page=>!page.names.every(name=>shared.has(name))&&!within(page));
 return (own.length?own:list).map(page=>{let items;return {id:page.id,title:pageTitle(page.obj),get items(){return items??=samplePage(page,list,root,paths);}};});
}
const texturePaths=files=>cached(files,'texture-names',()=>new Set([...files.keys(),...(officialState.active?officialPaths:[])].flatMap(path=>/(?:^|\/)(textures\/.+)\.(?:png|jpe?g|tga)$/i.exec(path)?.[1]||[])));
export function routePages(files,route){
 if(route?.kind!=='container')return [];
 return cached(files,'container-pages:'+route.id,()=>containerPages(resolveScene(files,route.screen.file,{containerTitle:route.sample},route.screen.node.name).data[route.screen.node.name],texturePaths(files)));
}
export const applyPage=(simulation,page)=>({...simulation,containerItems:structuredClone(page.items),containerSample:page.id});

// Simulation for opening a container branch. Data entered by the user is kept, including an empty list.
export function containerSimulation(files,route,simulation){
 const next={...simulation,containerTitle:route.sample},pages=routePages(files,route);
 if(next.containerSample!==undefined&&!pages.some(page=>page.id===next.containerSample)){delete next.containerSample;delete next.containerItems;}
 return next.containerItems===undefined&&pages.length?applyPage(next,pages[0]):next;
}

// Controls written by the pack inside a container screen; the vanilla backdrop alone does not count as content.
export function packContent(ns,origins,rootName){
 const own=new Set(ns.filter(node=>node.parent&&node.path[0]===rootName&&origins.get(node.id)&&!isVanilla(origins.get(node.id).file)).map(node=>node.id));
 return own.size?own:null;
}
