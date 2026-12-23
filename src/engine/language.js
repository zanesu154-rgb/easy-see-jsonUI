import {cached} from '../cache.js';
import {packRank} from './packs.js';

export const LANGUAGES=['zh_CN','en_US'];

export function parseLang(source){
 const entries=new Map();
 for(const line of source.replace(/^\uFEFF/,'').split(/\r?\n/)){
  if(!line.trim()||/^\s*##/.test(line))continue;
  const equals=line.indexOf('=');if(equals<1)continue;
  // Comments after the value are separated by a tab.
  entries.set(line.slice(0,equals).trim(),line.slice(equals+1).replace(/\t+#.*$/,'').replace(/\\n|~LINEBREAK~/g,'\n').trimEnd());
 }
 return entries;
}

/** Texts of every pack, preferred language first and upper packs over lower ones. */
export function languageTexts(files,languages=LANGUAGES){return cached(files,'engine:texts:'+languages.join(),()=>{
 const texts=new Map();
 for(const language of [...languages].reverse()){
  const sources=[...files].filter(([path])=>new RegExp('(^|/)texts/'+language+'\\.lang$','i').test(path)).sort(([a],[b])=>packRank(files,a)-packRank(files,b));
  for(const [,bytes]of sources)for(const [key,value]of parseLang(new TextDecoder().decode(bytes)))texts.set(key,value);
 }
 return texts;
});}

export function localize(texts,text){
 if(typeof text!=='string'||!texts.size||!text)return text;
 if(texts.has(text))return texts.get(text);
 return text.includes('%')?text.replace(/%([A-Za-z_][\w.:-]*)/g,(match,key)=>texts.has(key)?texts.get(key):match):text;
}
