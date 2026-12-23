import {packRoot,packStack} from './engine/packs.js';
import {parse} from './core.js';
import {isVanilla} from './resources.js';

export function packLabel(files,root){
 const bytes=files.get(root?root+'/manifest.json':'manifest.json');
 const name=bytes&&parse(new TextDecoder().decode(bytes)).data?.header?.name;
 return typeof name==='string'&&name&&!/^pack\.name$/.test(name)?name+(root?'（'+root+'）':''):root||'独立文件';
}
export function moveUp(order,index){const next=[...order];if(index>0)[next[index-1],next[index]]=[next[index],next[index-1]];return next;}

// Behaviour packs never override UI, so only packs with UI, textures or fonts are listed.
export function orderedPacks(files){
 const visual=new Set([...files.keys()].filter(path=>!isVanilla(path)).map(path=>[path,packRoot(files,path)])
  .filter(([path,root])=>/^(ui|textures|font)\//.test(root?path.slice(root.length+1):path)).map(([,root])=>root));
 return packStack(files).filter(root=>visual.has(root));
}

// Shown only when several packs can override each other.
export function renderPackOrder(container,files,onChange){
 const order=orderedPacks(files);container.replaceChildren();container.hidden=order.length<2;
 if(container.hidden)return;
 const title=document.createElement('h3');title.textContent='资源包顺序';
 const note=document.createElement('small');note.textContent='上面的包覆盖下面的包，原版始终在最底层。请与游戏内的资源包顺序保持一致。';
 const list=document.createElement('ol');
 for(const [index,root]of order.entries()){
  const item=document.createElement('li'),name=document.createElement('span'),up=document.createElement('button');
  name.textContent=packLabel(files,root);up.textContent='上移';up.disabled=index===0;up.setAttribute('aria-label','上移 '+name.textContent);
  up.onclick=()=>onChange(moveUp(order,index));item.append(name,up);list.append(item);
 }
 container.append(title,note,list);
}
