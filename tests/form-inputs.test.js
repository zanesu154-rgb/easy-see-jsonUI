import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nodes} from '../src/core.js';
import {layoutScene} from '../src/layout.js';
import {presentScene} from '../src/scene-presentation.js';
import {instantiateCollections} from '../src/collections.js';
import {sliderValue} from '../src/form-inputs.js';
import {buttonControlVisible} from '../src/button-states.js';

const draw=(controls,{inputs=new Map(),toggles=new Map(),states=new Map(),focused}={})=>{
 const ns=nodes({main:{type:'panel',size:[200,100],controls}}),scene=layoutScene(ns,'["main"]',{width:200,height:100,mode:'preview',inputChoices:inputs,toggleChoices:toggles,focusedInput:focused});
 const find=name=>ns.find(n=>n.name===name);
 return {scene,ns,find,rect:name=>scene.rects.get(find(name).id),runtime:name=>scene.runtime.get(find(name).id),key:name=>scene.inputs.keys.get(find(name).id),
  shown:name=>Boolean(presentScene(ns,scene,new Map([...states].map(([key,state])=>[find(key).id,state]))).get(find(name).id)?.visible)};
};
const slider=(extra={})=>({bar:{type:'slider',size:[100,10],slider_name:'volume',slider_box_control:'box',default_control:'plain',hover_control:'lit',progress_control:'fill',progress_hover_control:'fill_lit',property_bag:{'#slider_steps':1,'#slider_value':0},...extra,controls:[
 {box:{type:'slider_box',size:[10,16],default_control:'knob',hover_control:'knob_lit',indent_control:'knob_down',controls:['knob','knob_lit','knob_down'].map(name=>({[name]:{type:'image'}}))}},
 {plain:{type:'image',controls:[{fill:{type:'image'}}]}},{lit:{type:'image',visible:false,controls:[{fill_lit:{type:'image'}}]}}]}});

test('a slider puts its knob and its filled part at the value',()=>{
 const start=draw([slider()]);assert.equal(start.rect('box').x+5,start.rect('bar').x);assert.equal(start.runtime('fill').clip_ratio,1);
 const inputs=new Map([[start.key('bar'),.25]]),moved=draw([slider()],{inputs});
 assert.equal(moved.rect('box').x+5,moved.rect('bar').x+25);assert.equal(moved.rect('knob').x,moved.rect('box').x);assert.equal(moved.runtime('fill').clip_ratio,.75);
});
test('a slider with steps snaps, and other controls can read its value',()=>{
 const steps={property_bag:{'#slider_steps':5,'#slider_value':2}},label={echo:{type:'label',text:'#t',bindings:[{binding_type:'view',source_control_name:'bar',source_property_name:"('v' + #slider_value)",target_property_name:'#t'}]}};
 const result=draw([slider(steps),label]);assert.equal(result.runtime('echo').text,'v2');assert.equal(result.rect('box').x+5,result.rect('bar').x+50);
 assert.equal(sliderValue(result.runtime('bar'),.7),3);assert.equal(sliderValue(result.runtime('bar'),4),4);
 assert.equal(draw([slider(steps),label],{inputs:new Map([[result.key('bar'),4]])}).runtime('echo').text,'v4');
});
test('the hover look of a slider appears only under the pointer, the pressed look while it is held',()=>{
 const rest=draw([slider()]);assert.deepEqual(['plain','lit','knob','knob_lit','knob_down'].map(rest.shown),[true,false,true,false,false]);
 const held=draw([slider()],{states:new Map([['bar','hover'],['box','pressed']])});assert.deepEqual(['plain','lit','knob','knob_lit','knob_down'].map(held.shown),[false,true,false,false,true]);
});

const box=(extra={})=>({name_box:{type:'edit_box',size:[100,20],text_box_name:'#name_box',text_control:'typed',...extra,controls:[
 {typed:{type:'label',text:'#item_name',property_bag:{'#property_field':'#item_name'},bindings:[{binding_name:'#stored_name',binding_name_override:'#item_name'}]}},
 {hint:{type:'label',text:'Name',bindings:[{binding_type:'view',source_control_name:'typed',source_property_name:"(#item_name = '')",target_property_name:'#visible'}]}}]}});
test('a text box shows its placeholder until something is typed',()=>{
 const empty=draw([box()]);assert.equal(empty.shown('hint'),true);assert.equal(empty.runtime('typed').text,'');
 const key=empty.key('name_box'),filled=draw([box()],{inputs:new Map([[key,'铁砧']])});assert.equal(filled.shown('hint'),false);assert.equal(filled.runtime('typed').text,'铁砧');
 const typing=draw([box()],{inputs:new Map([[key,'铁砧']]),focused:key});assert.equal(typing.runtime('typed').text,'铁砧_');assert.equal(typing.scene.inputs.textOf(key,typing.scene.runtime),'铁砧');
});
test('text boxes that keep the standard name do not share their text',()=>{
 const result=draw([box({text_box_name:'#text_box_name'}),{other:{type:'edit_box',text_box_name:'#text_box_name'}}]);assert.notEqual(result.key('name_box'),result.key('other'));
});

