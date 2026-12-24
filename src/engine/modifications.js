import {record} from './documents.js';

const controlName=key=>key.split('@')[0];
const list=value=>Array.isArray(value)?value:value===undefined?[]:[value];
export const OPERATIONS=new Set(['insert_front','insert_back','insert_before','insert_after','move_front','move_back','move_before','move_after','swap','replace','remove']);

// `items` wraps each array element as {value,...source}; controls match by name, other arrays by properties.
function matches(item,selector){
 if(typeof selector==='string')return record(item.value)&&Object.keys(item.value).some(key=>controlName(key)===controlName(selector));
 if(!record(selector))return false;
 if(typeof selector.control_name==='string')return matches(item,selector.control_name);
 const entries=Object.entries(selector);
 return record(item.value)&&entries.length>0&&entries.every(([key,value])=>JSON.stringify(item.value[key])===JSON.stringify(value));
}

export function applyModification(items,mod,wrap){
 const operation=mod.operation,anchor=mod.control_name??mod.where,result=[...items];
 const find=selector=>result.findIndex(item=>matches(item,selector));
 const fail=reason=>({items,error:reason});
 if(!OPERATIONS.has(operation))return fail('未知的 modifications 操作：'+operation);
 const added=()=>list(mod.value).map((value,index)=>wrap(value,Array.isArray(mod.value)?['value',index]:['value']));
 if(operation==='insert_front')return {items:[...added(),...result]};
 if(operation==='insert_back')return {items:[...result,...added()]};
 if(operation==='move_front'||operation==='move_back'){
  const selectors=anchor!==undefined?[anchor]:list(mod.value),moved=[];
  for(const selector of selectors){
   // move_* may name a control either as text or as an entry such as {"foo": {}}.
   let index=find(selector);
   if(index<0&&record(selector)&&Object.keys(selector).length===1)index=find(Object.keys(selector)[0]);
   if(index<0)return fail(operation+' 找不到目标：'+JSON.stringify(selector));
   moved.push(...result.splice(index,1));
  }
  return {items:operation==='move_front'?[...moved,...result]:[...result,...moved]};
 }
 const at=find(anchor);
 if(at<0)return fail(operation+' 找不到目标：'+JSON.stringify(anchor));
 if(operation==='insert_before'){result.splice(at,0,...added());return {items:result};}
 if(operation==='insert_after'){result.splice(at+1,0,...added());return {items:result};}
 if(operation==='replace'){result.splice(at,1,...added());return {items:result};}
 if(operation==='remove'){result.splice(at,1);return {items:result};}
 const other=find(mod.target);
 if(other<0)return fail(operation+' 找不到 target：'+JSON.stringify(mod.target));
 if(operation==='swap'){[result[at],result[other]]=[result[other],result[at]];return {items:result};}
 const anchorItem=result[at],[moved]=result.splice(other,1);
 const position=result.indexOf(anchorItem);
 if(position<0)return fail(operation+' 的目标与自身相同');
 result.splice(operation==='move_before'?position:position+1,0,moved);
 return {items:result};
}
