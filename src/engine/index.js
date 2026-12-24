/**
 * Entry of the recognition core. It runs without the editor, a page or a browser:
 *
 *   const {pages,issues}=recognize(files,{vanilla});
 *
 * `files` and `vanilla` are Maps from path to Uint8Array. `vanilla` holds the game's own resource pack.
 */
import {containerRoutes} from '../container-routes.js';
import {instantiateCollections} from '../collections.js';
import {nodes,parse} from '../core.js';
import {sceneIssues} from '../diagnostics.js';
import {layoutScene} from '../layout.js';
import {resolveScene} from '../resolver.js';
import {isVanilla,textureResource,VANILLA} from '../resources.js';
import {presentScene} from '../scene-presentation.js';
import {languageTexts,localize} from './language.js';
import {elementKind,elementRole} from './roles.js';

const SCREEN={width:640,height:360};
const text=bytes=>new TextDecoder().decode(bytes);

function openFiles(files,vanilla){
 if(!vanilla)return files;
 const joined=new Map(files);
 for(const [path,bytes]of vanilla)joined.set(isVanilla(path)?path:VANILLA+path.replace(/^\/+/,''),bytes);
 return joined;
}

function packIssues(files){
 const issues=[];
 if(![...files.keys()].some(path=>isVanilla(path)&&/\/ui\/.+\.json$/i.test(path)))issues.push({code:'no-vanilla',severity:'warning',message:'没有提供原版界面文件，继承自原版的控件无法展开。'});
 for(const [path,bytes]of files){
  if(isVanilla(path)||!/(^|\/)ui\/.+\.json$/i.test(path))continue;
  const {error}=parse(text(bytes));if(error)issues.push({code:'syntax',severity:'error',file:path,message:error});
 }
 return issues;
}

/** Container pages a pack opens by title. Reading one is left to `readPage`, which takes the entries as they are. */
export function listPages(files,{vanilla}={}){
 const all=openFiles(files,vanilla),texts=languageTexts(all);
 return containerRoutes(all).flatMap(({screen,branches})=>branches.map(({sample,content})=>({
  file:screen.file,root:screen.node.name,title:sample,name:localize(texts,sample),content:content||null,simulation:{containerTitle:sample},
 })));
}

const box=rect=>rect&&{x:rect.x,y:rect.y,width:rect.w,height:rect.h};
const names=node=>{const list=[];for(let at=node;at;at=at.parent)list.push(at.name);return list;};

function sharedParent(list){
 const chains=list.map(node=>{const chain=[];for(let at=node.parent;at;at=at.parent)chain.unshift(at);return chain;});
 let shared=null;
 for(let i=0;chains.length&&chains.every(chain=>chain[i]&&chain[i]===chains[0][i]);i++)shared=chains[0][i];
 return shared;
}

/**
 * Read one screen: `{file, root, simulation?}`, or an entry of `listPages`.
 * `controls` are the controls on show in drawing order; `elements` are what the page binds to container indexes,
 * including those on tabs that are closed at first (`visible: false`).
 */
