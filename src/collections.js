import {runtimeObject} from './bindings.js';
import {simulationVariables} from './conditional-variables.js';
const buttonCache=new WeakMap();
import {resolveTemplate} from './resolver.js';
function normalizeButtons(simulation={},form){const source=simulation.formButtons??form?.fields.filter(f=>f.kind==='button').map(f=>({text:f.dynamic?'[动态内容]':f.text,texture:f.texture||''}))??[];if(!Array.isArray(source))throw Error('formButtons 必须是数组');if(source.length>500)throw Error('第一版按钮集合最多支持 500 项');return source.map((v,i)=>{if(typeof v==='string')return {text:v,texture:'',index:i};if(!v||typeof v!=='object'||Array.isArray(v)||typeof v.text!=='string')throw Error('第 '+i+' 个按钮需要 text 字符串');return {...v,text:v.text,texture:typeof v.texture==='string'?v.texture:'',index:i}})}
const hudFactories={
 hud_title_text_factory:sim=>sim.title||sim.subtitle?{id:'hud_title_text',variables:{$title_text:sim.title||'',$subtitle_text:sim.subtitle||''}}:null,
 hud_actionbar_text_factory:sim=>sim.actionbar?{id:'hud_actionbar_text',variables:{$actionbar_text:sim.actionbar}}:null
};
// Rows for any other collection: simulation.collections = {name: [{"#label": "First"}, ...]}.
// Lists whose size the game decides.
const gridDefaults={'#hotbar_grid_dimensions':[9,1]};
// The nine hotbar slots are painted by the game, from these pictures.
const hotbarSlots=()=>Array.from({length:9},(_,i)=>({['slot_'+i]:{type:'image',texture:'textures/ui/hotbar_'+i,size:[20,22],offset:[20*i,0],anchor_from:'top_left',anchor_to:'top_left',_generated:true}}));
// The game fills a script's input form with one row per field. Without data, one row of each common kind stands in.
const sampleRows={
 custom_form:[
  {control_id:'label','#custom_text':'示例文字'},{control_id:'toggle','#custom_text':'示例开关','#custom_toggle_enabled':true},
  {control_id:'slider','#custom_slider_text':'示例滑块','#custom_slider_value':.5,'#custom_slider_enabled':true},
  {control_id:'dropdown','#custom_text':'示例下拉框','#dropdown_option_text':'选项一'},
  {control_id:'input','#custom_text':'示例输入框','#custom_placeholder_text':'在这里输入','#custom_input_text':'','#custom_input_enabled':true}
 ].map(row=>({'#custom_tooltip_text':'',...row})),
 custom_dropdown:['选项一','选项二','选项三'].map(text=>({'#custom_radio_text':text}))
};
function collectionItems(simulation,name){const items=simulation?.collections?.[name]??(Object.hasOwn(sampleRows,name)?sampleRows[name]:undefined);return Array.isArray(items)?items:undefined;}
const itemValues=item=>item&&typeof item==='object'?Object.fromEntries(Object.entries(item).map(([key,value])=>[key.startsWith('#')?key:'#'+key,value])):{};
// A pack can work the number of rows out itself: "#collection_length" from an expression, or a list of template names.
// Packs use it to put a whole page behind a title, as one row or none.
function computedRows(obj,simulation,form,scope){
 const bindings=Array.isArray(obj.bindings)?obj.bindings:[];if(!bindings.some(binding=>binding?.target_property_name==='#collection_length'&&binding.source_property_name!==undefined))return undefined;
 const chain=[];for(let at=scope;at;at=at.parent)chain.unshift(at.obj);
 const variables={};
 for(const item of chain)for(const [key,value]of Object.entries(item))if(key.startsWith('$')){if(!key.endsWith('|default'))variables[key]=value;else if(!Object.hasOwn(variables,key.slice(0,-8)))variables[key.slice(0,-8)]=value;}
 const {_own,_context}=runtimeObject({...Object.fromEntries(Object.entries(obj).filter(([key])=>key.startsWith('$'))),bindings,property_bag:obj.property_bag},form,simulation,variables);
 let value=_own['#collection_length'];if(typeof value==='string'&&Object.hasOwn(_context,value))value=_context[value];
 if(Array.isArray(value))return {ids:value.map(String)};
 const count=Math.floor(Number(value));return {count:count>0?count:0};
}
const lengthName=obj=>(Array.isArray(obj.bindings)?obj.bindings:[]).find(binding=>binding?.binding_name_override==='#collection_length')?.binding_name;
export function collectionLength(obj,simulation={}){
 const items=collectionItems(simulation,obj.collection_name);if(items)return items.length;
 const count=Number(simulation.bindings?.[lengthName(obj)]);return Number.isInteger(count)&&count>0?count:0;
}
export function collectionScope(obj,parent,simulation,form){const collection=obj.collection_name||parent?._collectionName;if(collection&&collection!=='form_buttons'){
 const context={...parent,_collectionName:collection},index=Number.isInteger(obj.collection_index)?obj.collection_index:parent?._containerIndex;
 if(index!==undefined&&['container_items','inventory_items','hotbar_items'].includes(collection)){
  const source=collection==='container_items'?simulation.containerItems:collection==='hotbar_items'?simulation.hotbarItems:simulation.inventoryItems;const item=source?.[index]||{};Object.assign(context,{_containerIndex:index,'#collection_index':index,'#item_name':item.name||'','#hover_text':item.name||'','#item_count':String(item.count||''),'#stack_count':String(item.count||''),'#item_id_aux':item.id??0,'#item_has_durability':false,'#is_durability_visible':false,'#is_empty':!(item.texture||item.typeId),'#stack_count_visible':Number(item.count)>1,...(collection==='hotbar_items'?{'#slot_selected':index===0}:{})});return {context,containerIndex:index,item};
 }
 const items=collectionItems(simulation,collection),at=Number.isInteger(obj.collection_index)?obj.collection_index:parent?._collectionName===collection?parent._itemIndex:undefined;
 if(at!==undefined)Object.assign(context,{_itemIndex:at,'#collection_index':at},itemValues(items?.[at]));else delete context._itemIndex;
 return {context};
}const buttons=formButtons(simulation,form),index=Number.isInteger(obj.collection_index)?obj.collection_index:parent?._collectionIndex;const context={...parent,_collectionName:collection||'form_buttons','#form_button_contents':buttons.length,'#form_button_length':buttons.length};if(index===undefined)return {context};const item=buttons[index];return {index,missing:!item,context:{...context,_collectionIndex:index,'#collection_index':index,'#form_button_text':item?.text||'','#form_button_texture':item?.texture||'','#button_id':item?.button_id??'button.form_button_click'}}}
// Collection factories use their data. A selected event factory can additionally
// show one read-only sample per template; this does not simulate game events.
export function instantiateCollections(data,files,file,simulation={},form,{rootName,previewFactory=false}={}){const buttons=formButtons(simulation,form),warnings=[],templates=new Map();let created=0,gridCreated=0;function template(ref,extra){
 const key=extra?ref+JSON.stringify(extra):ref;if(templates.has(key))return templates.get(key);
 const result=resolveTemplate(files,file,ref,simulation.containerTitle!==undefined||extra?{conditional:true,context:{...simulationVariables(simulation),...extra}}:{});
 if(result){
  const mark=(obj,path)=>{const out={...obj,_definitionFile:result.origins.get(JSON.stringify(path))?.file||result.file};if(Array.isArray(obj.controls))out.controls=obj.controls.map((entry,i)=>entry&&typeof entry==='object'&&!Array.isArray(entry)?Object.fromEntries(Object.entries(entry).map(([key,child])=>[key,child&&typeof child==='object'&&!Array.isArray(child)?mark(child,[...path,'controls',i,key]):child])):entry);return out;};
  result.obj=mark(result.obj,[result.name]);
 }
 templates.set(key,result);return result;
}
function copy(v,generated=false,depth=0,isRoot=false,scope=null){if(depth>64){warnings.push('集合模板嵌套过深');return {}}if(Array.isArray(v))return v.map(x=>copy(x,generated,depth+1,false,scope));if(!v||typeof v!=='object')return v;const inner={obj:v,parent:scope};const dimensions=v.type==='grid'&&(simulation.bindings?.[v.grid_dimension_binding]??gridDefaults[v.grid_dimension_binding]);if(Array.isArray(dimensions))v={...v,grid_dimensions:dimensions};const out={...v};if(generated)out._generated=true;if(v.type==='custom'&&v.renderer==='hotbar_slots_renderer'&&!v.controls?.length)out.controls=hotbarSlots();if(Array.isArray(v.controls))out.controls=v.controls.map(entry=>entry&&typeof entry==='object'&&!Array.isArray(entry)?Object.fromEntries(Object.entries(entry).map(([k,x])=>[k,copy(x,generated,depth+1,false,inner)])):entry);if(v.type==='grid'&&Array.isArray(v.grid_dimensions)&&v.grid_dimensions.length===2){
 const [cols,rows]=v.grid_dimensions.map(Number);
 if(Number.isInteger(cols)&&Number.isInteger(rows)&&cols>0&&rows>0){
  const count=Math.min(cols*rows,1024);if(count<cols*rows)warnings.push('网格预览最多生成 1024 格');
  const target=template(v.grid_item_template),base=target?.obj||{type:'panel'};out.controls=[...(out.controls||[])];
  for(let index=0;index<count;index++){
   const item=copy({...base,type:base.type||'panel',size:base.size||['100%','100%'],collection_name:v.collection_name||base.collection_name||base.$item_collection_name||'container_items',collection_index:index,grid_position:[index%cols,Math.floor(index/cols)],_containerSlot:true,_templateFile:target?.file},true,depth+1,false,inner);
   out.controls.push({['slot_'+index]:item});gridCreated++;
  }
 }
}
const computed=v.factory?computedRows(v,simulation,form,scope):undefined;
const buttonRef=v.collection_name==='form_buttons'&&(v.factory?.control_ids?.button||v.factory?.control_name);
if(buttonRef){const target=template(buttonRef),base=target?.obj;if(!base)warnings.push('未找到按钮工厂模板：'+buttonRef);else{out.controls=[...(out.controls||[])];for(const item of computed?.count===undefined?buttons:buttons.slice(0,computed.count)){if(created>=500){warnings.push('集合实例数量达到 500 上限');break}created++;out.controls.push({['button_'+item.index]:copy({...base,_templateFile:target.file,collection_index:item.index},true,depth+1,false,inner)})}}}const messages=Array.isArray(simulation.chatMessages)&&v.factory?.name==='chat_item_factory'?simulation.chatMessages.slice(-32):undefined;
// While a title or an action bar message is showing, the game puts one copy of these HUD templates on screen.
const hud=typeof v.factory?.name==='string'&&Object.hasOwn(hudFactories,v.factory.name)?hudFactories[v.factory.name](simulation):null,hudRef=hud&&v.factory.control_ids?.[hud.id];
// Any other list: one control per row, once its data or its length is known.
const rows=messages||!v.factory||v.collection_name==='form_buttons'?0:computed?computed.ids?.length??computed.count:v.collection_name?collectionLength(v,simulation):0;
if(typeof hudRef==='string'){
 const target=template(hudRef,hud.variables);
 if(target)out.controls=[...(out.controls||[]),{[hudRef.split('@')[0]||hud.id]:copy({...target.obj,_templateFile:target.file},true,depth+1)}];else warnings.push('未找到 HUD 文字模板：'+hudRef);
}else if(rows&&typeof hudRef!=='string'){
 const ids=v.factory.control_ids&&typeof v.factory.control_ids==='object'?v.factory.control_ids:{},items=collectionItems(simulation,v.collection_name);out.controls=[...(out.controls||[])];
 for(let index=0;index<rows;index++){
  if(created>=500){warnings.push('集合实例数量达到 500 上限');break;}
  const id=computed?.ids?.[index]??items?.[index]?.control_id,ref=Object.hasOwn(ids,id??'')?ids[id]:v.factory.control_name||Object.values(ids)[0],target=typeof ref==='string'&&template(ref);
  if(!target){warnings.push('未找到列表模板：'+ref);break;}
  created++;out.controls.push({[ref.split('@')[0]||target.name]:copy({...target.obj,_templateFile:target.file,...(v.collection_name?{collection_index:index}:{})},true,depth+1,false,inner)});
 }
}else if(((isRoot&&rootName&&previewFactory)||messages)&&v.factory?.control_ids&&v.collection_name!=='form_buttons'){
 const entries=Object.entries(v.factory.control_ids);out.controls=[...(out.controls||[])];
 if(entries.length>8)warnings.push('事件工厂只预览前 8 个模板样本');
 for(const [id,ref]of entries.slice(0,8)){
  const target=template(ref);
  if(!target){warnings.push('未找到事件工厂模板：'+ref);continue;}
  if(messages){for(const [index,message]of messages.entries())out.controls.push({['event_'+id+'_'+(message.id??index)]:copy({...target.obj,_templateFile:target.file,_eventContext:{'#text':String(message.text??'')},_eventTick:Number(message.tick)||0},true,depth+1)});}
  else out.controls.push({['preview_'+id]:copy({...target.obj,_templateFile:target.file,_factoryPreview:true},true,depth+1)});
 }
}

return out;}return {data:Object.fromEntries(Object.entries(data||{}).map(([k,v])=>[k,!rootName||k===rootName?copy(v,false,0,true):v])),created,gridCreated,warnings};}

export function formButtons(simulation={},form){let entries=buttonCache.get(simulation);if(!entries){entries=new Map();buttonCache.set(simulation,entries)}if(!entries.has(form))entries.set(form,normalizeButtons(simulation,form));return entries.get(form)}
