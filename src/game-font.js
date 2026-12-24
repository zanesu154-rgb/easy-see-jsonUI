import {glyphAdvance} from './text-layout.js';
// mac's Minecraft for Latin text and Unifont for everything else; licences are in fonts/.
const fallback='"Microsoft YaHei", sans-serif';
export const gameFontFamily='"EasySeeGameLatin", "EasySeeGameUnifont", '+fallback;
// Both draw an eight-unit cell with the baseline one unit above its bottom.
const metrics={ascentOverride:'87.5%',descentOverride:'12.5%',lineGapOverride:'0%'};
const sources=[
 ['EasySeeGameLatin','../fonts/macsMinecraft-Regular.woff2','U+0020-007E, U+00A0-024F'],
 ['EasySeeGameUnifont','../fonts/unifont-16.0.04.woff2','U+0000-FFFF']
];
const latin=char=>{const code=char.codePointAt(0);return code>32&&code<127||code>=0xC0&&code<=0x24F&&code!==0xD7&&code!==0xF7;};
// The Latin font is drawn on the game's own pixel grid: 'A' is five pixels and one of spacing.
export function gameAdvance(char,size,width){return latin(char)&&width?.(char)?width(char)*size/9:glyphAdvance(char,size);}

let loading;
export function loadGameFont(){
 return loading??=(async()=>{
  const faces=sources.map(([name,path,unicodeRange])=>new FontFace(name,`url("${new URL(path,import.meta.url)}") format("woff2")`,{...metrics,unicodeRange}));
  await Promise.all(faces.map(face=>face.load()));faces.forEach(face=>document.fonts.add(face));
  const context=document.createElement('canvas').getContext('2d'),widths=new Map();context.font='1024px "EasySeeGameLatin"';
  return char=>{if(!widths.has(char))widths.set(char,context.measureText(char).width/128);return widths.get(char);};
 })().catch(error=>{loading=undefined;throw error;});
}
