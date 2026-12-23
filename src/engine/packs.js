import {cached} from '../cache.js';
import {VANILLA,isVanilla} from '../resources.js';

// Highest priority first. Packs missing from this list follow in import order.
let preferredOrder=[];
export function setPackOrder(order){preferredOrder=[...order];}
export function getPackOrder(){return [...preferredOrder];}

function manifestRoots(files){return cached(files,'engine:manifest-roots',()=>[...files.keys()]
 .filter(path=>!isVanilla(path)&&/(^|\/)manifest\.json$/i.test(path))
 .map(path=>path.slice(0,Math.max(0,path.lastIndexOf('/'))))
 .sort((a,b)=>b.length-a.length));}

export function hasManifest(files,path){return manifestRoots(files).some(root=>root===''||path.startsWith(root+'/'));}

// A manifest marks a pack root. Loose files fall back to the folder above ui/ or texts/.
export function packRoot(files,path){
 if(isVanilla(path))return VANILLA;
 for(const root of manifestRoots(files))if(root===''||path.startsWith(root+'/'))return root;
 const match=/^(.*?)(?:^|\/)(?:ui|texts)\//.exec(path);
 return match?match[1]:'';
}

// The first imported pack is the project itself; later imports are its dependencies, so they sit below it.
export function packStack(files){return cached(files,'engine:pack-stack',()=>{
 const roots=new Set();
 for(const path of files.keys())if(!isVanilla(path)&&(/\.json$/i.test(path)&&!/(^|\/)(manifest|textures\/.*)\.json$/i.test(path)||/\.lang$/i.test(path)))roots.add(packRoot(files,path));
 const found=[...roots],preferred=preferredOrder.filter(root=>roots.has(root));
 return [...preferred,...found.filter(root=>!preferred.includes(root))];
});}

// Larger rank wins. Vanilla is always the lowest layer.
export function packRank(files,path){
 if(isVanilla(path))return -1;
 const stack=packStack(files);
 return stack.length-1-stack.indexOf(packRoot(files,path));
}
