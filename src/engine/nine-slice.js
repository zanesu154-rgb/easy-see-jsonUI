const positive=value=>Number.isFinite(value)&&value>0;

/** Read nineslice_size (number or [left, top, right, bottom]) in base_size units. */
export function nineSlice(metadata,pixels,control={}){
 const size=control.nineslice_size??metadata?.nineslice_size,base=control.base_size??metadata?.base_size??pixels;
 const insets=typeof size==='number'?[size,size,size,size]:size;
 if(!Array.isArray(insets)||insets.length!==4||!insets.every(value=>Number.isFinite(value)&&value>=0)||!insets.some(value=>value>0))return null;
 if(!Array.isArray(pixels)||!Array.isArray(base)||base.length!==2||![...pixels,...base].every(positive))return null;
 const tiled=control.tiled??metadata?.tiled;
 return {insets,base,scale:[pixels[0]/base[0],pixels[1]/base[1]],tiled:tiled===true||tiled==='center'};
}

function axis(pixels,scale,start,end,target){
 const fit=start+end>target?target/(start+end):1,head=start*fit,tail=end*fit;
 return [
  {source:0,sourceLength:start*scale,at:0,length:head},
  {source:start*scale,sourceLength:pixels-(start+end)*scale,at:head,length:target-head-tail},
  {source:pixels-end*scale,sourceLength:end*scale,at:target-tail,length:tail}
 ];
}
/** Source and destination rectangles for canvas drawing. */
export function sliceRects({insets:[left,top,right,bottom],scale},pixels,width,height){
 const xs=axis(pixels[0],scale[0],left,right,width),ys=axis(pixels[1],scale[1],top,bottom,height);
 return ys.flatMap(y=>xs.filter(x=>x.length>0&&y.length>0&&x.sourceLength>0&&y.sourceLength>0).map(x=>({sx:x.source,sy:y.source,sw:x.sourceLength,sh:y.sourceLength,x:x.at,y:y.at,w:x.length,h:y.length})));
}
