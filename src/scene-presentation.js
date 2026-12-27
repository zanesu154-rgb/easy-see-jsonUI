import {buttonControlVisible} from './button-states.js';
import {toggleControlVisible} from './toggles.js';

export function intersectRect(a,b){
  if(!a)return b;if(!b)return a;
  const x=Math.max(a.x,b.x),y=Math.max(a.y,b.y);
  return {x,y,w:Math.max(0,Math.min(a.x+a.w,b.x+b.w)-x),h:Math.max(0,Math.min(a.y+a.h,b.y+b.h)-y)};
}

// Keep the logical hierarchy while painting all controls in one CSS stacking context.
export function presentScene(ns,scene,states=new Map()){
  const output=new Map();
  for(const n of ns){
    const rect=scene.rects.get(n.id),obj=scene.runtime.get(n.id);if(!rect||!obj)continue;
    const parent=n.parent&&output.get(n.parent.id),parentObj=n.parent&&scene.runtime.get(n.parent.id);
    let visible=(parent?.visible??true)&&!obj._animationHidden&&!scene.idleBars?.has(n.id);
    if(['button','edit_box','slider','slider_box'].includes(parentObj?.type))visible=visible&&buttonControlVisible(parentObj,n.name,states.get(n.parent.id)||'default');
    if(['toggle','dropdown'].includes(parentObj?.type))visible=visible&&toggleControlVisible(parentObj,n.name,states.get(n.parent.id)||'default',scene.toggles?.checked.get(n.parent.id));
    const ownLayer=Number(obj.layer),ownAlpha=typeof obj.alpha==='number'&&Number.isFinite(obj.alpha)?Math.max(0,Math.min(1,obj.alpha)):1;
    const clip=intersectRect(parent?.childClip,parentObj?.clips_children===true?scene.rects.get(n.parent.id):null);
    output.set(n.id,{
      rect,visible,clip:intersectRect(clip,spriteClip(rect,obj)),childClip:clip,
      layer:(parent?.layer||0)+(Number.isFinite(ownLayer)?ownLayer:0),
      opacity:(parent?.opacity??1)*ownAlpha,
      color:Array.isArray(obj.color)?obj.color:parent?.color
    });
  }
  return output;
}

// "clip_ratio" is the share of an image that is cut away; what remains sits at "clip_direction".
export function spriteClip(rect,obj){
  const cut=Number(obj.clip_ratio);if(obj.type!=='image'||typeof obj.clip_ratio==='string'||!Number.isFinite(cut)||cut<=0)return null;
  const keep=1-Math.min(1,cut),direction=obj.clip_direction,across=direction!=='up'&&direction!=='down',along=direction==='center';
  const w=across?rect.w*keep:rect.w,h=!across||along?rect.h*keep:rect.h;
  return {x:along?rect.x+(rect.w-w)/2:direction==='right'?rect.x+rect.w-w:rect.x,y:along?rect.y+(rect.h-h)/2:direction==='down'?rect.y+rect.h-h:rect.y,w,h};
}

export function clipInsets(rect,clip){
  if(!clip)return 'none';
  if(clip.w<=0||clip.h<=0)return 'inset(100%)';
  return `inset(${clip.y-rect.y}px ${rect.x+rect.w-clip.x-clip.w}px ${rect.y+rect.h-clip.y-clip.h}px ${clip.x-rect.x}px)`;
}

export function pointInRect(rect,x,y){
  return rect.width>0&&rect.height>0&&x>=rect.left&&x<rect.right&&y>=rect.top&&y<rect.bottom;
}

const DRAWN={image:obj=>!!obj.texture,label:obj=>!!obj.text,button:()=>true,toggle:()=>true,custom:()=>true,edit_box:()=>true,slider:()=>true,dropdown:()=>true};

/**
 * Order in which clicks go through the controls under the pointer, topmost first. Panels that draw nothing, and invisible
 * layers as large as the screen, often lie on top of what a person means, so they come after everything that is drawn.
 */
export function pickOrder(ids,{runtime,rects,width,height}) {
  const drawn=id=>{
    const obj=runtime.get(id)||{},rect=rects.get(id);
    if(obj.alpha===0||!DRAWN[obj.type]?.(obj))return false;
    return obj.type==='image'||obj.type==='label'||!rect||rect.w<width||rect.h<height;
  };
  return [...ids.filter(drawn),...ids.filter(id=>!drawn(id))];
}
