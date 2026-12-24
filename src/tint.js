// An image's color multiplies its texture. CSS has no multiply for an element with a border image,
// so each colour gets one shared SVG filter in the page.
export const tintOf=color=>Array.isArray(color)&&color.length>=3&&color.slice(0,3).every(value=>typeof value==='number')&&color.slice(0,3).some(value=>value!==1)?color.slice(0,3).map(value=>Math.max(0,Math.min(1,value))):null;
let holder;
export function tintFilter(color){
 const tint=tintOf(color);if(!tint||!globalThis.document)return '';
 const id='tint-'+tint.map(value=>Math.round(value*255)).join('-');
 if(!holder){holder=document.createElementNS('http://www.w3.org/2000/svg','svg');holder.setAttribute('aria-hidden','true');holder.style.cssText='position:absolute;width:0;height:0';document.body.append(holder);}
 if(!document.getElementById(id)){
  const filter=document.createElementNS(holder.namespaceURI,'filter'),matrix=document.createElementNS(holder.namespaceURI,'feColorMatrix'),[r,g,b]=tint;
  filter.id=id;filter.setAttribute('color-interpolation-filters','sRGB');matrix.setAttribute('values',`${r} 0 0 0 0 0 ${g} 0 0 0 0 0 ${b} 0 0 0 0 0 1 0`);filter.append(matrix);holder.append(filter);
 }
 return `url(#${id})`;
}
