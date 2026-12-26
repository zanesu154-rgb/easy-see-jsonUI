// Sliders, text boxes and dropdowns. What the viewer enters is a view state kept per screen, never written to the project.
import {baseName,controlName,rowOf} from './toggles.js';

const under=(node,ancestor)=>node.path.length>ancestor.path.length&&ancestor.path.every((part,i)=>part===node.path[i]);
const inside=(ns,ancestor,name)=>name?ns.filter(n=>under(n,ancestor)&&controlName(n)===baseName(name)):[];
const nearest=(node,type)=>{let n=node.parent;while(n&&n.obj?.type!==type)n=n.parent;return n;};
// Boxes that keep the standard name are not copies of each other, so those are told apart by their place.
const keyOf=(kind,node,name,standard)=>kind+':'+(typeof name==='string'&&name&&!name.startsWith('$')&&name!==standard?name+rowOf(node):node.id);

/** Text boxes and sliders of a screen with the key their value is stored under. */
export function formInputs(ns,choices=new Map()){
 const texts=new Map(),keys=new Map();
 for(const n of ns){
  const o=n.obj;
  if(o?.type==='slider')keys.set(n.id,keyOf('slider',n,o.slider_name));
  if(o?.type!=='edit_box')continue;
  const key=keyOf('text',n,o.text_box_name,'#text_box_name');keys.set(n.id,key);
  for(const label of inside(ns,n,o.text_control))if(nearest(label,'edit_box')===n)texts.set(label.id,{key,property:label.obj.property_bag?.['#property_field']||'#item_name'});
 }
 return {keys,
  /** Entered values of one control by property name, for `runtimeObject`. */
  typed(node){
   const text=texts.get(node.id);if(text)return choices.has(text.key)?{[text.property]:choices.get(text.key)}:undefined;
   const key=keys.get(node.id);return node.obj.type==='slider'&&choices.has(key)?{'#slider_value':choices.get(key)}:undefined;
  },
  textOf(key,runtime){for(const [id,text]of texts)if(text.key===key)return String(runtime.get(id)?._own[text.property]??'');return '';},
  /** A box nobody filled is empty, which is what its placeholder waits for. The box being typed in shows the game's cursor. */
  finish(node,o,focused){
   const text=texts.get(node.id);if(!text)return;
   o._own[text.property]??='';
   if(focused===text.key&&typeof o.text==='string'&&o.text)o.text+='_';
  }
 };
}

/** Value range of a slider: with steps it counts them from 0, without steps it runs from 0 to 1. */
export function sliderRange(o){
 const steps=Math.floor(Number(o._own?.['#slider_steps']??o.slider_steps)),max=steps>1?steps-1:1;
 const value=Math.max(0,Math.min(max,Number(o._own?.['#slider_value'])||0));
 return {max,step:steps>1?1:0,value,share:value/max};
}
export function sliderValue(o,share){
 const {max,step}=sliderRange(o),value=Math.max(0,Math.min(1,share))*max;return step?Math.round(value):value;
}
const shift=(ns,rects,node,dx,dy)=>{for(const n of ns)if(n===node||under(n,node)){const r=rects.get(n.id);if(r)rects.set(n.id,{...r,x:r.x+dx,y:r.y+dy});}};

/** The knob's centre travels along the whole bar; the filled part ends there. */
export function placeSlider(ns,{runtime,rects},node,value){
 const o=runtime.get(node.id),bar=rects.get(node.id);if(!bar)return;
 const {max}=sliderRange(o),share=value/max,vertical=o.slider_direction==='vertical';
 for(const box of inside(ns,node,o.slider_box_control)){
  const r=rects.get(box.id);if(!r)continue;
  shift(ns,rects,box,vertical?0:bar.x+bar.w*share-r.w/2-r.x,vertical?bar.y+bar.h*share-r.h/2-r.y:0);
 }
 for(const name of [o.progress_control,o.progress_hover_control])for(const part of inside(ns,node,name)){
  const progress=runtime.get(part.id);if(progress)progress.clip_ratio=1-share;
 }
}

/** The list opens under its button, or above it when the area it has to stay in leaves more room there. */
export function placeDropdown(ns,{rects},node){
 const button=rects.get(node.id),content=ns.find(n=>n.parent===node.parent&&controlName(n)===baseName(node.obj.dropdown_content_control)),list=content&&rects.get(content.id);
 if(!button||!list)return;
 let area=null;for(let n=node.parent;n&&!area;n=n.parent)if(controlName(n)===baseName(node.obj.dropdown_area))area=rects.get(n.id);
 const below=button.y+button.h,room=area?area.y+area.h-below:Infinity,above=area?button.y-area.y:0;
 shift(ns,rects,content,0,(list.h>room&&above>room?button.y-list.h:below)-list.y);
}

/** After picking from a list, its button shows the picked entry. The game writes that text itself. The closed list is not laid out, hence `evaluate`. */
export function showPicked(ns,runtime,evaluate,toggles,choices){
 for(const {id,content}of toggles.dropdowns){
  const picked=content&&ns.find(n=>toggles.checked.get(n.id)&&choices.has(toggles.clicks.get(n.id)?.[0])&&n.obj.radio_toggle_group===true&&under(n,content));if(!picked)continue;
  const text=ns.filter(n=>under(n,picked)).filter(n=>n.obj.type==='label').map(evaluate).find(o=>o?.text)?.text;if(!text)continue;
  const button=ns.find(n=>n.id===id);
  for(const n of ns)if(under(n,button)&&typeof n.obj.text==='string'&&n.obj.text.startsWith('#')&&runtime.get(n.id)?.type==='label')runtime.get(n.id).text=text;
 }
}
