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

const share=(child,whole)=>typeof child==='string'&&/^[\d.]+%/.test(child)?parseFloat(child)/100:Number(child)/Number(whole);
// A control that paints most of its own area is a page. Two of them cannot be parts of one picture.
function paintsPage(obj){
 const [width,height]=Array.isArray(obj.size)?obj.size:[];
 return children(obj).some(([,child])=>child.type==='image'&&Array.isArray(child.size)&&share(child.size[0],width)*share(child.size[1],height)>=.5);
}

// A dialog that covers everything behind it opens only on request.
const blocksPage=obj=>children(obj).some(([,child])=>child.type==='input_panel'&&Array.isArray(child.size)&&child.size.every(value=>value==='100%'));

// Parts shared by several pages, such as a chapter list, wait for their own text in the same slot.
// Pick the one that shows most of the page's own texts; overlays the page excludes stay closed.
function companions(page,pages){
 const groups=new Map(),blocked=excluded(page.obj),own=texts(page.obj),names=[];
 if(!blocked.length)return names;
 for(const other of pages)if(other.scope.slot===page.scope.slot&&family(other.names)!==family(page.names)){const key=family(other.names);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(other);}
 const size=pages.filter(other=>family(other.names)===family(page.names)).length,whole=paintsPage(page.obj);
 for(const group of groups.values()){
  // Closed together with the page by the same overlay, or inside a frame that only other pages switch off.
  const members=group.filter(other=>!paintsPage(other.obj)&&(excluded(other.obj).some(text=>blocked.includes(text))||
   other.outer.length&&!other.outer.some(text=>page.names.some(name=>name.includes(text)))&&!excluded(other.obj).length));
  const score=other=>[...texts(other.obj)].filter(text=>[...own].some(mine=>text===mine||text.startsWith(mine+'.')||mine.startsWith(text+'.'))).length;
  const best=members.sort((a,b)=>score(b)-score(a))[0];
  // A page of its own kind needs a stronger sign: the part repeats a text of the page.
  if(best&&(group.length<size||whole&&score(best)))names.push(...best.names);
 }
 return names;
}
// A dialog whose name mentions a page, such as "detail:<page>-8", opens on top of that page.
function pageBelow(page,pages){
 return pages.find(other=>{
  const id=/:([^:|]{3,})\|?$/.exec(other.names[0])?.[1];
  return id&&other!==page&&other.scope.slot===page.scope.slot&&family(other.names)!==family(page.names)&&paintsPage(other.obj)&&page.names.some(name=>name.includes(id));
 });
}

