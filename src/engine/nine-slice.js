const positive=value=>Number.isFinite(value)&&value>0;

/** Read nineslice_size (number or [left, top, right, bottom]) in base_size units. */
export function nineSlice(metadata,pixels,control={}){
 const size=control.nineslice_size??metadata?.nineslice_size,base=control.base_size??metadata?.base_size??pixels;
 const insets=typeof size==='number'?[size,size,size,size]:size;
 if(!Array.isArray(insets)||insets.length!==4||!insets.every(value=>Number.isFinite(value)&&value>=0)||!insets.some(value=>value>0))return null;
 if(!Array.isArray(pixels)||!Array.isArray(base)||base.length!==2||![...pixels,...base].every(positive))return null;
 const tiled=control.tiled??metadata?.tiled;
 const scale=[pixels[0]/base[0],pixels[1]/base[1]],[left,top,right,bottom]=insets;
 // A texture without room for borders and a centre, such as the 2x2 ui/Black, is one plain fill.
 const cuts=[left*scale[0],top*scale[1],right*scale[0],bottom*scale[1]];
 for(const axis of [0,1]){
  if(cuts[axis]+cuts[axis+2]<pixels[axis])continue;
  if(pixels[axis]<3)return null;
  // Borders that meet in the middle still leave the centre one pixel to stretch.
  const fit=(pixels[axis]-1)/(cuts[axis]+cuts[axis+2]);cuts[axis]=Math.floor(cuts[axis]*fit);cuts[axis+2]=pixels[axis]-1-cuts[axis];
 }
 return {insets,cuts,base,scale,tiled:tiled===true||tiled==='center'};
}

function axis(pixels,cutStart,cutEnd,start,end,target){
 const fit=start+end>target?target/(start+end):1,head=start*fit,tail=end*fit;
 return [
  {source:0,sourceLength:cutStart,at:0,length:head},
  {source:cutStart,sourceLength:pixels-cutStart-cutEnd,at:head,length:target-head-tail},
  {source:pixels-cutEnd,sourceLength:cutEnd,at:target-tail,length:tail}
 ];
}
/** Source and destination rectangles for canvas drawing. */
export function sliceRects({insets:[left,top,right,bottom],cuts},pixels,width,height){
 const xs=axis(pixels[0],cuts[0],cuts[2],left,right,width),ys=axis(pixels[1],cuts[1],cuts[3],top,bottom,height);
 return ys.flatMap(y=>xs.filter(x=>x.length>0&&y.length>0&&x.sourceLength>0&&y.sourceLength>0).map(x=>({sx:x.source,sy:y.source,sw:x.sourceLength,sh:y.sourceLength,x:x.at,y:y.at,w:x.length,h:y.length})));
}
