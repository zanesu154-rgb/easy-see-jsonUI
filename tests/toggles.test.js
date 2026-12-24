import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nodes} from '../src/core.js';
import {layoutScene} from '../src/layout.js';
import {presentScene} from '../src/scene-presentation.js';
import {toggleControlVisible} from '../src/toggles.js';

const STATES=['unchecked','checked','unchecked_hover','checked_hover'];
const toggle=(extra={})=>({type:'toggle',size:[16,16],...Object.fromEntries(STATES.map(key=>[key+'_control',key])),controls:STATES.map(key=>({[key]:{type:'panel',controls:[{[key+'_text']:{type:'label',text:key}}]}})),...extra});
const radio=(index,extra={})=>toggle({radio_toggle_group:true,toggle_name:'tabs',toggle_group_forced_index:index,toggle_group_default_selected:0,...extra});
const waits=(name,expression='#toggle_state')=>[{binding_type:'view',source_control_name:name,source_property_name:expression,target_property_name:'#visible'}];
const render=(controls,{choices,states=new Map()}={})=>{
 const ns=nodes({main:{type:'panel',size:[200,100],controls}}),scene=layoutScene(ns,'["main"]',{width:200,height:100,mode:'preview',toggleChoices:choices}),shown=presentScene(ns,scene,new Map([...states].map(([name,state])=>[ns.find(n=>n.name===name).id,state])));
 return {scene,ns,texts:ns.filter(n=>n.obj.type==='label'&&shown.get(n.id)?.visible).map(n=>n.obj.text)};
};
const click=(result,name,choices)=>choices.set(...result.scene.toggles.clicks.get(result.ns.find(n=>n.name===name).id));

test('a toggle paints one state, and its hover text only while the pointer is on it',()=>{
 const controls=[{switch:toggle()}];
 assert.deepEqual(render(controls).texts,['unchecked']);
 assert.deepEqual(render(controls,{states:new Map([['switch','hover']])}).texts,['unchecked_hover']);
 const choices=new Map();click(render(controls),'switch',choices);
 assert.deepEqual(render(controls,{choices}).texts,['checked']);
 assert.deepEqual(render(controls,{choices,states:new Map([['switch','pressed']])}).texts,['checked_hover']);
 assert.deepEqual(render([{switch:toggle({toggle_default_state:true})}]).texts,['checked']);
});

test('states a toggle does not define fall back, and other children always show',()=>{
 const plain={checked_control:'on',unchecked_control:'off',checked_locked_control:'locked'};
 assert.equal(toggleControlVisible(plain,'off','hover',false),true);assert.equal(toggleControlVisible(plain,'on','hover',false),false);
 assert.equal(toggleControlVisible(plain,'label','default',false),true);
 assert.equal(toggleControlVisible({...plain,enabled:false},'locked','hover',true),true);assert.equal(toggleControlVisible({...plain,enabled:false},'off','default',false),true);
});

test('radio toggles share one selection and panels follow the toggle they name',()=>{
 const controls=[{'first':radio(0)},{'second':radio(1)},{panel:{type:'panel',bindings:waits('second'),controls:[{open:{type:'label',text:'panel'}},{'second':radio(0)}]}},{other:{type:'label',text:'closed',bindings:waits('second','(not #toggle_state)')}}];
 const before=render(controls);assert.deepEqual(before.texts,['checked','unchecked','closed']);
 const choices=new Map();click(before,'second',choices);const after=render(controls,{choices});
 assert.deepEqual(after.texts,['unchecked','checked','panel','unchecked']);
 click(after,'first',choices);assert.deepEqual(render(controls,{choices}).texts,before.texts);
});

test('a toggle named by a variable is found under its real name',()=>{
 const controls=[{holder:{type:'panel','$control':'real_name',controls:[{'$control@common.toggle':toggle({toggle_default_state:true})}]}},{panel:{type:'label',text:'open',bindings:waits('real_name')}}];
 assert.deepEqual(render(controls).texts,['checked','open']);
});
