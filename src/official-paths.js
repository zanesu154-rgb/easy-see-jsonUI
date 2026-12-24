import {officialIndex} from './official-index.js';
export const officialPaths=new Set(officialIndex.paths);
// `active` is set by the editor once it can read from the official repository.
export const officialState={active:false,failed:new Set()};
export function officialTexture(names){return names.find(name=>officialPaths.has(name));}
