import {cached} from './cache.js';
import {parse} from './core.js';
import {tintFilter} from './tint.js';
import {nineSlice} from './engine/nine-slice.js';

export function imageDimensions(bytes) {
  if(bytes?.length>=24&&bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71){const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);return [v.getUint32(16),v.getUint32(20)];}
  if(bytes?.[0]===255&&bytes?.[1]===216){for(let p=2;p+9<bytes.length;){if(bytes[p]!==255)break;const marker=bytes[p+1];if(marker===217||marker===218)break;const length=(bytes[p+2]<<8)|bytes[p+3];if(length<2)break;if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker))return [(bytes[p+7]<<8)|bytes[p+8],(bytes[p+5]<<8)|bytes[p+6]];p+=2+length;}}
  return null;
}

const sides=(values,unit='')=>(values.every(value=>value===values[0])?[values[0]]:values).map(value=>value+unit).join(' ');
export function textureInfo(files,path){return cached(files,'texture-info:'+path,()=>({dimensions:imageDimensions(files.get(path)),metadata:parse(new TextDecoder().decode(files.get(path.replace(/\.(png|jpe?g)$/i,'.json'))||new Uint8Array())).data}));}

// Part of the texture to show as [x,y,w,h]. An animated uv such as "@ns.flip_book" is previewed on its first frame.
export function textureRegion(obj){
  if(!Array.isArray(obj.uv_size)||!obj.uv_size.every(v=>typeof v==='number'&&v>0))return null;
  const uv=Array.isArray(obj.uv)&&obj.uv.every(v=>typeof v==='number')?obj.uv:[0,0];
  return [...uv,...obj.uv_size];
}

// "tiled" repeats the texture at its own size along both axes, or only along "x" or "y" and stretched on the other.
export function tileSize(info,obj,rect){
  const mode=obj.tiled??info.metadata?.tiled,base=obj.base_size??info.metadata?.base_size??info.dimensions;
  if(![true,'true','x','y'].includes(mode)||!Array.isArray(base)||!base.every(value=>Number.isFinite(value)&&value>0))return null;
  const scale=axis=>{const value=Array.isArray(obj.tiled_scale)?Number(obj.tiled_scale[axis]):1;return value>0?value:1;};
  return [mode==='y'?rect.w:base[0]*scale(0),mode==='x'?rect.h:base[1]*scale(1)];
}

export function textureStyle(files,path,obj,rect,url) {
  const info=textureInfo(files,path),slice=nineSlice(info.metadata,info.dimensions,obj);
  const style={backgroundImage:`url("${url}")`,backgroundSize:'100% 100%',backgroundRepeat:'no-repeat',imageRendering:'pixelated'};
  const tint=tintFilter(obj.color);if(tint)style.filter=tint;
  const region=textureRegion(obj);
  if(region&&info.dimensions) {
    const sx=rect.w/obj.uv_size[0],sy=rect.h/obj.uv_size[1];
    style.backgroundSize=`${info.dimensions[0]*sx}px ${info.dimensions[1]*sy}px`;
    style.backgroundPosition=`${-region[0]*sx}px ${-region[1]*sy}px`;
  } else if(slice) {
    // Slices are cut in image pixels but drawn in GUI units, so high-resolution textures keep thin borders.
    const {insets:[left,top,right,bottom],cuts:[cutLeft,cutTop,cutRight,cutBottom]}=slice;
    Object.assign(style,{backgroundImage:'none',borderImageSource:`url("${url}")`,borderImageSlice:sides([cutTop,cutRight,cutBottom,cutLeft])+' fill',borderImageWidth:sides([top,right,bottom,left],'px'),borderImageRepeat:slice.tiled?'repeat':'stretch'});
  } else {
    const tile=tileSize(info,obj,rect);
    if(tile)Object.assign(style,{backgroundSize:`${tile[0]}px ${tile[1]}px`,backgroundRepeat:'repeat'});
  }
  return style;
}