const kind=name=>name.slice(0,name.indexOf(':')+1);
const pattern=name=>name.replace(/\d+/g,'#');
const point=value=>Array.isArray(value)?value.map(part=>typeof part==='number'?part:0):[0,0];
// Every name the parts of a page wait for, with the control it belongs to, and the labels that show the rest of a name.
function survey(objects){
 const waits=[],labels=[];
 const walk=(node,parent,path)=>{
  const list=children(node).map(([,child])=>{const scope=slotScope(child,parent);return {child,scope,names:condition(child,scope)};});
  for(const {child,scope,names}of list){
   if(names)waits.push({slot:scope.slot,names,parent:node,child});
   const next=[...path,{child,siblings:list,names:names||[],slot:scope.slot}];
   if(child.type==='label'&&scope.collection==='container_items'&&scope.slot!==undefined)for(const binding of bindings(child))if(binding.target_property_name==='#text'){
    // A long fixed field of marks followed by a text.
    const shown=nameFor(expressionTree(binding.source_property_name).tree,'text');
    if(shown?.text==='text'&&shown.skip>=16)labels.push({slot:scope.slot,skip:shown.skip,path:next.slice(next.findIndex(step=>step.slot===scope.slot))});
   }
   walk(child,scope,next);
  }
 };
 for(const {obj,scope}of objects)walk(obj,scope,[]);
 return {waits,labels};
}
// Fill lists whose rows show a text from the item name with the titles of the entries this page can open.
function textRows({waits,labels},slot,opened){
 const rows=new Map();if(!labels.length)return rows;
 const groups=new Map();for(const wait of waits)if(wait.slot===slot&&wait.names.length===1&&kind(wait.names[0])&&pageTitle(wait.child)){const key=kind(wait.names[0]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(wait.child);}
 const content=list=>list.reduce((sum,obj)=>sum+texts(obj).size,0);
 let entries=[...groups.values()].sort((a,b)=>content(b)-content(a))[0]||[];if(entries.length<2)return rows;
 entries=entries.map(obj=>{const title=pageTitle(obj);return {title,group:children(obj).filter(([,child])=>child.type==='label'&&typeof child.text==='string'&&/^[^#$]/.test(child.text)&&child.text!==title)[0]?.[1].text};});
 const id=/:([^:|]+)\|?$/.exec(opened)?.[1],mine=entries.filter(entry=>id&&entry.title.split('.').includes(id));if(mine.length)entries=mine;
 const bySlot=new Map();for(const label of labels){if(!bySlot.has(label.slot))bySlot.set(label.slot,[]);bySlot.get(label.slot).push(label);}
 // Two forms of a row are a heading and an entry below it.
 const forms=list=>{const found=new Map();for(const label of list){const names=label.path.flatMap(step=>step.names),key=pattern(names.at(-1)||'');if(!found.has(key))found.set(key,{...label,names});}return [...found.values()];};
 const lines=[],headed=forms([...bySlot.values()][0]).length===2;let last;
 for(const {title,group}of entries){if(headed&&group&&group!==last)lines.push({form:0,text:last=group});lines.push({form:headed?1:0,text:title});}
 for(const [index,list]of [...bySlot].sort(([a],[b])=>a-b)){
  const line=lines.shift();if(!line)break;
  const {path,names,skip}=forms(list)[line.form]||{};if(!path)continue;
  // Alternative icons share one place; use the ones right before the text.
  let left=0,icons=null,edge=-1;const flags=[...names];
  for(const step of path)left+=point(step.child.offset)[0];
  let origin=0;for(const step of path){
   const places=new Map();
   for(const item of step.siblings)if(item.names?.length===1&&item.scope.slot===index&&item.child.type==='image'){const key=JSON.stringify([item.child.offset,item.child.size]);if(!places.has(key))places.set(key,[]);places.get(key).push(item);}
   for(const place of places.values()){const right=origin+point(place[0].child.offset)[0]+point(place[0].child.size)[0];if(place.length>1&&right<=left&&right>edge){edge=right;icons=place;}}
   origin+=point(step.child.offset)[0];
  }
  if(icons)flags.push(...icons[0].names);
  rows.set(index,{names:flags,skip,text:line.text});
 }
 return rows;
}

function samplePage(page,pages,root,paths){
 const slots=new Map(),state=index=>{if(!slots.has(index))slots.set(index,{names:[],start:'',skip:0,text:undefined});return slots.get(index);};
 const below=pageBelow(page,pages),front=below||page,main=page.scope.slot;
 const opened=[...front.names,...companions(front,pages),...(below?page.names:[])];
 const objects=pages.filter(other=>other.scope.slot===main&&other.names.every(name=>opened.includes(name))),{waits,labels}=survey(objects);
 // "|journal:" is completed by a part of the page that waits for "|journal:one|".
 const complete=name=>{
  if(!name.endsWith(':'))return name;
  const beside=new Set(waits.filter(wait=>wait.names.includes(name)).map(wait=>wait.parent));
  const longer=[...new Set(waits.filter(wait=>!beside.has(wait.parent)).flatMap(wait=>wait.names).filter(text=>text.length>name.length&&text.startsWith(name)))];
  if(!longer.length)return name;
  const taken=used.get(name)||new Set();used.set(name,taken);const choice=longer.find(text=>!taken.has(text))||longer[0];taken.add(choice);return choice;
 };
 // One slot that carries numbered marks for many controls, such as "|n0||n1|".
 const numbered=new Map();for(const {slot,names,parent}of waits)for(const name of names)if(/\d/.test(name)&&!name.includes(':')){const key=slot+pattern(name);if(!numbered.has(key))numbered.set(key,new Map());numbered.get(key).set(name,parent);}
 const marks=(slot,name)=>{const found=numbered.get(slot+pattern(name));return found?.size>1&&new Set(found.values()).size===found.size;};
 const nameOf=({names,start,skip,text})=>text===undefined?names.join('')||start:(names.length?names.join(''):statusCode(start,text)).slice(0,skip).padEnd(skip,names.length?'_':'|')+text;
 const open=(slot,names)=>slots.has(slot)&&names.every(name=>nameOf(slots.get(slot)).includes(name));
 // A status badge is often picked by one letter. Follow the state named by the frame when the pack has that badge.
 const badges=new Map();
 const statusCode=(start,text)=>{const badge=badges.get(start),letter=/_([a-z])[a-z]+$/.exec(text)?.[1];return badge&&letter&&paths?.has(badge+letter)?letter:start;};
 const used=new Map();
 state(main).names.push(...opened.map(complete));
 for(const [index,row]of textRows({waits,labels},main,slots.get(main).names.find(name=>name.includes(':'))||''))if(!slots.has(index))Object.assign(state(index),row);
 // Start from the texture written in the control: the name that makes the binding return it.
 const fromTexture=(node,slot,names=[])=>{
  if(slot===undefined||typeof node.texture!=='string'||!node.texture.startsWith('textures/'))return;
  for(const binding of bindings(node))if(binding.target_property_name==='#texture'){
   const wanted=nameFor(expressionTree(binding.source_property_name).tree,node.texture);if(!wanted||names.some(name=>!(wanted.text??wanted.start).includes(name)))continue;
   const current=state(slot);
   if(wanted.text!==undefined&&current.text===undefined&&!current.names.length)Object.assign(current,{skip:wanted.skip,text:wanted.text});
   else if(wanted.start&&!current.start){current.start=wanted.start;if(wanted.start.length===1&&node.texture.endsWith(wanted.start))badges.set(wanted.start,node.texture.slice(0,-1));}
  }
 };
 const pick=(list,names=item=>item.names.join('\n'))=>{
  const bare=list.find(item=>item.names.length===1&&item.names[0]===kind(item.names[0]));if(bare)return bare;
  const distinct=new Set(list.map(names)),entries=distinct.size!==2||new Set(list.map(item=>pattern(names(item)))).size===1;
  // Copies of one row at different positions: give each slot a position no earlier slot has. Two different words are a mode.
  if(!entries)return list[0];
  const group=family(list[0].names)+JSON.stringify(list[0].names.map(name=>name.replace(/\d+/g,''))),taken=used.get(group)||new Set();used.set(group,taken);
  const choice=list.find(item=>!taken.has(names(item)))||list[0];taken.add(names(choice));return choice;
 };
 const walk=(node,parent,inside)=>{
  const scope=slotScope(node,parent);
  if(scope.collection==='container_items')fromTexture(node,scope.slot);
  const rows=new Map(),kids=children(node).map(([,child])=>{const inner=slotScope(child,scope);return {child,slot:inner.collection==='container_items'?inner.slot:undefined,names:condition(child,inner)};});
  for(const {child,slot,names}of kids)fromTexture(child,slot,names||[]);
  for(const item of kids)if(item.names&&(item.slot===main||!blocksPage(item.child))){const list=rows.get(item.slot)||[];list.push(item);rows.set(item.slot,list);}
  for(const [index,list]of rows){
   // Two images in the same place, such as an open and a closed arrow: one of them is always shown.
   const place=({child})=>child.type==='image'&&JSON.stringify([child.offset,child.size]);
   if(slots.has(index)&&slots.get(index).text===undefined&&!list.some(item=>open(index,item.names))){
    const first=list.find(item=>!item.names.some(name=>name.includes(':')||marks(index,name))&&place(item)&&list.some(other=>other!==item&&place(other)===place(item)&&other.child.texture!==item.child.texture));
    if(first)slots.get(index).names.push(...first.names);
   }
   const known=slots.has(index);if(known&&(index===main&&!inside||slots.get(index).text!==undefined))continue;
   const usable=list.filter(item=>interactive(item.child)),families=new Map();
   for(const item of usable)if(item.names.length===1&&kind(item.names[0])){const key=kind(item.names[0]);if(!families.has(key))families.set(key,[]);families.get(key).push(item);}
   const chosen=[];
   // "|ink:dark|" and "|ink:light|" are alternatives; an open "|bty:" only asks for the start of a name.
   for(const [key,group]of families)if((group.length>1||group[0].names[0]===key)&&!group.some(item=>open(index,item.names)))chosen.push(pick(group));
   if(!known&&!chosen.length&&interactive(list[0].child))chosen.push(pick(list));
   if(list.some(item=>item.names.some(name=>marks(index,name)))&&!usable.some(item=>open(index,item.names))){
    // The button of this control, and the picture in the middle of it.
    const centre=item=>{const [x,y]=point(item.child.offset),[w,h]=point(item.child.size),[width,height]=point(node.size);return item.child.type==='image'&&w&&Math.abs(x*2+w-width)<2&&Math.abs(y*2+h-height)<2;};
    for(const item of [usable[0],list.find(centre)])if(item&&!chosen.includes(item))chosen.push(item);
   }
   if(chosen.length)state(index).names.push(...chosen.flatMap(item=>item.names).map(name=>chosen.length>1||known?name:complete(name)));
  }
  for(const {child,slot,names}of kids)if(!names||open(slot,names))walk(child,scope,inside||objects.some(other=>other.obj===child));
 };
 walk(root,{},false);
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
 const walk=(name,obj,parent,outer)=>{
  const scope=slotScope(obj,parent),names=condition(obj,scope);
  if(names){pages.push({id:name.split('@')[0],obj,scope,names,outer});return;}
  const off=[...outer,...excluded(obj)];for(const [key,child]of children(obj))walk(key,child,scope,off);
 };
 if(root)walk('',root,{},[]);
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
