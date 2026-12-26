export const baseName=name=>typeof name==='string'?name.split('@')[0]:'';
const STATES=['unchecked','checked','unchecked_hover','checked_hover','unchecked_locked','checked_locked','unchecked_locked_hover','checked_locked_hover'];

// A toggle holds one child per state and shows exactly one of them.
export function toggleControlVisible(toggle,childName,state='default',checked=false){
 const child=baseName(childName),name=key=>baseName(toggle[key+'_control']);
 if(!child||!STATES.some(key=>name(key)===child))return true;
 const base=checked?'checked':'unchecked',locked=toggle.enabled===false?base+'_locked':'',hovered=state!=='default';
 const order=locked?[hovered&&locked+'_hover',locked,base]:[hovered&&base+'_hover',base];
 return child===order.filter(Boolean).map(name).find(Boolean);
}

// "$toggle_name@common.toggle" takes its real name from a variable set here or further out.
export function controlName(node){
 const name=baseName(node.name);if(!name.startsWith('$'))return name;
 // A default only counts where nothing further out sets the variable.
 for(const key of [name,name+'|default'])for(let n=node;n;n=n.parent)if(typeof n.obj?.[key]==='string')return baseName(n.obj[key]);
 return name;
}

// Which row of repeated lists a control sits in, outermost first. Rows of one list keep separate values.
export function rowOf(node,skipLast=false){
 const rows=[];for(let n=node;n;n=n.parent)if(Number.isInteger(n.obj?.collection_index))rows.unshift(n.obj.collection_index);
 if(skipLast)rows.pop();return rows.map(row=>'#'+row).join('');
}

// On/off state of every toggle in one screen. Toggles of a radio group share the selected index,
// also when the group is repeated in several panels. `choices` holds what the viewer clicked.
export function toggleStates(ns,choices=new Map()){
 const checked=new Map(),named=new Map(),groups=new Map(),clicks=new Map(),dropdowns=[];
 for(const n of ns){
  const obj=n.obj;if(obj?.type!=='toggle'&&obj?.type!=='dropdown')continue;
  const name=controlName(n);if(!named.has(name))named.set(name,[]);named.get(name).push(n);
  if(obj.type==='toggle'&&obj.radio_toggle_group===true&&typeof obj.toggle_name==='string'){
   // The options are often rows of a list themselves; that last row number tells them apart, not their groups.
   const group=obj.toggle_name+rowOf(n,true);
   if(!groups.has(group))groups.set(group,[]);
   const list=groups.get(group),forced=Number(obj.toggle_group_forced_index);
   list.push({n,index:Number.isInteger(forced)&&forced>=0?forced:list.length});
  }else{
   // Controls with one name are copies of the same switch, for example in two layouts.
   const key='toggle:'+(obj.toggle_name||name)+rowOf(n),value=choices.has(key)?choices.get(key):obj.toggle_default_state===true;
   checked.set(n.id,value);clicks.set(n.id,[key,!value]);
   if(obj.type==='dropdown')dropdowns.push({id:n.id,key,open:value,content:ns.find(other=>other.parent===n.parent&&controlName(other)===baseName(obj.dropdown_content_control))});
  }
 }
 for(const [name,list]of groups){
  const key='group:'+name,start=list.find(({n})=>n.obj.toggle_default_state===true)?.index??Number(list[0].n.obj.toggle_group_default_selected??0);
  const selected=choices.has(key)?choices.get(key):start;
  for(const {n,index}of list){checked.set(n.id,index===selected);clicks.set(n.id,[key,index]);}
 }
 const shared=(a,b)=>{let i=0;while(i<a.length&&a[i]===b[i])i++;return i;};
 return {checked,clicks,dropdowns,
  // Values a view binding reads from the toggle named by source_control_name. The closest one wins, the first of
  // equals; copies inside the control itself come last, since a panel usually waits for the switch beside it.
  source(node,name){
   const list=named.get(baseName(name));if(!list)return undefined;
   const rank=n=>{const depth=shared(n.path,node.path);return depth===node.path.length&&n!==node?-1:depth;};
   const nearest=list.reduce((best,item)=>rank(item)>rank(best)?item:best);return {'#toggle_state':checked.get(nearest.id)};
  }
 };
}
