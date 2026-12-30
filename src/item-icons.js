import {cached} from './cache.js';
import {parse} from './core.js';
import {hasManifest,packRank} from './engine/packs.js';
import {isVanilla} from './resources.js';
import {vanillaItems} from './vanilla-items.js';

const decoder=new TextDecoder();
const read=bytes=>{try{return parse(decoder.decode(bytes)).data;}catch{return null;}};
// Texture entries may be a path, a list, or an object holding either of them.
function firstPath(value){for(let depth=0;value&&typeof value==='object'&&depth<6;depth++)value=Array.isArray(value)?value[0]:value.path??value.variations??value.textures;return typeof value==='string'&&value?value:null;}
const blockFace=value=>value&&typeof value==='object'&&!Array.isArray(value)?value.south??value.side??value['*']??value.up??Object.values(value)[0]:value;
const iconName=icon=>typeof icon==='string'?icon:icon?.textures?.default??icon?.texture??null;

// What the imported packs say about pictures of items and blocks. The highest pack wins.
function catalog(files){return cached(files,'item-icons',()=>{
 const found={names:new Map(),terrain:new Map(),items:new Map(),blocks:new Map()};
 const put=(map,key,value)=>{if(value&&!map.has(key))map.set(key,value);};
 const paths=[...files.keys()].filter(path=>!isVanilla(path)&&/(^|\/)(textures\/(item|terrain)_texture|blocks|(items|blocks)\/.+)\.json$/i.test(path)&&!/(^|\/)(ui|textures\/(?!(item|terrain)_texture\.json$).*)\//i.test(path));
 if(paths.some(path=>hasManifest(files,path)))paths.sort((a,b)=>packRank(files,b)-packRank(files,a));
 for(const path of paths){
  const data=read(files.get(path));if(!data||typeof data!=='object')continue;
  const atlas=/textures\/(item|terrain)_texture\.json$/i.exec(path);
  if(atlas){for(const [name,entry]of Object.entries(data.texture_data||{}))put(atlas[1].toLowerCase()==='item'?found.names:found.terrain,name,firstPath(entry));continue;}
  const item=data['minecraft:item'],block=data['minecraft:block'];
  if(item?.description?.identifier)put(found.items,item.description.identifier,iconName(item.components?.['minecraft:icon']));
  else if(block?.description?.identifier){
   const faces=blockFace(block.components?.['minecraft:material_instances']);put(found.blocks,block.description.identifier,typeof faces==='string'?faces:faces?.texture);
  }else if(/(^|\/)blocks\.json$/i.test(path))for(const [name,entry]of Object.entries(data)){
   const face=firstPath(blockFace(entry?.carried_textures??entry?.textures));put(found.blocks,name.includes(':')?name:'minecraft:'+name,face);
  }
 }
 return found;
});}

// The picture of an item type: the pack's own item first, then a block, then the game's items. Null when nobody names one.
export function itemTexture(files,typeId){
 if(typeof typeId!=='string'||!typeId)return null;
 const id=typeId.includes(':')?typeId:'minecraft:'+typeId,{names,terrain,items,blocks}=catalog(files);
 const icon=items.get(id);if(icon&&names.has(icon))return names.get(icon);
 const face=blocks.get(id);if(face&&terrain.has(face))return terrain.get(face);
 const vanilla=name=>Object.hasOwn(vanillaItems,name)?'textures/'+vanillaItems[name]:null;
 return id.startsWith('minecraft:')?vanilla(id.slice(10)):icon?vanilla(icon):null;
}

// The game draws a slot's item through this renderer. A texture typed into the simulation data is drawn on the slot itself instead.
export function rendererTexture(files,obj){
 return obj?.type==='custom'&&obj.renderer==='inventory_item_renderer'&&obj._containerItem?.typeId&&!obj._containerItem.texture?itemTexture(files,obj._containerItem.typeId):null;
}
export const itemStyle=url=>({backgroundImage:`url("${url}")`,backgroundSize:'contain',backgroundPosition:'center',backgroundRepeat:'no-repeat',imageRendering:'pixelated'});
