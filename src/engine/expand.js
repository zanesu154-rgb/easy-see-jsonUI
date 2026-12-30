import {parse} from '../core.js';
import {definitionLayers,documents,globalVariables,nestedDefinition,record} from './documents.js';
import {applyModification} from './modifications.js';
import {applyVariables,dereference,flatScope} from './variables.js';
import {isVanilla} from '../resources.js';

const MAX_CONTROLS=200000,MAX_DEPTH=64;
const ruleList=value=>Array.isArray(value)?value:record(value)?[value]:[];

/**
 * Resolve the controls of one document: merge pack layers, apply modifications, inherit templates and
 * substitute variables. `shallow` stops at the named root, for callers that only need its own properties. Every output control records where it was written, so editors can find its source.
 */
export function expandDocument(files,file,{rootName,context={},shallow=false}={}){
 const {docs,index}=documents(files);
 const source=docs.get(file)||parse(new TextDecoder().decode(files.get(file)||new Uint8Array())).data;
 const globals=globalVariables(files),issues=[],origins=new Map(),variableTrace=[],reported=new Set();
 let expanded=0;
 const report=(message,severity,path)=>{const key=message+JSON.stringify(path);if(!reported.has(key)){reported.add(key);issues.push({message,severity,path});}};

 // A layer is one written object plus its location. Controls stay wrapped until expansion to keep that location.
 const layerOf=(item)=>({name:item.name,obj:item.obj,namespace:item.namespace,file:item.file,path:[item.name],address:item.namespace+'.'+item.name.split('@')[0]});
 // Packs can change a nested control through a "definition/child" key, so children remember their address.
 const overrides=(address,originFile)=>address&&index.has(address)?definitionLayers(files,address,originFile).layers.map(layerOf):[];
 function overlay(base,layer,path){
  const {obj}=layer,raw={...base.raw,...obj};let controls=base.controls,owner=base.owner;
  const wrap=(prefix)=>(value,suffix)=>({value,namespace:layer.namespace,file:layer.file,path:layer.path&&[...layer.path,...prefix,...suffix],address:layer.address});
  if(Object.hasOwn(obj,'controls')){
   owner={namespace:layer.namespace,file:layer.file};
   controls=Array.isArray(obj.controls)?obj.controls.map((value,i)=>wrap(['controls'])(value,[i])):undefined;
  }
  // Rules accumulate through templates and packs; other arrays are replaced.
  if(base.raw.variables!==undefined&&obj.variables!==undefined)raw.variables=[...ruleList(base.raw.variables),...ruleList(obj.variables)];
  if(Array.isArray(obj.modifications))for(const [i,mod]of obj.modifications.entries()){
   if(!record(mod))continue;
   const target=mod.array_name??(mod.control_name!==undefined?'controls':undefined),at=['modifications',i];
   if(typeof target!=='string'){report('modifications 缺少 array_name','warning',path);continue;}
   const isControls=target==='controls';
   let items=isControls?controls:target==='variables'?ruleList(raw.variables).map(value=>({value})):Array.isArray(raw[target])?raw[target].map(value=>({value})):undefined;
   if(!items){
    if(!base.found&&isControls)report('未找到被修改的原定义：'+layer.namespace+'.'+layer.name.split('@')[0]+'。请加载原版资源或对应依赖，否则只能显示新增的控件。','warning',path);
    items=[];
   }
   const result=applyModification(items,mod,wrap(at));
   if(result.error)report(result.error,'warning',path);
   if(isControls){controls=result.items;owner??={namespace:layer.namespace,file:layer.file};raw.controls??=[];if(!Array.isArray(raw.controls))raw.controls=[];}
   else raw[target]=result.items.map(item=>item.value);
  }
  return {raw,controls,owner,found:true};
 }

 // Merge the layers of one control, lowest first, on top of the template it inherits from.
 function flatten(layers,scope,chain,path,nested=false){
  const vars=layers.reduce((value,layer)=>applyVariables(value,layer.obj,{globals,written:()=>!nested}),scope),top=layers.at(-1);
  let base={raw:{},controls:undefined,owner:undefined,found:false},inherited;
  for(let i=layers.length-1;i>=0;i--){
   let ref=layers[i].name.split('@').slice(1).join('@');if(!ref)continue;
   try{ref=ref.replace(/\$[\w:]+/g,key=>dereference(key,vars,globals)).replace(/^@/,'');}
   catch(error){report(error.message,'error',path);break;}
   if(ref.includes('$')){report('继承变量未赋值：'+ref,'info',path);break;}
   if(!ref)break;
   const key=ref.includes('.')?ref:layers[i].namespace+'.'+ref;
   // "x@ns.x" in an upper pack extends the definition below it.
   if(i>0&&key===layers[i].namespace+'.'+layers[i].name.split('@')[0])continue;
   inherited={key,file:layers[i].file};break;
  }
  if(inherited){
   const {key}=inherited,found=definitionLayers(files,key,inherited.file);
   if(chain.includes(key))report('循环继承：'+[...chain,key].join(' → '),'error',path);
   else if(!found.layers.length)report('未找到继承定义：'+key+'（可能需要导入原版资源）','warning',path);
   else{
    if(found.conflicts.length)report('同一资源包内重复定义：'+key+'（'+found.conflicts.join('、')+'），当前采用后一个','warning',path);
    base=flatten(found.layers.map(layerOf),vars,[...chain,key],path,true);
   }
  }
  // Without the vanilla screen, a pack that only routes container content can still show that content.
  if(!inherited&&layers.length===1&&path.length===1&&!isVanilla(top.file)&&!top.obj.type&&!top.obj.controls&&routesContent(top.obj))
   base={raw:{type:'screen',size:['100%','100%'],'$screen_content|default':top.namespace+'.small_chest_panel',controls:[]},controls:[{value:{'screen_content@$screen_content':{}},namespace:top.namespace,file:top.file}],owner:{namespace:top.namespace,file:top.file},found:true};
  return layers.reduce((value,layer)=>overlay(value,layer,path),base);
 }

 function expand(layers,scope,path,depth){
  const own=layers.at(-1),{name}=own;
  if(depth>MAX_DEPTH||++expanded>MAX_CONTROLS){report(depth>MAX_DEPTH?'控件嵌套超过 64 层':'预览展开达到 200000 个控件上限','error',depth>MAX_DEPTH?path:path.slice(0,1));return {};}
  const flat=flatten(layers,scope,path.length===1?[own.namespace+'.'+name.split('@')[0]]:[],path);
  const vars=applyVariables(scope,flat.raw,{globals,trace:variableTrace,path,written:key=>layers.some(layer=>Object.hasOwn(layer.obj,key))}),result={};
  const value=v=>{try{return dereference(v,vars,globals);}catch(error){report(error.message,'error',path);return v;}};
  for(const [key,v]of Object.entries(flat.raw)){
   if(key==='controls')continue;
   // Keep authored rules and modifications readable; their effect is already applied.
   result[key]=key==='modifications'||key==='variables'?v:value(v);
  }
  // Bindings read variables from the control or its ancestors, so only changed values are repeated here.
  // A new scope holds only what this control assigned.
  if(vars!==scope||path.length===1)for(const [key,v]of Object.entries(path.length===1?flatScope(vars):vars))if(key.startsWith('$')&&(v!==scope[key]||path.length===1))result[key]=value(v);
  origins.set(JSON.stringify(path),{file:own.file,template:layers.findLast(layer=>layer.name.includes('@'))?.name.split('@')[1],path:own.path});
  if(shallow)return result;
  let controls=flat.controls;
  if(!controls&&Object.hasOwn(flat.raw,'controls')){
   let resolved;try{resolved=dereference(flat.raw.controls,vars,globals,new Set(),false);}catch(error){report(error.message,'error',path);}
   if(Array.isArray(resolved))controls=resolved.map(item=>({value:item,...flat.owner}));
   else{result.controls=resolved;return result;}
  }
  if(!controls)return result;
  result.controls=result.ignored===true?[]:controls.map((item,i)=>record(item.value)?Object.fromEntries(Object.entries(item.value).map(([key,v])=>{
   const child=[...path,'controls',i,key];if(!record(v))return [key,v];
   const address=item.address&&item.address+'/'+key.split('@')[0];
   return [key,expand([{name:key,obj:v,namespace:item.namespace,file:item.file,path:item.path&&[...item.path,key],address},...overrides(address,item.file)],vars,child,depth+1)];
  })):item.value);
  return result;
 }

 const data=rootName?{namespace:source?.namespace}:{...source};
 for(const [name,obj]of Object.entries(source||{}))if((!rootName||name===rootName)&&record(obj)&&!name.startsWith('$')){
  const written={name,obj,namespace:source.namespace||'',file,path:[name],address:(source.namespace||'')+'.'+name.split('@')[0]};
  const {layers}=source.namespace?definitionLayers(files,source.namespace+'.'+name.split('@')[0],file):{layers:[]};
  // The opened definition always takes part, even when an identical one elsewhere represents its pack.
  const stack=layers.length?layers.map(item=>item.file===file?written:layerOf(item)):[written];
  if(!stack.includes(written))stack.push(written);
  if(name.includes('/')&&source.namespace){const base=nestedDefinition(files,source.namespace,name.split('@')[0],file);if(base)stack.unshift({...base,address:written.address});}
  data[name]=expand(stack,applyVariables(context,source,{globals}),[name],0);
 }
 return {data,issues,origins,variableTrace};
}

export function routesContent(obj){
 const rules=[...ruleList(obj.variables),...(Array.isArray(obj.modifications)?obj.modifications:[]).filter(mod=>mod?.array_name==='variables').flatMap(mod=>ruleList(mod.value))];
 return rules.some(rule=>record(rule)&&Object.hasOwn(rule,'$screen_content'));
}
