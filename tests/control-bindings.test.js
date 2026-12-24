import {runtimeObject} from '../src/bindings.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nodes} from '../src/core.js';
import {layoutScene} from '../src/layout.js';
import {presentScene,spriteClip} from '../src/scene-presentation.js';
import {instantiateCollections} from '../src/collections.js';
import {resolveProject} from '../src/resolver.js';
import {animateScene,compileAnimations,restingOffsets} from '../src/animations.js';
import {validateSimulation} from '../src/presets.js';

const view=(source,expression,target='#visible',extra={})=>({binding_type:'view',source_control_name:source,source_property_name:expression,target_property_name:target,...extra});
const render=(controls,simulation={},extra={})=>{
 const ns=nodes({main:{type:'panel',size:[200,100],controls,...extra}}),scene=layoutScene(ns,'["main"]',{width:200,height:100,mode:'preview',simulation});
 const of=name=>ns.filter(n=>n.name===name).map(n=>scene.runtime.get(n.id));return {ns,scene,get:name=>of(name)[0],of};
};

test('a binding reads another control, before or after it in the file',()=>{
 const source={source:{type:'label',text:'#title',property_bag:{'#title':'你好'}}},reader={reader:{type:'label',text:'#copy',bindings:[view('source','#title','#copy')]}};
 assert.equal(render([source,reader]).get('reader').text,'你好');assert.equal(render([reader,source]).get('reader').text,'你好');
});
test('values pass through several controls, and controls that wait for each other stay as written',()=>{
 const chain=render([{c:{type:'panel',bindings:[view('b','#b','#visible')]}},{b:{type:'panel',bindings:[view('a','(not #a)','#b')]}},{a:{type:'panel',property_bag:{'#a':true}}}]);
 assert.equal(chain.get('c').visible,false);
 const loop=render([{a:{type:'panel',bindings:[view('b','#b','#a')]}},{b:{type:'panel',bindings:[view('a','#a','#b')]}}]);
 assert.notEqual(loop.get('a').visible,false);assert.ok(loop.get('a')._trace.some(entry=>entry.error));
});
test('a panel can follow its own child, and a control inside a hidden panel',()=>{
 const child=render([{box:{type:'panel',bindings:[view('inner','#on')],controls:[{inner:{type:'panel',property_bag:{'#on':false}}}]}}]);
 assert.equal(child.get('box').visible,false);
 const hidden=render([{store:{type:'panel',visible:false,controls:[{value:{type:'panel',property_bag:{'#n':3}}}]}},{reader:{type:'panel',bindings:[view('value','(#n = 4)')]}}]);
 assert.equal(hidden.get('reader').visible,false);
});
test('sibling scope reads the copy beside the control, and visibility itself can be read',()=>{
 const row=(on)=>({type:'panel',controls:[{flag:{type:'image',visible:on}},{mark:{type:'panel',bindings:[view('flag','(not #visible)','#visible',{resolve_sibling_scope:true})]}}]});
 assert.deepEqual(render([{one:row(true)},{two:row(false)}]).of('mark').map(o=>o.visible),[false,true]);
});
test('a property bag gives starting values that simulation data replaces',()=>{
 const controls=[{box:{type:'button',property_bag:{'#visible':false,'#enabled':false}}}];
 assert.equal(render(controls).get('box').visible,false);assert.equal(render(controls).get('box').enabled,false);
 assert.equal(render(controls,{bindings:{'#visible':true}}).get('box').visible,true);
});
test('a list factory makes one control per row and each row reads its own data',()=>{
 const files=new Map([['RP/manifest.json',new TextEncoder().encode('{}')],['RP/ui/a.json',new TextEncoder().encode(JSON.stringify({namespace:'a',row:{type:'label',text:'#label',size:[50,10],bindings:[{binding_name:'#label',binding_type:'collection'}]},
  main:{type:'stack_panel',size:[100,100],collection_name:'people',factory:{name:'people_factory',control_name:'person@a.row'},bindings:[{binding_name:'#people_count',binding_name_override:'#collection_length'}]}}))]]);
 const run=simulation=>{const resolved=resolveProject(files,'RP/ui/a.json'),ns=nodes(instantiateCollections(resolved.data,files,'RP/ui/a.json',simulation).data),scene=layoutScene(ns,'["main"]',{width:100,height:100,simulation});return ns.filter(n=>n.name==='person').map(n=>scene.runtime.get(n.id));};
 assert.deepEqual(run({collections:{people:[{'#label':'甲'},{label:'乙'},{'#label':'丙'}]}}).map(o=>o.text),['甲','乙','丙']);
 assert.equal(run({bindings:{'#people_count':3}}).length,3);assert.equal(run({}).length,0);
});
test('list data is validated',()=>{
 assert.doesNotThrow(()=>validateSimulation({collections:{people:[{label:'x'}]}}));
 for(const collections of [[],{people:{}},{people:['x']}])assert.throws(()=>validateSimulation({collections}),/collections/);
});
test('clip ratio cuts an image from the far side of its direction, not its children',()=>{
 const rect={x:10,y:20,w:100,h:40},cut=(clip_direction,clip_ratio=.25)=>{const r=spriteClip(rect,{type:'image',clip_ratio,clip_direction});return r&&[r.x,r.y,r.w,r.h];};
 assert.deepEqual(cut('left'),[10,20,75,40]);assert.deepEqual(cut('right'),[35,20,75,40]);assert.deepEqual(cut('down'),[10,30,100,30]);assert.deepEqual(cut('up'),[10,20,100,30]);assert.equal(cut('left',0),null);
 const {ns,scene}=render([{bar:{type:'image',size:[100,10],clip_direction:'left',bindings:[{binding_name:'#left',binding_name_override:'#clip_ratio'}],controls:[{text:{type:'label',text:'x'}}]}}],{bindings:{'#left':.5}});
 const shown=presentScene(ns,scene),clip=name=>shown.get(ns.find(n=>n.name===name).id).clip;
 assert.equal(clip('bar').w,50);assert.equal(clip('text'),null);
});

