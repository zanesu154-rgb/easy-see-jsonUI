import {isVanilla,VANILLA} from './resources.js';
// Compare resource-relative paths, ignoring archive wrappers and pack directories.
export function resourcePath(path){const parts=path.replace(/\\/g,'/').split('/');const index=parts.findIndex(p=>['ui','textures','font','texts'].includes(p));return index<0?undefined:parts.slice(index).join('/')}
export function projectResourcePaths(files){return new Set([...files.keys()].filter(p=>!isVanilla(p)).map(resourcePath).filter(Boolean))}
// UI overrides replace definitions, not the entire vanilla document. Keep base roots
// for modifications and references such as chest.chest_label; textures still shadow.
// Language files merge key by key, so their base stays too.
export function removeShadowedVanilla(files){const overridden=projectResourcePaths(files);return new Map([...files].filter(([p])=>!isVanilla(p)||p.startsWith(VANILLA+'ui/')||p.startsWith(VANILLA+'texts/')||!overridden.has(p.slice(VANILLA.length))))}
export function sweepOfficial(files,incoming=new Map()){const combined=new Map(files);for(const [p,b]of incoming)if(isVanilla(p)&&!combined.has(p))combined.set(p,b);const cleaned=removeShadowedVanilla(combined);return {files:cleaned,removed:[...combined.keys()].filter(p=>!cleaned.has(p))}}