const radio=index=>({['row'+index]:{type:'toggle',size:[80,10],toggle_name:'picked',radio_toggle_group:true,toggle_group_forced_index:index,checked_control:'on',unchecked_control:'off',controls:[{on:{type:'label',text:'Option '+index}},{off:{type:'label',text:'Option '+index}}]}});
const list=(extra={})=>[{area:{type:'panel',size:[100,100],controls:[{holder:{type:'panel',size:[80,20],anchor_from:'top_left',anchor_to:'top_left',...extra,controls:[
 {'$dropdown_name@x':{type:'dropdown',$dropdown_name:'sizes',size:['100%','100%'],dropdown_content_control:'choices',dropdown_area:'area',unchecked_control:'closed',checked_control:'open',controls:[{closed:{type:'panel',controls:[{caption:{type:'label',text:'#current_size'}}]}},{open:{type:'panel'}}]}},
 {choices:{type:'panel',size:['100%',40],anchor_from:'top_left',anchor_to:'top_left',bindings:[{binding_type:'view',source_control_name:"('si' + 'zes')",source_property_name:'#toggle_state',target_property_name:'#visible',resolve_sibling_scope:true}],controls:[radio(0),radio(1)]}}]}}]}}];
test('a dropdown opens its list below the button, or above it when there is no room',()=>{
 const closed=draw(list());assert.equal(closed.shown('choices'),false);
 const toggles=new Map([closed.scene.toggles.clicks.get(closed.find('$dropdown_name@x').id)]),open=draw(list(),{toggles});
 assert.equal(open.shown('choices'),true);assert.equal(open.rect('choices').y,open.rect('holder').y+20);assert.equal(open.shown('open'),true);
 const low=draw(list({anchor_from:'bottom_left',anchor_to:'bottom_left'}),{toggles});assert.equal(low.rect('choices').y,low.rect('holder').y-40);
});
test('the button of a closed dropdown names the picked entry',()=>{
 const first=draw(list());const toggles=new Map([first.scene.toggles.clicks.get(first.find('row1').id)]);
 assert.equal(draw(list(),{toggles}).runtime('caption').text,'Option 1');
});
test('rows of a list keep their own switches',()=>{
 const row=i=>({['row'+i]:{type:'panel',collection_name:'rows',collection_index:i,controls:[{['switch'+i]:{type:'toggle',toggle_name:'flag'}}]}}),first=draw([row(0),row(1)]);
 const next=draw([row(0),row(1)],{toggles:new Map([first.scene.toggles.clicks.get(first.find('switch0').id)])});
 assert.equal(next.scene.toggles.checked.get(next.find('switch0').id),true);assert.equal(next.scene.toggles.checked.get(next.find('switch1').id),false);
});
test('a locked look counts only for controls that are switched off and have one',()=>{
 const button={default_control:'default',locked_control:'locked',controls:[{'locked@x.y':{}},{default:{}}]};
 assert.equal(buttonControlVisible(button,'locked@x.y'),false);assert.equal(buttonControlVisible({...button,enabled:false},'locked@x.y'),true);assert.equal(buttonControlVisible({...button,enabled:false},'default'),false);
 assert.equal(buttonControlVisible({...button,enabled:false,controls:[{default:{}}]},'default'),true);
});
test('the hotbar has nine slots, the first one selected',()=>{
 const slot={type:'panel',size:[20,22],controls:[{mark:{type:'image',bindings:[{binding_name:'#slot_selected',binding_name_override:'#visible',binding_type:'collection'}]}}]};
 const data={bar:{type:'grid',collection_name:'hotbar_items',grid_dimension_binding:'#hotbar_grid_dimensions',grid_item_template:'hud.slot'}},files=new Map([['RP/ui/hud.json',new TextEncoder().encode(JSON.stringify({namespace:'hud',slot}))]]);
 const ns=nodes(instantiateCollections(data,files,'RP/ui/hud.json').data),scene=layoutScene(ns,'["bar"]',{width:640,height:360,mode:'preview'});
 assert.deepEqual([scene.rects.get('["bar"]').w,scene.rects.get('["bar"]').h],[180,22]);
 assert.deepEqual(ns.filter(n=>n.name==='mark'&&scene.rects.has(n.id)).map(n=>n.parent.name),['slot_0']);
});
