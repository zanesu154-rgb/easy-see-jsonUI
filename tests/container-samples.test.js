import {test} from 'node:test';
import assert from 'node:assert/strict';
import {expressionTree} from '../src/expression.js';
import {requiredName,containerPages,containerSimulation,routePages,applyPage,packContent} from '../src/container-samples.js';
import {containerRoutes} from '../src/container-routes.js';
import {cardAnalysis} from '../src/interface-cards.js';
import {resolveProject,resolveScene} from '../src/resolver.js';
import {instantiateCollections} from '../src/collections.js';
import {layoutScene} from '../src/layout.js';
import {previewReadiness} from '../src/preview-readiness.js';
import {validateSimulation} from '../src/presets.js';
import {screens} from '../src/project.js';
import {nodes} from '../src/core.js';

const pack=entries=>new Map(Object.entries(entries).map(([path,value])=>[path,new TextEncoder().encode(JSON.stringify(value))]));
const needs=source=>requiredName(expressionTree(source).tree);
const has=text=>`(not ((#hover_text - '${text}') = #hover_text))`;
const visible=source=>[{binding_type:'collection',binding_collection_name:'container_items',binding_name:'#hover_text'},{binding_type:'view',source_property_name:source,target_property_name:'#visible'}];
const page=(id,title)=>({['page_'+id]:{type:'collection_panel',collection_name:'container_items',collection_index:0,bindings:visible(has('page:'+id)),controls:[
 {frame:{type:'image',size:[20,20],collection_index:2,texture:'textures/frame_locked',bindings:[{binding_type:'collection',binding_collection_name:'container_items',binding_name:'#hover_text'},{binding_type:'view',source_property_name:"(#hover_text - '§r')",target_property_name:'#texture'}]}},
 {title:{type:'label',text:title}},{badge:{type:'image',size:[5,5],collection_index:3,bindings:visible(has('|claimable|'))}}]}});
const book=()=>pack({
 'RP/ui/chest_screen.json':{namespace:'chest',small_chest_screen:{'$new_container_title|default':'$container_title',modifications:[{array_name:'variables',operation:'insert_back',value:[{requires:"($new_container_title = 'BOOK')",$screen_content:'chest.book'}]}]},book:{type:'screen',controls:[page('a','第一章'),page('b','第二章')]}},
 '__vanilla__/ui/chest_screen.json':{namespace:'chest',small_chest_screen:{type:'screen',$screen_content:'chest.small_chest_panel',controls:[{backdrop:{type:'image',size:['100%','100%']}},{'content@$screen_content':{}}]},small_chest_panel:{type:'panel',controls:[{slot:{type:'image',size:[10,10]}}]}}
});
const routes=files=>containerRoutes(files).flatMap(item=>item.branches);

test('item name conditions are read only when one text decides them',()=>{
 assert.deepEqual(needs(has('page:1')),['page:1']);
 assert.deepEqual(needs("((#hover_text - '§f' - '§r') = 'textures/x')"),['textures/x']);
 assert.deepEqual(needs(`(${has('a')} and ${has('b')})`),['a','b']);
 assert.equal(needs("((#hover_text - 'a') = #hover_text)"),null);
 assert.equal(needs(`(${has('a')} and #other)`),null);
 assert.equal(needs('(not #is_empty)'),null);
});

test('a script-driven container opens on its first page instead of a blank canvas',()=>{
 const files=book(),route=routes(files).find(item=>item.sample==='BOOK'),plain=routes(files).find(item=>item.sample==='普通箱子');
 assert.deepEqual(routePages(files,route).map(item=>[item.id,item.title]),[['page_a','第一章'],['page_b','第二章']]);
 assert.deepEqual(routePages(files,plain),[]);
 const sample=containerSimulation(files,route,{});validateSimulation(sample);
 assert.equal(sample.containerSample,'page_a');assert.deepEqual(sample.containerItems,[{name:'page:a'},null,{name:'textures/frame_locked'}]);
 const texts=simulation=>{const {scene,presentation}=cardAnalysis(files,route.screen,simulation,route);return [...presentation].filter(([,item])=>item.visible).map(([id])=>scene.runtime.get(id).text).filter(Boolean);};
 assert.deepEqual(texts({}),[]);assert.deepEqual(texts(sample),['第一章']);
 assert.deepEqual(texts(applyPage(sample,routePages(files,route)[1])),['第二章']);
});

test('user item data is kept and samples do not leak into other containers',()=>{
 const files=book(),[plain,route]=['普通箱子','BOOK'].map(sample=>routes(files).find(item=>item.sample===sample));
 const own={containerItems:[{name:'mine'}]};assert.deepEqual(containerSimulation(files,route,own),{...own,containerTitle:'BOOK'});
 assert.deepEqual(containerSimulation(files,route,{containerItems:[]}).containerItems,[]);
 assert.deepEqual(containerSimulation(files,plain,containerSimulation(files,route,{})),{containerTitle:'普通箱子'});
});

test('a blank container says why, although the vanilla backdrop is painted',()=>{
 const files=book(),root='small_chest_screen',simulation={containerTitle:'BOOK',containerItems:[]},file='RP/ui/chest_screen.json';
 const resolved=resolveScene(files,file,simulation,root),ns=nodes(instantiateCollections(resolved.data,files,file,simulation,null,{rootName:root}).data);
 const scene=layoutScene(ns,JSON.stringify([root]),{width:640,height:360,simulation,mode:'preview'}),content=packContent(ns,resolved.origins,root);
 const result=previewReadiness(scene,ns,root,{content,pages:2,mode:'preview'});
 assert.equal(result.kind,'empty');assert.match(result.message,/物品名称.*2 页/);
});

test('"parent/child" keys change the nested vanilla control and are not separate screens',()=>{
 const hide={modifications:[{array_name:'bindings',operation:'insert_back',value:[{binding_type:'view',source_property_name:'(1 = 2)',target_property_name:'#visible'}]}]};
 const files=pack({'RP/ui/hud_screen.json':{namespace:'hud','title/frame':hide,'title/frame/text':{layer:7},root_panel:{modifications:[{array_name:'controls',operation:'insert_front',value:[{extra:{type:'panel'}}]}]}},
  '__vanilla__/ui/hud_screen.json':{namespace:'hud',root_panel:{type:'panel',controls:[{'use@hud.title':{}}]},title:{type:'panel',controls:[{frame:{type:'image',bindings:[{binding_name:'#a'}],controls:[{text:{type:'label',text:'原版'}}]}}]}}});
 const result=resolveProject(files,'RP/ui/hud_screen.json'),frame=result.data.root_panel.controls[1]['use@hud.title'].controls[0].frame;
 assert.equal(frame.type,'image');assert.equal(frame.bindings.length,2);assert.equal(frame.controls[0].text.layer,7);assert.equal(frame.controls[0].text.text,'原版');
 assert.equal(result.data['title/frame/text'].text,'原版');assert.equal(result.issues.length,0);
 assert.deepEqual(screens(files).entries.map(screen=>screen.node.name),['root_panel']);
});
