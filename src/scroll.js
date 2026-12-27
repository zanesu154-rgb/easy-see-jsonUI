// Scrolling is a view state of the preview: offsets are kept per scroll_view and never written to the project.
const nameOf=node=>node.name.split('@')[0];
const inside=(rect,x,y)=>x>=rect.x&&x<rect.x+rect.w&&y>=rect.y&&y<rect.y+rect.h;

/** Find each scroll_view with the parts its own properties name: view port, content and box. */
export function scrollViews(ns,scene){
 const children=new Map(),views=[];
 for(const n of ns)if(scene.rects.has(n.id)){
  if(n.parent){if(!children.has(n.parent.id))children.set(n.parent.id,[]);children.get(n.parent.id).push(n);}
  if(scene.runtime.get(n.id).type==='scroll_view')views.push(n);
 }
 return views.map(node=>{
  const o=scene.runtime.get(node.id);
  // Parts of a nested scroll view belong to that view.
  const find=name=>{const queue=[...(children.get(node.id)||[])];while(name&&queue.length){const next=queue.shift();if(nameOf(next)===name)return next;if(scene.runtime.get(next.id).type!=='scroll_view')queue.push(...(children.get(next.id)||[]));}};
  const port=find(o.scroll_view_port),content=find(o.scroll_content),box=find(o.scrollbar_box),track=box?.parent;
  const size=id=>scene.rects.get(id)?.h||0;
  return {id:node.id,port:port?.id,content:content?.id,box:box?.id,track:track?.id,
   range:port&&content?Math.max(0,size(content.id)-size(port.id)):0,
   travel:box?Math.max(0,size(track.id)-size(box.id)):0};
 });
}
/** The game hides the bar of a list whose content fits, unless the list asks for it with "scrollbar_always_visible". */
export function idleBars(ns,scene){
 const idle=new Set();
 for(const view of scrollViews(ns,scene)){
  const o=scene.runtime.get(view.id);if(!view.port||!view.content||view.range>0||o.scrollbar_always_visible===true)continue;
  for(const id of [view.track,view.box])if(id&&id!==view.id)idle.add(id);
 }
 return idle;
}
export const clampScroll=(view,offset)=>Math.max(0,Math.min(view.range,Number(offset)||0));

/** Move scrolled content up and scroll boxes down. Returns the same map when nothing is scrolled. */
export function scrolledRects(ns,rects,views,offsets){
 const moves=new Map();
 for(const view of views){
  const offset=clampScroll(view,offsets.get(view.id));if(!offset)continue;
  moves.set(view.content,-offset);if(view.box)moves.set(view.box,view.travel*offset/view.range);
 }
 if(!moves.size)return rects;
 const output=new Map(),shifts=new Map();
 for(const n of ns){
  const rect=rects.get(n.id);if(!rect)continue;
  const shift=(n.parent&&shifts.get(n.parent.id)||0)+(moves.get(n.id)||0);shifts.set(n.id,shift);
  output.set(n.id,shift?{...rect,y:rect.y+shift}:rect);
 }
 return output;
}

/** The topmost visible scroll view under a point takes the input, even when its content fits: that is how dialogs block the page below. */
export function scrollViewAt(views,presentation,x,y){
 let found=null,layer=-Infinity;
 for(const view of views){
  const item=presentation.get(view.id);
  if(!item?.visible||!inside(item.rect,x,y)||item.clip&&!inside(item.clip,x,y)||item.layer<layer)continue;
  found=view;layer=item.layer;
 }
 return found;
}
