const TERM=/\s*([+-])?\s*(\d+(?:\.\d*)?|\.\d+)\s*(%(?:cm|sm|c|x|y)?|px)?/y;
const cache=new Map();

/** Parse "100% - 4px", "50%x + 2", "100%cm" … into signed terms; null when it is not a size. */
export function parseSize(value){
 if(typeof value==='number')return Number.isFinite(value)?[{amount:value,unit:'px'}]:null;
 if(typeof value!=='string')return null;
 if(cache.has(value))return cache.get(value);
 const terms=[],text=value.trim();let position=0;
 while(position<text.length){
  TERM.lastIndex=position;const match=TERM.exec(text);
  if(!match||terms.length&&!match[1]){terms.length=0;break;}
  terms.push({amount:Number(match[2])*(match[1]==='-'?-1:1),unit:match[3]||'px'});position=TERM.lastIndex;
 }
 const result=terms.length?terms:null;
 if(cache.size>2000)cache.clear();
 cache.set(value,result);return result;
}
export const usesUnit=(value,...units)=>Boolean(parseSize(value)?.some(term=>units.includes(term.unit)));

/** `basis` gives the length behind each unit: parent (%), children (%c), widest child (%cm), siblings (%sm), own width/height (%x/%y). */
export function resolveSize(value,basis,fallback=0){
 const terms=parseSize(value);if(!terms)return fallback;
 let total=0;
 for(const {amount,unit}of terms){
  if(unit==='px'){total+=amount;continue;}
  const length=basis[unit];
  if(!Number.isFinite(length))return fallback;
  total+=length*amount/100;
 }
 return total;
}
