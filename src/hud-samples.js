import {cardAnalysis} from './interface-cards.js';
import {interfaceCategory} from './navigation.js';
import {nameRules} from './name-rules.js';
import {parse} from './core.js';
import {cached} from './cache.js';

// A HUD part often waits for a script to send a title, a subtitle or an action bar text that starts with an agreed code.
// Without it the part draws nothing, so find a text that opens it. The codes come from the part itself, then from its file.
const slots=[['subtitle',/subtitle/i],['actionbar',/actionbar/i],['title',/hud_title|^#text$/i]];
const TRIES=16,LARGEST=1500;
export const HUD_SLOTS=slots.map(([key])=>key);

const variables=[['title',/\$title_text\b/],['subtitle',/\$subtitle_text\b/],['actionbar',/\$actionbar_text\b/]];
// The definitions a part is made of, as far as they are in its own file.
function parts(files,screen){
  const own=[screen.node.obj];let data;try{data=parse(new TextDecoder().decode(files.get(screen.file))).data;}catch{}
  if(!data)return {own,data};
  const names=new Map(Object.keys(data).map(key=>[key.split('@')[0],key])),seen=new Set([screen.node.name]);
  for(let i=0;i<own.length&&own.length<40;i++)for(const [,name]of JSON.stringify(own[i]).matchAll(/@(?:[\w:-]+\.)?([\w-]+)/g)){
    const key=names.get(name);if(key&&!seen.has(key)){seen.add(key);own.push(data[key]);}
  }
  return {own,data};
}
function candidates(files,screen){
  const found=[],seen=new Set(),codes=new Map();
  const add=(key,text)=>{const id=key+'\0'+text;if(!seen.has(id)){seen.add(id);found.push({[key]:text});}};
  const code=(key,name)=>{if(!name||/^%/.test(name))return;if(!codes.has(key))codes.set(key,new Set());codes.get(key).add(name);};
  const read=obj=>{for(const rule of nameRules(obj)){const slot=slots.find(([,pattern])=>rule.fields.some(field=>pattern.test(field)));if(slot)code(slot[0],rule.name);}};
  const {own,data}=parts(files,screen);
  own.forEach(read);
  // A template made by the game's own list gets the text as a variable, often passed on under another name.
  const whole=JSON.stringify(own),slot=variables.find(([,pattern])=>pattern.test(whole));
  if(slot)for(const [,expression]of whole.matchAll(/"(\([^"]*\$[^"]*)"/g))if(/=|\s-\s/.test(expression))for(const [,name]of expression.matchAll(/'([^']*)'/g))code(slot[0],name);
  const list=()=>{for(const [key,names]of codes)for(const name of names){add(key,name+'示例');add(key,name);}};
  list();found.splice(TRIES-6);
  // Nested parts can ask for several codes at once.
  for(const [key,names]of codes)if(names.size>1)add(key,[...names].slice(0,12).join(''));
  if(data){codes.clear();read(data);list();}
  add('title','示例标题');add('actionbar','示例动作栏');
  return found.slice(0,TRIES);
}
const paints=analysis=>[...analysis.presentation].some(([id,item])=>item.visible&&item.opacity>0&&item.rect.w>0&&item.rect.h>0&&['image','label'].includes(analysis.scene.runtime.get(id)?.type));

export function hudSample(files,screen,simulation={}){
  if(interfaceCategory(screen)!=='HUD'||HUD_SLOTS.some(key=>simulation[key]))return null;
  return cached(files,'hud-sample:'+screen.id,()=>{
    try{
      const plain=cardAnalysis(files,screen,simulation);if(paints(plain)||plain.scene.total>LARGEST)return {};
      for(const sample of candidates(files,screen))if(paints(cardAnalysis(files,screen,{...simulation,...sample})))return sample;
    }catch{}
    return {};
  });
}
