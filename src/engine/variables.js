import {expression} from '../expression.js';
const ruleList=value=>Array.isArray(value)?value:record(value)?[value]:[];
const record=value=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));

// Replace references to the variable being assigned with its outer value, so `"$x": "$x"` passes a value through.
function passThrough(value,key,outer){
 if(value===key)return outer;
 if(typeof value==='string'&&value.startsWith('(')&&outer!==undefined&&['string','number','boolean'].includes(typeof outer)&&value.includes(key)){
  const literal=typeof outer==='string'?(/^[$#(]/.test(outer)?outer:`'${outer.replace(/\\/g,'\\\\').replace(/'/g,"\\'")}'`):String(outer);
  return value.replace(new RegExp(key.replace(/\$/g,'\\$')+'(?![\\w|])','g'),()=>literal);
 }
 if(Array.isArray(value))return value.map(item=>item===key?outer:item);
 return value;
}

// A scope is an object whose prototype is the scope around it, so entering a control costs only what it changes.
// Large packs carry hundreds of variables through every level; copying them took most of an import.
const bindingsOf=(cache=>scope=>{
 let root=scope;for(let up;(up=Object.getPrototypeOf(root))&&up!==Object.prototype;)root=up;
 if(!cache.has(root))cache.set(root,Object.entries(root).filter(([key])=>key.startsWith('#')));
 return cache.get(root);
})(new WeakMap());

/** Every variable visible in a scope as a plain object. */
export function flatScope(scope){const result={};for(const key in scope)result[key]=scope[key];return result;}

/** Build the variables visible to a control: inherited scope, defaults, own values, then matching `requires` rules. */
export function applyVariables(scope,obj,{globals={},trace=[],path=[]}={}){
 // Most controls set no variables. They share the scope around them.
 const own=obj?Object.keys(obj).filter(key=>key.charCodeAt(0)===36):[];
 if(!own.length&&!obj?.variables)return scope;
 const result=Object.create(scope);
 const assign=(key,value)=>{
  value=passThrough(value,key,key in result?result[key]:globals[key]);
  // Resolve against values already in scope; a later definition in the template must not change what was passed in.
  if(typeof value==='string'&&value.startsWith('$')&&value in result)value=result[value];
  if(value===undefined)return;
  result[key]=value;
 };
 for(const key of own)if(key.endsWith('|default')&&!(key.slice(0,-8) in result))assign(key.slice(0,-8),obj[key]);
 for(const key of own)if(!key.endsWith('|default'))assign(key,obj[key]);
 for(const [index,rule]of ruleList(obj?.variables).entries()){
  if(!record(rule))continue;
  const evaluated=rule.requires===undefined?{value:true}:typeof rule.requires==='boolean'?{value:rule.requires}:evaluate(String(rule.requires),result,globals);
  trace.push({path:[...path,'variables',index],requires:rule.requires,...evaluated});
  if(evaluated.value&&!evaluated.error)for(const [key,value]of Object.entries(rule))if(key.startsWith('$'))assign(key.replace(/\|default$/,''),value);
 }
 return result;
}

/** Evaluate an expression, following variables that contain other variables or expressions. */
export function evaluate(source,scope,globals={},seen=new Set()){
 const context={};
 for(const [key]of source.matchAll(/\$[\w]+/g)){
  if(Object.hasOwn(context,key))continue;
  try{
   const value=dereference(key,scope,globals,seen);
   if(value!==key)context[key]=value;
  }catch(error){return {error:error.message};}
 }
 if(/^\$\w+$/.test(source)&&Object.hasOwn(context,source))return {value:context[source]};
 for(const [key,value]of bindingsOf(scope))context[key]=value;
 return expression(source,context);
}

/** Replace variables in any value. Unknown variables stay as written so they can be reported. */
export function dereference(value,scope,globals={},seen=new Set(),deep=true){
 if(typeof value==='string'){
  if(value.startsWith('$')){
   const known=value in scope?scope:Object.hasOwn(globals,value)?globals:null;
   if(!known)return value;
   if(seen.has(value))throw Error('变量循环：'+value);
   return dereference(known[value],scope,globals,new Set([...seen,value]),deep);
  }
  // Expressions that only use variables have a fixed value. Those with #bindings wait for runtime.
  if(value.startsWith('(')&&!value.includes('#')&&/\$|\b(?:not|and|or)\b/.test(value)){
   const result=evaluate(value,scope,globals,seen);
   if(!result.error)return result.value;
   if(result.error.startsWith('变量循环'))throw Error(result.error);
  }
  return value;
 }
 if(deep&&Array.isArray(value))return value.map(item=>dereference(item,scope,globals,seen));
 if(deep&&record(value))return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,dereference(item,scope,globals,seen)]));
 return value;
}