const pack=ui=>new Map([['RP/manifest.json',new TextEncoder().encode('{}')],['RP/ui/hud.json',new TextEncoder().encode(JSON.stringify({namespace:'hud',...ui}))]]);
const hud=(ui,simulation={})=>{
 const files=pack(ui),file='RP/ui/hud.json',ns=nodes(instantiateCollections({main:resolveProject(files,file).data.main},files,file,simulation).data),scene=layoutScene(ns,'["main"]',{width:200,height:100,mode:'preview',simulation,restingOffset:restingOffsets(files,file)});
 return {files,file,ns,scene,find:name=>ns.find(n=>n.name===name)};
};
test('HUD title and action bar templates appear only while their text is showing',()=>{
 const factory=(name,id)=>({type:'panel',size:['100%','100%'],factory:{name,control_ids:{[id]:id+'@hud.'+id}}});
 const ui={hud_title_text:{type:'label',text:'$title_text'},hud_actionbar_text:{type:'label',text:'$actionbar_text'},main:{type:'panel',controls:[{t:factory('hud_title_text_factory','hud_title_text')},{a:factory('hud_actionbar_text_factory','hud_actionbar_text')}]}};
 const none=hud(ui);assert.equal(none.find('hud_title_text'),undefined);
 const shown=hud(ui,{title:'标题'});assert.equal(shown.scene.runtime.get(shown.find('hud_title_text').id).text,'标题');assert.equal(shown.find('hud_actionbar_text'),undefined);
 const bar=hud(ui,{actionbar:'提示'});assert.equal(bar.scene.runtime.get(bar.find('hud_actionbar_text').id).text,'提示');
});
test('a control placed by an offset animation rests where the movement ends, and still plays from its start',()=>{
 const run=hud({slide:{anim_type:'offset',duration:1,from:[100,0],to:[10,20]},main:{type:'panel',controls:[{box:{type:'panel',size:[20,20],anchor_from:'top_left',anchor_to:'top_left',offset:'@hud.slide'}}]}}),id=run.find('box').id;
 const at=scene=>{const r=scene.rects.get(id);return [r.x,r.y];};assert.deepEqual(at(run.scene),[10,20]);
 const compiled=compileAnimations(run.files,run.file,run.ns,run.scene.runtime);assert.equal(compiled.tracks.length,1);
 assert.deepEqual(at(animateScene(run.ns,run.scene,compiled,0)),[100,0]);assert.deepEqual(at(animateScene(run.ns,run.scene,compiled,1)),[10,20]);
});

test('safe area margins stay closed on every screen, before any container title is simulated',()=>{
 const margin={type:'panel',bindings:[{binding_name:'#safezone_outer_left',binding_name_override:'#visible'}]};
 assert.equal(runtimeObject(margin,null,{}).visible,false);
 assert.equal(runtimeObject(margin,null,{bindings:{'#safezone_outer_left':true}}).visible,true);
});
