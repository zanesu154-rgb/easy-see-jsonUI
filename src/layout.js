import {resolveSize,usesUnit} from './engine/size.js';
import {localize} from './engine/language.js';
import {runtimeObject} from './bindings.js';
import {baseName,controlName,toggleStates} from './toggles.js';
import {exclusiveDefaults} from './engine-state.js';
import {formInputs,placeDropdown,placeSlider,showPicked,sliderRange} from './form-inputs.js';
import {controlFinder,lazyRuntime} from './control-sources.js';
import {idleBars} from './scroll.js';
import {layoutText,glyphAdvance} from './text-layout.js';

const anchors = {top_left:[0,0],top_middle:[.5,0],top_right:[1,0],left_middle:[0,.5],center:[.5,.5],right_middle:[1,.5],bottom_left:[0,1],bottom_middle:[.5,1],bottom_right:[1,1]};
const dimension=(value,parent,fallback=0)=>resolveSize(value,{'%':parent},fallback);
export const contentDimension = value => usesUnit(value,'%c','%cm');

export function textExtent(obj,maxWidth=Infinity,measure=glyphAdvance){const {w,h}=layoutText(obj,maxWidth,measure);return {w,h};}

// Measure children before content-sized parents; layout percentages afterward.
export function layoutScene(ns, rootId, {width,height,form,simulation = {},mode = 'edit',measureText,texts,toggleChoices=new Map(),inputChoices,focusedInput,restingOffset} = {}) {
  const root = ns.find(n=>n.id===rootId);
  const relevant = root ? ns.filter(n=>n.path[0]===root.path[0]) : [];
  const runtime = new Map(), children = new Map(), sizes = new Map(), rects = new Map();
  const toggles = toggleStates(relevant,toggleChoices);
  const find=controlFinder(relevant);
  const inputs = formInputs(relevant,inputChoices);
  const assumed=exclusiveDefaults(relevant);
  const evaluate=lazyRuntime(relevant,(n,context)=>{
    const o=runtimeObject(n.obj,form,simulation,context,(name,binding)=>{
      const toggle=binding.source_property_name.includes('#toggle_state')&&toggles.source(n,name);if(toggle)return toggle;
      const target=find(n,name,binding.resolve_sibling_scope===true);return target&&evaluate(target)?._own;
    },{assumed,typed:inputs.typed(n)});
    inputs.finish(n,o,focusedInput);
    // Vanilla hides the hover look of a slider in its definition; the game brings it back under the pointer.
    if(n.parent?.obj.type==='slider'&&o.visible===false&&baseName(n.parent.obj.hover_control)===controlName(n))o.visible=true;
    return o;
  });
  for (const n of relevant) {
    if (n.parent && (!runtime.has(n.parent.id) || runtime.get(n.parent.id)._layoutHidden || runtime.get(n.parent.id)._missingDataPlaceholder)) continue;
    const o = evaluate(n);
    if(texts&&o.localize!==false&&typeof o.text==='string')o.text=localize(texts,o.text);
    o._missingDataPlaceholder=mode==='edit'&&o._collectionMissing;
    o._layoutHidden = o.ignored === true || o.visible === false && !(mode==='edit' && o._collectionMissing);
    const rest=restingOffset?.(o);if(rest)o._restOffset=rest;
    runtime.set(n.id,o);
    if(n.parent) { const list=children.get(n.parent.id)||[];list.push(n);children.set(n.parent.id,list); }
  }
  if(toggles.dropdowns.length)showPicked(relevant,runtime,evaluate,toggles,toggleChoices);
  const issues=[],extentCache=new Map();
  const labelExtent=(n,o,limit)=>{
    const key=n.id+'::'+limit;
    if(!extentCache.has(key))extentCache.set(key,textExtent(o,limit,measureText));
    return extentCache.get(key);
  };
  const constrain=(o,axis,value,parent)=>{
    const minimum=dimension(o.min_size?.[axis],parent,0),maximum=dimension(o.max_size?.[axis],parent,Infinity);
    return Math.max(0,Math.min(Math.max(minimum,value),maximum));
  };
  // Siblings that also depend on their siblings are left out, otherwise they would only copy each other.
  const siblingExtent=(n,axis,previous)=>Math.max(0,...(children.get(n.parent?.id)||[])
    .filter(other=>other!==n&&!runtime.get(other.id)._layoutHidden&&!usesUnit(runtime.get(other.id).size?.[axis],'%sm'))
    .map(other=>previous.get(other.id)?.[axis?'h':'w']||0));
  // A scroll box covers the same share of its track as the view port does of the content.
  const scrollParts=new Map();
  const scrollShare=(n,previous)=>{
    if(!scrollParts.has(n.id)){
      let view=n.parent;while(view&&runtime.get(view.id)?.type!=='scroll_view')view=view.parent;
      const find=name=>{const queue=[...(view&&children.get(view.id)||[])];while(name&&queue.length){const next=queue.shift();if(next.name.split('@')[0]===name)return next.id;queue.push(...(children.get(next.id)||[]));}};
      const own=view?runtime.get(view.id):{};scrollParts.set(n.id,[find(own.scroll_view_port),find(own.scroll_content)]);
    }
    const [port,content]=scrollParts.get(n.id).map(id=>previous.get(id)?.h);
    return port&&content>port?port/content:1;
  };
  function measure(n,pw,ph,previous,fill) {
    const o=runtime.get(n.id);
    if(!o||o._layoutHidden)return {w:0,h:0};
    const defaults=o.type==='label'?['default','default']:['panel','screen','collection_panel','input_panel','scroll_view','image','button','toggle','grid','custom','factory','scroll_track','scrollbar_box','dropdown','slider','slider_box','edit_box'].includes(o.type)||!n.parent?['100%','100%']:[100,30];
    const dims=(Array.isArray(o.size)?o.size:defaults).map(v=>v==='default'&&o.type==='stack_panel'?'100%c':v);
    const content=dims.map(contentDimension),prior=previous.get(n.id)||{w:0,h:0};
    // Sizes that depend on siblings, children or the other axis start from the last pass and settle over a few passes.
    const basis=(axis,spans)=>{
      const parts={'%':axis?ph:pw,'%x':prior.w,'%y':prior.h};
      if(usesUnit(dims[axis],'%sm'))parts['%sm']=siblingExtent(n,axis,previous);
      const length=axis?'h':'w',along=o.type==='stack_panel'&&(o.orientation==='horizontal'?axis===0:axis===1);
      parts['%cm']=spans?Math.max(0,...spans.map(size=>size[length])):0;
      parts['%c']=spans&&along?spans.reduce((sum,size)=>sum+size[length],0):parts['%cm'];
      return parts;
    };
    // A grid without a size of its own is as large as its cells together.
    const cells=o.type==='grid'&&!Array.isArray(o.size)&&Array.isArray(o.grid_dimensions)&&runtime.get((children.get(n.id)||[]).find(child=>runtime.get(child.id).grid_position)?.id);
    if(cells&&Array.isArray(cells.size)&&cells.size.every(value=>typeof value==='number'))dims.splice(0,2,...cells.size.map((value,axis)=>value*o.grid_dimensions[axis]));
    let w=content[0]?prior.w:dims[0]==='fill'?(fill?.axis===0?fill.value:pw):resolveSize(dims[0],basis(0),o.type==='label'?0:100);
    let h=content[1]?prior.h:dims[1]==='fill'?(fill?.axis===1?fill.value:ph):resolveSize(dims[1],{...basis(1),'%x':usesUnit(dims[0],'%y')?prior.w:constrain(o,0,w,pw)},o.type==='label'?0:30);
    const autoW=o.type==='label'&&(dims[0]==='default'||dims[0]===undefined);
    const autoH=o.type==='label'&&(dims[1]==='default'||dims[1]===undefined);
    if(autoW)w=labelExtent(n,o,dimension(o.max_size?.[0],pw,Infinity)).w;
    w=constrain(o,0,w,pw);
    if(o.type==='scrollbar_box')h*=scrollShare(n,previous);
    if(autoH)h=labelExtent(n,o,w).h;
    h=constrain(o,1,h,ph);
    const kids=(children.get(n.id)||[]).filter(c=>!runtime.get(c.id)._layoutHidden);
    let extents;
    if(o.type==='stack_panel'){
      const axis=o.orientation==='horizontal'?0:1,flex=kids.filter(c=>runtime.get(c.id).size?.[axis]==='fill');
      const fixed=new Map(kids.filter(c=>!flex.includes(c)).map(c=>[c.id,measure(c,w,h,previous)]));
      const occupied=[...fixed.values()].reduce((sum,s)=>sum+(axis?s.h:s.w),0),remaining=Math.max(0,(axis?h:w)-occupied)/Math.max(1,flex.length);
      extents=kids.map(c=>fixed.get(c.id)||measure(c,w,h,previous,{axis,value:remaining}));
    }else if(o.type==='grid'&&Array.isArray(o.grid_dimensions))extents=kids.map(c=>measure(c,w/Math.max(1,o.grid_dimensions[0]),h/Math.max(1,o.grid_dimensions[1]),previous));
    else extents=kids.map(c=>measure(c,w,h,previous));
    for(let axis=0;axis<2;axis++){
      if(!content[axis])continue;
      const value=resolveSize(dims[axis],{...basis(axis,extents),'%x':w,'%y':h});
      if(axis)h=constrain(o,axis,value,ph);else w=constrain(o,axis,value,pw);
    }
    if(autoH)h=constrain(o,1,labelExtent(n,o,w).h,ph);
    const size={w,h};sizes.set(n.id,size);return size;
  }
  let changed=[];
  if(root&&runtime.has(root.id))for(let pass=0;pass<24;pass++){
    const previous=new Map(sizes);
    measure(root,width,height,previous);
    changed=[...sizes].filter(([id,size])=>{const prior=previous.get(id);return !prior||Math.abs(prior.w-size.w)>.01||Math.abs(prior.h-size.h)>.01;});
    if(!changed.length)break;
  }
  if(changed.length){
    const affected=new Set(changed.map(([id])=>id));
    for(const n of relevant)if(affected.has(n.id)&&Array.isArray(runtime.get(n.id)?.size)&&runtime.get(n.id).size.some(value=>usesUnit(value,'%c','%cm','%sm','%x','%y')))issues.push({path:n.path,severity:'warning',message:'尺寸依赖在 24 轮内未收敛：'+n.name+'，请检查父子百分比尺寸是否循环依赖。'});
  }
  // Every size is already constrained. Place stack children before their descendants.
  function place(n,p,stack) {
    const o=runtime.get(n.id),size=sizes.get(n.id);if(!o||o._layoutHidden||!size)return;
    const {w,h}=size,a=anchors[o.anchor_from]||anchors.center,b=anchors[o.anchor_to]||anchors.center;
    const shift=axis=>resolveSize((o._restOffset||o.offset)?.[axis],{'%':axis?p.h:p.w,'%x':w,'%y':h});
    const r={x:p.x+p.w*a[0]-w*b[0]+shift(0),y:p.y+p.h*a[1]-h*b[1]+shift(1),w,h,visible:true};
    if(stack)r[stack.horizontal?'x':'y']=(stack.horizontal?p.x:p.y)+stack.used+shift(stack.horizontal?0:1);
    rects.set(n.id,r);
    let used=0;
    for(const child of children.get(n.id)||[]){
      if(runtime.get(child.id)._layoutHidden)continue;
      const grid=o.type==='grid'&&Array.isArray(o.grid_dimensions)?o.grid_dimensions:null,pos=runtime.get(child.id)?.grid_position;
      const parent=grid&&Array.isArray(pos)?{x:r.x+pos[0]*w/grid[0],y:r.y+pos[1]*h/grid[1],w:w/grid[0],h:h/grid[1]}:r;
      place(child,parent,o.type==='stack_panel'?{horizontal:o.orientation==='horizontal',used}:null);
      const cr=rects.get(child.id);if(cr)used+=o.orientation==='horizontal'?cr.w:cr.h;
    }
  }
  if(root)place(root,{x:0,y:0,w:width,h:height});
  for(const n of relevant)if(rects.has(n.id)){
    const o=runtime.get(n.id);
    if(o.type==='slider')placeSlider(relevant,{runtime,rects},n,sliderRange(o).value);
    if(o.type==='dropdown')placeDropdown(relevant,{rects},n);
  }
  const textLayouts=new Map();for(const n of relevant){const o=runtime.get(n.id),r=rects.get(n.id);if(r&&['label','button'].includes(o.type))textLayouts.set(n.id,layoutText(o,r.w,measureText||glyphAdvance));}
  return {runtime,rects,textLayouts,idleBars:idleBars(relevant,{runtime,rects}),total:relevant.length,pruned:relevant.length-rects.size,issues,toggles,inputs};
}
