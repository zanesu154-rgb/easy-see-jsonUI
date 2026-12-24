import {baseName,controlName} from './toggles.js';

// Controls by name, for bindings that read "source_control_name". Built only when a screen asks for one.
export function controlFinder(ns){
 let named;
 const shared=(a,b)=>{let i=0;while(i<a.length&&a[i]===b[i])i++;return i;};
 return (node,name,siblingsOnly=false)=>{
  if(!named){named=new Map();for(const n of ns){const key=controlName(n);if(!named.has(key))named.set(key,[]);named.get(key).push(n);}}
  const list=(named.get(baseName(name))||[]).filter(n=>n!==node);
  // With "resolve_sibling_scope" a parent of that name goes first, then the siblings.
  if(siblingsOnly){for(let p=node.parent;p;p=p.parent)if(list.includes(p))return p;return list.find(n=>n.parent===node.parent);}
  let best,depth=-1;for(const n of list){const value=shared(n.path,node.path);if(value>depth){best=n;depth=value;}}
  return best;
 };
}

// Evaluates each control once, in whatever order the bindings need: a control may read one that comes later,
// sits inside a hidden panel, or is its own child. Controls that wait for each other see no value.
export function lazyRuntime(ns,compute){
 const done=new Map(),partial=new Map(),pending=new Map();
 const contextOf=n=>n?pending.get(n.id)??evaluate(n)?._context??{}:{};
 function evaluate(n){
  const known=done.get(n.id)||partial.get(n.id);if(known)return known;
  if(pending.has(n.id))return undefined;
  const parent=contextOf(n.parent);
  // The parent may have needed this very control.
  const again=done.get(n.id)||partial.get(n.id);if(again)return again;
  const provisional=pending.size>0;pending.set(n.id,parent);
  let result;try{result=compute(n,parent);}finally{pending.delete(n.id);}
  // While another control is still being worked out, results may rest on its unfinished values.
  if(provisional)partial.set(n.id,result);else{partial.clear();done.set(n.id,result);}
  return result;
 }
 return evaluate;
}
