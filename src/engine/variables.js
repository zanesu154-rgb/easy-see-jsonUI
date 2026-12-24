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

/** Build the variables visible to a control: inherited scope, defaults, own values, then matching `requires` rules. */
export function applyVariables(scope,obj,{globals={},trace=[],path=[]}={}){
 // Most controls set no variables. Large packs carry hundreds in scope, so share it instead of copying.
 const entries=Object.entries(obj||{}).filter(([key])=>key.startsWith('$'));
 if(!entries.length&&!obj?.variables)return scope;
 const result={...scope};
 const assign=(key,value)=>{
  value=passThrough(value,key,Object.hasOwn(result,key)?result[key]:globals[key]);
  // Resolve against values already in scope; a later definition in the template must not change what was passed in.
  if(typeof value==='string'&&value.startsWith('$')&&Object.hasOwn(result,value))value=result[value];
  if(value===undefined)return;
  result[key]=value;
 };
 for(const [key,value]of entries)if(key.endsWith('|default')&&!Object.hasOwn(result,key.slice(0,-8)))assign(key.slice(0,-8),value);
 for(const [key,value]of entries)if(!key.endsWith('|default'))assign(key,value);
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
 for(const key of Object.keys(scope))if(key.startsWith('#'))context[key]=scope[key];
 return expression(source,context);
}

/** Replace variables in any value. Unknown variables stay as written so they can be reported. */
export function dereference(value,scope,globals={},seen=new Set(),deep=true){
 if(typeof value==='string'){
  if(value.startsWith('$')){
   const known=Object.hasOwn(scope,value)?scope:Object.hasOwn(globals,value)?globals:null;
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
