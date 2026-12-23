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

function samplePage(name,obj,scope,names){
 const slots=new Map([[scope.slot,names.join('')]]);let title;
 const walk=(node,parent)=>{
  const current=slotScope(node,parent);
  if(!title&&node.type==='label'&&typeof node.text==='string'&&/^[^#$]/.test(node.text))title=node.text;
  // Slots that carry a texture path start from the texture written in the control.
  if(current.collection==='container_items'&&current.slot!==undefined&&!slots.has(current.slot)&&typeof node.texture==='string'&&node.texture.startsWith('textures/')
   &&bindings(node).some(binding=>binding.target_property_name==='#texture'&&derivedName(expressionTree(binding.source_property_name).tree)))slots.set(current.slot,node.texture);
  for(const [key,child]of children(node))if(key.split('@')[0]==='title'&&child.type==='label'&&typeof child.text==='string'&&/^[^#$]/.test(child.text))title=child.text;
  for(const [,child]of children(node))walk(child,current);
 };
 walk(obj,scope);
 return {id:name,title,items:Array.from({length:Math.max(...slots.keys())+1},(_,index)=>slots.has(index)?{name:slots.get(index)}:null)};
}

// The outermost controls that wait for an item name; each one is a page the script can open.
export function containerPages(root){
 const pages=[];
 const walk=(name,obj,parent)=>{
  const scope=slotScope(obj,parent),names=condition(obj,scope);
  if(names){pages.push(samplePage(name.split('@')[0],obj,scope,names));return;}
  for(const [key,child]of children(obj))walk(key,child,scope);
 };
 if(root)walk('',root,{});
 return pages;
}
export function routePages(files,route){
 if(route?.kind!=='container')return [];
 return cached(files,'container-pages:'+route.id,()=>containerPages(resolveScene(files,route.screen.file,{containerTitle:route.sample},route.screen.node.name).data[route.screen.node.name]));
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