export function readPage(files,page,{vanilla,screen=SCREEN}={}){
 const all=openFiles(files,vanilla),{file,root,simulation={}}=page;
 const source=all.get(file);if(!source)return {...page,status:'unreadable',reason:'没有这个文件：'+file};
 const parsed=parse(text(source));
 if(parsed.error)return {...page,status:'unreadable',reason:parsed.error};
 const resolved=resolveScene(all,file,simulation,root);
 if(!resolved.data?.[root])return {...page,status:'unreadable',reason:'文件里没有界面 '+root};
 const list=nodes(instantiateCollections({[root]:resolved.data[root]},all,file,simulation).data);
 const scene=layoutScene(list,JSON.stringify([root]),{...screen,simulation,mode:'preview'}),shown=presentScene(list,scene);
 const visible=node=>!!shown.get(node.id)?.visible&&!!scene.rects.get(node.id);
 const texts=languageTexts(all),textures=new Map();
 const texture=path=>{if(!textures.has(path))textures.set(path,textureResource(all,file,path));return textures.get(path);};

 // Copies made for a collection have no origin of their own; they point back at their template.
 const origin=node=>{
  for(let at=node;at;at=at.parent){
   const own=resolved.origins.get(at.id);if(own?.file)return own;
   if(at.obj._definitionFile||at.obj._templateFile)return {file:at.obj._definitionFile||at.obj._templateFile};
  }
  return {file};
 };
 const sourceOf=node=>{const {file:from,path}=origin(node);return path?{file:from,path}:{file:from};};

 const children=new Map();for(const node of list)if(node.parent){const id=node.parent.id;children.has(id)?children.get(id).push(node):children.set(id,[node]);}
 const controls=[],unsupported=new Map();
 const unsupport=(code,name,message)=>{const key=code+' '+name,known=unsupported.get(key);if(known)known.count++;else unsupported.set(key,{code,name,count:1,message});};
 for(const node of list){
  const obj=scene.runtime.get(node.id);if(!obj||!visible(node))continue;
  const control={id:node.id,name:node.name.split('@')[0],type:obj.type||'panel',rect:box(scene.rects.get(node.id)),source:sourceOf(node)};
  if(obj.type==='label'&&obj.text!==undefined)control.text=localize(texts,String(obj.text));
  if(obj.type==='image'&&obj.texture){
   const found=texture(obj.texture);
   control.texture={name:obj.texture,status:found.status,...(found.path?{file:found.path}:{})};
  }
  if(obj.type==='custom'){
   control.renderer=String(obj.renderer||'');
   unsupport('renderer',control.renderer,'由游戏绘制，这里只有位置：'+(control.renderer||'未写明的渲染器'));
  }
  if(obj.type==='factory'&&!children.has(node.id))unsupport('factory',control.name,'内容由游戏在运行时生成：'+control.name);
  controls.push(control);
 }

 const inside=node=>[node,...(children.get(node.id)||[]).flatMap(inside)];
 const elements=[],owners=[],visit=node=>{
  const index=scene.runtime.get(node.id)?._containerIndex??node.obj.collection_index;
  const parts=Number.isInteger(index)?inside(node):[],objects=parts.map(part=>scene.runtime.get(part.id)||part.obj),kind=elementKind(objects);
  if(!kind){for(const child of children.get(node.id)||[])visit(child);return;}
  const collection=scene.runtime.get(node.id)?._context?._collectionName||null;
  const pictures=objects.filter(obj=>obj.type==='image'&&typeof obj.texture==='string').map(obj=>obj.texture);
  const element={id:node.id,name:node.name.split('@')[0],kind,...elementRole(kind,{collection:collection||'',names:names(node),textures:pictures}),collection,index,visible:visible(node),rect:box(scene.rects.get(node.id))||null,source:sourceOf(node)};
  if(!element.rect)element.unplaced='所在的页签或面板默认关闭，没有参与排版';
  elements.push(element);if(element.visible)owners.push(node);
 };
 for(const node of list)if(!node.parent)visit(node);

 const panel=sharedParent(owners);
 // Findings about the game's own controls carry a category and say nothing about this pack; unsupported types are listed above.
 const issues=sceneIssues({parsed,resolved,ns:list,runtime:scene.runtime,files:all,file,rootName:root,layoutIssues:scene.issues})
  .filter(issue=>!issue.category&&!issue.message.startsWith('尚未支持预览控件类型'));
 return {...page,status:'read',screen,panel:panel?{id:panel.id,rect:box(scene.rects.get(panel.id))}:null,controls,elements,unsupported:[...unsupported.values()],issues};
}

/** Everything at once: each page the pack opens, and what is wrong with the pack as a whole. One failing page does not stop the rest. */
export function recognize(files,{vanilla,screen}={}){
 const all=openFiles(files,vanilla);
 const pages=listPages(all).map(page=>{
  try{return readPage(all,page,{screen});}
  catch(error){return {...page,status:'unreadable',reason:error.message};}
 });
 return {pages,issues:packIssues(all)};
}
