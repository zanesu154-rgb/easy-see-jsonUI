import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nodes} from '../src/core.js';
import {layoutScene} from '../src/layout.js';
import {runtimeObject} from '../src/bindings.js';
import {resolveProject} from '../src/resolver.js';

const when=(name,type)=>({type:'panel',bindings:[type==='view'?{binding_type:'view',source_property_name:name,target_property_name:'#visible'}:{binding_name:name,binding_name_override:'#visible'}]});
const shown=(controls,simulation)=>{const ns=nodes({main:{type:'panel',size:[100,100],controls}}),scene=layoutScene(ns,'["main"]',{width:100,height:100,mode:'preview',simulation});return ns.filter(n=>n.parent&&scene.rects.has(n.id)).map(n=>n.name);};
const pack=objects=>new Map([['RP/ui/t.json',new TextEncoder().encode(JSON.stringify({namespace:'t',...objects}))]]);

test('branches of a vanilla screen that exclude each other follow an ordinary moment in the game',()=>{
 const controls=[{desktop:when('#hud_visible_centered')},{touch:when('#hud_visible_centered_touch')},{pad:when('#gamepad_helper_visible')},{keys:when('(not #gamepad_helper_visible)')}];
 assert.deepEqual(shown(controls),['desktop','keys']);assert.deepEqual(shown(controls,{touch:true}),['touch','keys']);
 assert.deepEqual(shown(controls,{bindings:{'#gamepad_helper_visible':true}}),['desktop','pad']);
});
test('for unknown names only one of two opposite branches shows, and the first of several choices',()=>{
 assert.deepEqual(shown([{yes:when('#someone_elses_flag')},{no:when('(not #someone_elses_flag)')}]),['no']);
 assert.deepEqual(shown([{a:when('(#mode = 2)','view')},{b:when('(#mode = 3)','view')},{c:when("(#kind = 'x')")}]),['a','c']);
 assert.deepEqual(shown([{alone:when('#someone_elses_flag')}]),['alone']);
});
test('a value the pack or the simulation gives always wins, and assumed ones are marked',()=>{
 const bag={type:'panel',property_bag:{'#viewing':false},bindings:[{binding_type:'view',source_property_name:'#viewing',target_property_name:'#visible'}]};assert.equal(runtimeObject(bag).visible,false);
 assert.equal(runtimeObject(when('#viewing'))._trace[0].assumed,true);assert.equal(runtimeObject(when('#viewing'),null,{bindings:{'#viewing':false}})._trace[0].assumed,undefined);
 assert.equal(runtimeObject(when('(not #custom_thing_enabled)')).visible,false);
});
test('in a binding, a variable holding a binding name stands for that binding',()=>{
 const files=pack({tip:{type:'panel',ignored:"($tip = '')",bindings:[{binding_name:"(not ($tip = ''))",binding_name_override:'#visible'}]},main:{type:'panel','$tip':'#tip_text',controls:[{'tip@t.tip':{}}]}});
 const obj=resolveProject(files,'RP/ui/t.json').data.main.controls[0]['tip@t.tip'];
 assert.equal(obj.ignored,false);assert.equal(obj.bindings[0].binding_name,"(not (#tip_text = ''))");
 assert.equal(runtimeObject(obj,null,{bindings:{'#tip_text':''}},{$tip:'#tip_text'}).visible,false);assert.equal(runtimeObject({bindings:[{binding_name:false,binding_name_override:'#visible'}]}).visible,false);
});
test('a default written at the control replaces an outer default, one from its template does not',()=>{
 const files=pack({text:{type:'label','$gap|default':[9,9],offset:'$gap'},main:{type:'panel','$gap|default':[0,0],controls:[
  {row:{type:'panel','$gap|default':[34,3],controls:[{'own@t.text':{}}]}},{'passed@t.text':{}}]},given:{type:'panel',$gap:[5,5],controls:[{row:{type:'panel','$gap|default':[34,3],controls:[{'own@t.text':{}}]}}]}});
 const {main,given}=resolveProject(files,'RP/ui/t.json').data;
 assert.deepEqual(main.controls[0].row.controls[0]['own@t.text'].offset,[34,3]);assert.deepEqual(main.controls[1]['passed@t.text'].offset,[0,0]);
 assert.deepEqual(given.controls[0].row.controls[0]['own@t.text'].offset,[5,5]);
});
