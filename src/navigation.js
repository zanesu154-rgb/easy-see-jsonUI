import {containerRoutes} from './container-routes.js';
import {vanillaRootIndex} from './vanilla-root-index.js';
import {nodes,parse} from './core.js';
import {runtimeObject} from './bindings.js';
import {nameRules} from './name-rules.js';
import {resolveProject} from './resolver.js';
import {cached} from './cache.js';
import {isVanilla} from './resources.js';

export const nodeContains=(parent,child)=>parent.path.every((part,i)=>child.path[i]===part);
export function screenLabel(screen){
  const filename=screen.file.split('/').at(-1),namespace=screen.namespace||vanillaRootIndex.files[filename]?.namespace;
  return (namespace||filename)+' · '+screen.node.name;
}
export const titleSample=form=>form.fields.find(f=>f.kind==='title')?.parts?.map(p=>p??'示例').join('')||form.title;
export const UNUSED='未使用';
export const UNUSED_NOTE='没有任何界面引用它们，游戏里打不开，可能已弃用。';
export function interfaceCategory(screen){
  if(screen.unused)return UNUSED;
  const name=screen.namespace+' '+screen.node.name+' '+screen.file;
  if(screen.namespace==='hud'||screen.insertions?.some(i=>/hud/.test(i.root)))return 'HUD';
  if(screen.namespace==='server_form')return '表单（server_form）';
  if(/chat/.test(name))return '聊天';
  if(/chest|container|inventory/.test(name))return '容器';
  return screen.namespace||'其他界面';
}

function evaluated(node,title){
  const chain=[];for(let n=node;n;n=n.parent)chain.unshift(n);
  let context={},visible=true,last;
  for(const n of chain){last=runtimeObject(n.obj,null,{formTitle:title},context);context=last._context;visible=visible&&last.visible!==false&&last.ignored!==true;}
  return {visible,last};
}
// Packs show a page by its visibility, or as a list that has one row for the right title and none for others.
const isGate=node=>Boolean(node.obj.factory)&&node.obj.collection_name!=='form_buttons'&&(Array.isArray(node.obj.bindings)?node.obj.bindings:[]).some(binding=>binding?.target_property_name==='#collection_length'&&binding.source_property_name);
const opens=(node,title)=>{const {visible,last}=evaluated(node,title);if(!visible)return false;return isGate(node)?Number(last._own['#collection_length'])>0:last.visible===true;};
export const routeMatches=(route,title)=>{if(route.kind==='container')return title===route.sample;return title!==undefined&&opens(route.node,title);};

// A page behind a title can hold variants that ask for more of the title, such as its size. A title that opens the page
// but none of them would show nothing, so take the first one that also opens a variant.
function fullTitle(all,node,title,accepts){
 const variants=[],tried=new Set();
 for(const inner of all){
  if(inner===node||!nodeContains(node,inner)||variants.length>=60)continue;
  const bindings=(Array.isArray(inner.obj.bindings)?inner.obj.bindings:[]).filter(binding=>binding?.target_property_name==='#visible');if(!bindings.length)continue;
  const own=Object.fromEntries(Object.entries(inner.obj).filter(([key])=>key.startsWith('$'))),names=nameRules({...own,bindings}).filter(rule=>rule.fields.some(field=>/title/i.test(field))&&!/^%/.test(rule.name)).map(rule=>rule.name);
  if(names.length)variants.push({inner,names});
 }
 if(!variants.length||variants.some(({inner})=>opens(inner,title)))return title;
 for(const {inner,names}of variants)for(const name of names)for(const candidate of [name,title+name]){
  if(tried.has(candidate))continue;tried.add(candidate);if(accepts(candidate)&&opens(inner,candidate))return candidate;
 }
 return title;
}

