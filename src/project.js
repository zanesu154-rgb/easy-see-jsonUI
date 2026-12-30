import {titleMatchesRule} from './form-titles.js';
import {unchangedRoot} from './baseline.js';
import {vanillaRootIndex} from './vanilla-root-index.js';
import {isVanilla} from './resources.js';
import {readForms as scriptForms} from './forms.js';
import {nameRules} from './name-rules.js';
import {cached} from './cache.js';
import {parse,nodes} from './core.js';
import {resolveProject} from './resolver.js';
const decode=b=>new TextDecoder().decode(b);
// Static analysis only: never execute imported scripts.
export {readForms as scriptForms} from './forms.js';
// An inherited panel alias without a screen, trigger or mount is a reusable
// template. Merely inheriting controls does not make it a game interface.
function templateAlias(screen){
  const name=screen.node.name.split('@')[0];
  const bindings=Array.isArray(screen.node.obj.bindings)?screen.node.obj.bindings:[];
  const titleRoute=bindings.some(b=>b?.target_property_name==='#visible')&&bindings.some(b=>/#(?:[\w]*title[\w]*|[\w]*name[\w]*|text)\b/i.test(b?.binding_name||''));
  return screen.node.name.includes('@')&&screen.node.obj.type!=='screen'&&!name.endsWith('_screen')&&!titleRoute&&!screen.links.length&&!screen.triggers.length&&!screen.insertions.length;
}
const vanillaNamespaces=new Set(Object.values(vanillaRootIndex.files).map(file=>file.namespace));
// The game only opens its own screens. A pack's definition is reached when it changes one of those, or when something in use
// refers to it; one with neither never shows, wherever its file lies. Packs that only hold parts for others have no such
// screen at all, and then nothing is marked.
function markUnused(entries,custom){
  const reachable=s=>!s.namespace||vanillaNamespaces.has(s.namespace)||s.referenced||s.node.obj.type==='screen'||s.triggers.length>0||s.links.length>0;
  if(custom.length||entries.some(reachable))for(const screen of entries)screen.unused=!reachable(screen);
  return entries;
}
export function screens(files,showUnchanged=false){const result=cached(files,'screens',()=>scanScreens(files));return showUnchanged?{...result,entries:[...result.entries,...result.unchanged]}:result}
function scanScreens(files){const all=[],references=new Set(),insertions=new Map();function collect(value){if(typeof value==='string'){for(const m of value.matchAll(/(?:@|^)([\w:-]+\.[\w-]+)/g))references.add(m[1])}else if(value&&typeof value==='object')for(const [k,v]of Object.entries(value)){for(const m of k.matchAll(/@([\w:-]+\.[\w-]+)/g))references.add(m[1]);collect(v)}}for(const [file,bytes] of files){if(isVanilla(file)||!/\.json$/i.test(file))continue;const raw=parse(decode(bytes)).data;collect(raw);for(const [root,obj]of Object.entries(raw||{})){for(const mod of Array.isArray(obj?.modifications)?obj.modifications:[]){if(!mod||mod.array_name!=='controls')continue;const refs=JSON.stringify(mod.value||{});for(const match of refs.matchAll(/@([\w:-]+\.[\w-]+)/g)){const uses=insertions.get(match[1])||[];uses.push({file,root,operation:mod.operation});insertions.set(match[1],uses);}}}const d=resolveProject(files,file).data;if(!d||(!/(^|\/)ui\//.test(file)&&!d.namespace))continue;for(const n of nodes(d)){if(n.name.includes('@'))references.add(n.name.split('@')[1]);if(!n.parent)all.push({file,node:n,namespace:d.namespace||'',id:file+'::'+n.id});}}const forms=scriptForms(files);for(const s of all){s.triggers=nameRules(s.node.obj);s.links=forms.filter(f=>f.fields.some(field=>field.kind==='title'&&field.text.length>0&&s.triggers.some(rule=>titleMatchesRule(field,rule))));s.insertions=insertions.get(s.namespace+'.'+s.node.name.split('@')[0])||[];s.referenced=references.has(s.namespace+'.'+s.node.name.split('@')[0]);}const custom=all.filter(s=>s.insertions.length);const nested=s=>s.node.name.includes('/');const entries=all.filter(s=>!nested(s)&&!templateAlias(s)&&!custom.includes(s)&&(!s.referenced||s.namespace==='server_form'&&s.node.name==='long_form'||s.node.obj.type==='screen'||s.node.name.endsWith('_screen'))&&(s.node.obj.type==='screen'||s.node.obj.controls||s.links.length||s.triggers.length));const unchanged=all.filter(s=>unchangedRoot(files,s.file,s.node.path[0]));const candidates=(entries.length?entries:all.filter(s=>!nested(s)&&!templateAlias(s))).filter(s=>!unchanged.includes(s)&&!custom.includes(s));const templates=all.filter(s=>!unchanged.includes(s)&&!candidates.includes(s)&&!custom.includes(s));const seen=new Set();return {templates,custom,entries:markUnused(candidates.filter(s=>{const key=s.namespace+'::'+s.node.name+'::'+JSON.stringify(s.node.obj);if(seen.has(key))return false;seen.add(key);return true}),custom),forms,unchanged};}