const models=new WeakMap();
export function navigationModel(files,project){
  if(models.has(project))return models.get(project);
  const containers=containerRoutes(files),screens=[...(project.custom||[]),...project.entries];for(const {screen}of containers)if(!screens.some(s=>s.id===screen.id))screens.push(screen);
  const definitions=[...screens,...project.templates,...(project.unchanged||[])],groups=new Map(),routes=[];
  for(const screen of screens){
    const category=interfaceCategory(screen);if(!groups.has(category))groups.set(category,[]);groups.get(category).push(screen);
    if(screen.namespace!=='server_form')continue;
    const all=nodes({[screen.node.name]:screen.node.obj});
    for(const node of all){
      if(!node.parent)continue;
      // Routing belongs to this control's own visibility, never a descendant's.
      const visibleBindings=(Array.isArray(node.obj.bindings)?node.obj.bindings:[]).filter(b=>b?.target_property_name===(isGate(node)?'#collection_length':'#visible'));
      const aliases=new Map(),ancestors=[];
      for(let parent=node;parent;parent=parent.parent)ancestors.unshift(parent);
      for(const parent of ancestors)for(const binding of Array.isArray(parent.obj.bindings)?parent.obj.bindings:[]){
        if(binding?.binding_name_override&&binding.binding_name)aliases.set(binding.binding_name_override,binding.binding_name);
      }
      const canonical=expression=>typeof expression==='string'?expression.replace(/#[\w]+/g,key=>{const seen=new Set();while(aliases.has(key)&&!seen.has(key)){seen.add(key);key=aliases.get(key);}return key;}):expression;
      const own={...Object.fromEntries(Object.entries(node.obj).filter(([key])=>key.startsWith('$'))),bindings:visibleBindings.map(b=>({...b,source_property_name:canonical(b.source_property_name)})),visible:node.obj.visible};
      const rules=nameRules(own).filter(rule=>rule.fields.some(f=>/title|^#text$|^#name$/i.test(f))&&!/^%/.test(rule.name));
      const expressions=visibleBindings.map(b=>b.source_property_name||'');
      const titleBased=own.bindings.some(b=>/#(?:[\w]*title[\w]*|text|name)\b/i.test(b.source_property_name||''))||rules.length>0;
      if(!titleBased||!expressions.length)continue;
      // Skip conditions inside a branch already governed by a title rule.
      if(routes.some(r=>r.screen.id===screen.id&&nodeContains(r.node,node)))continue;
      const names=[...new Set(rules.map(r=>r.name))];
      const accepts=title=>opens(node,title);
      const positive=names.find(accepts);
      const fallback=positive===undefined&&accepts('普通表单');
      const sample=positive===undefined?fallback?'普通表单':undefined:fullTitle(all,node,positive,accepts);
      const links=project.forms.filter(form=>accepts(titleSample(form)));
      const reference=isGate(node)?String(node.obj.factory.control_name??'').split('@').at(-1):node.name.split('@')[1],matches=reference?definitions.filter(d=>d.namespace+'.'+d.node.name.split('@')[0]===reference):[];
      const origin=resolveProject(files,screen.file).origins.get(node.id)?.file;
      const definition=matches.find(d=>d.file===origin)||(matches.length===1?matches[0]:undefined);
      const contains=positive!==undefined&&accepts(positive+'示例');
      const route={id:screen.file+'::'+node.id,screen,node,definition,links,sample,kind:fallback?'fallback':positive!==undefined?(contains?'contains':'equals'):'complex',expression:expressions.join('；')};
      route.label=fallback?'其余 → 普通表单':sample!==undefined?`标题${contains?'含':'为'}「${sample}」 → ${node.name.split('@')[0]}`:'标题条件 → '+node.name.split('@')[0];
      routes.push(route);
    }
  }
  for(const container of containers)for(const branch of container.branches){branch.definition=definitions.find(d=>d.namespace+'.'+d.node.name.split('@')[0]===branch.content);routes.push(branch);}
  groups.clear();
  const visibleScreens=screens.filter(screen=>!routes.some(route=>route.definition?.id===screen.id&&route.screen.id!==screen.id));
  for(const screen of visibleScreens){
    const category=routes.some(route=>route.definition?.id===screen.id)?'表单（server_form）':interfaceCategory(screen);
    if(!groups.has(category))groups.set(category,[]);groups.get(category).push(screen);
  }
  const priority=category=>{if(category===UNUSED)return 100;const index=['HUD','表单（server_form）','容器','聊天'].indexOf(category);return index<0?99:index;};
  const ordered=new Map([...groups].sort(([a],[b])=>priority(a)-priority(b)||a.localeCompare(b)));
  const result={groups:ordered,routes,screens:visibleScreens};models.set(project,result);return result;
}

export function routeForTitle(model,title){return model.routes.find(r=>r.kind!=='container'&&r.kind!=='fallback'&&routeMatches(r,title))||model.routes.find(r=>r.kind!=='container'&&routeMatches(r,title));}
export function routeForSelection(model,file,node){
  if(!node)return;
  return model.routes.filter(r=>r.kind!=='container'&&r.screen.file===file&&nodeContains(r.node,node)).sort((a,b)=>b.node.path.length-a.node.path.length)[0];
}

// Source indexes deliberately do not expand inheritance. Resolving every vanilla
// template recursively can multiply whole control trees and exhaust the tab.
function searchIndex(files,vanilla){
  return cached(files,'navigation-search:'+(vanilla?'vanilla':'project'),()=>{
    const rows=[];let count=0;
    for(const [file,bytes]of files){
      if(isVanilla(file)!==vanilla||!/\.json$/i.test(file)||/(^|\/)textures\//.test(file))continue;
      const data=parse(new TextDecoder().decode(bytes)).data;
      if(!/(^|\/)ui\//.test(file)&&!data?.namespace)continue;
      count++;
      for(const node of nodes(data)){
        const own=Object.fromEntries(Object.entries(node.obj).filter(([key])=>key!=='controls'));
        rows.push({file,node,path:[file,...node.path.filter(p=>p!=='controls'&&typeof p!=='number')].join(' › '),terms:(node.name+' '+JSON.stringify(own)).toLowerCase()});
      }
    }
    return {rows,count};
  });
}

export function searchControls(files,query,{includeVanilla=false,limit=100,file,runtime=new Map(),sceneNodes=[]}={}){
  const project=searchIndex(files,false),vanilla=includeVanilla?searchIndex(files,true):{rows:[],count:0};
  const index=[...project.rows,...vanilla.rows];
  const candidates=new Map(index.map(row=>[row.file+'::'+row.node.id,row]));
  for(const node of sceneNodes){
    const value=runtime.get(node.id);if(!file||!value)continue;
    const key=file+'::'+node.id,previous=candidates.get(key);
    const terms=(previous?.terms||node.name.toLowerCase())+' '+String(value.texture||'').toLowerCase()+' '+String(value.text||'').toLowerCase();
    candidates.set(key,{...(previous||{file,node,path:[file,...node.path.filter(p=>p!=='controls'&&typeof p!=='number')].join(' › ')}),terms});
  }
  const terms=query.toLowerCase().trim().split(/\s+/),all=[...candidates.values()].filter(row=>(includeVanilla||!isVanilla(row.file))&&terms.every(term=>row.terms.includes(term)||row.file.toLowerCase().includes(term)));
  return {total:all.length,results:all.slice(0,limit),indexed:{project:project.count,vanilla:vanilla.count}};
}
