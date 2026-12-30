// General JSON UI rules met in other people's packs, each shown by a made-up example.
import {test} from 'node:test';import assert from 'node:assert/strict';
import {expression} from '../src/expression.js';import {parse} from '../src/core.js';import {screens} from '../src/project.js';
import {navigationModel,routeForTitle} from '../src/navigation.js';import {cardAnalysis} from '../src/interface-cards.js';
import {textureResource} from '../src/resources.js';import {hudSample} from '../src/hud-samples.js';import {nameRules} from '../src/name-rules.js';
import {resolveProject} from '../src/resolver.js';import {instantiateCollections} from '../src/collections.js';
const bytes=value=>new TextEncoder().encode(typeof value==='string'?value:JSON.stringify(value));
const pack=entries=>new Map([['RP/manifest.json',bytes({modules:[{type:'resources'}]})],...Object.entries(entries).map(([name,data])=>['RP/'+name,bytes(data)])]);
const value=(source,context)=>{const result=expression(source,context);assert.equal(result.error,undefined,source);return result.value;};
const visible=source=>({binding_type:'view',source_property_name:source,target_property_name:'#visible'}),title={binding_name:'#title_text'};
const texts=analysis=>[...analysis.presentation].filter(([id,item])=>item.visible&&analysis.scene.runtime.get(id)?.type==='label').map(([id])=>analysis.scene.runtime.get(id).text);

test('text formats cut by bytes, as the game does',()=>{
 assert.equal(value("('%.4s' * #t)",{'#t':'§a§b'}),'§a');
 assert.equal(value("('%.6s' * #t)",{'#t':'标题文字'}),'标题');
 assert.equal(value('(%.2s * #t)',{'#t':'abcd'}),'ab');
});
test('numbers written as text can be worked with',()=>{
 assert.equal(value("(#t - 'Count:' + 0)",{'#t':'Count:12'}),12);
 assert.equal(value('(#t * 2)',{'#t':'21'}),42);
 assert.equal(value('((#a = 1) * 1)',{'#a':1}),1);
 assert.equal(value('(#a % 3)',{'#a':8}),2);
});
test('missing closing brackets and names with colons are accepted',()=>{
 assert.equal(value("((#t = 'a')",{'#t':'a'}),true);
 assert.equal(value('($my:size + 1)',{'$my:size':2}),3);
});
test('leftovers after the closing bracket are ignored, real mistakes are still reported',()=>{
 assert.deepEqual(parse('{"a":{"b":"}"}} , }').data,{a:{b:'}'}});
 assert.ok(parse('{"a":1,"b"}').error);assert.ok(parse('{"a":[1}').error);
});
test('a text format is not taken for a title',()=>{
 assert.deepEqual(nameRules({x:"(('%.4s' * #title_text) = 'abc:')"}).map(rule=>rule.name),['abc:']);
});
test('a file at a vanilla path needs no namespace',()=>{
 const files=pack({'ui/hud_screen.json':{my_part:{type:'label',text:'hello'}}}),model=navigationModel(files,screens(files));
 assert.deepEqual(model.screens.map(screen=>screen.namespace),['hud']);
});
test('files left out of _ui_defs do not replace the listed ones',()=>{
 const files=pack({'ui/_ui_defs.json':{ui_defs:['ui/new.json']},'ui/new.json':{namespace:'demo',page:{type:'label',text:'new'}},'ui/old.json':{namespace:'demo',page:{type:'label',text:'old'}}});
 assert.equal(resolveProject(files,'RP/ui/new.json').data.page.text,'new');
});
test('picture names ignore case',()=>{
 const files=pack({'textures/ui/White.png':'x'});assert.equal(textureResource(files,'RP/ui/a.json','textures/ui/white').path,'RP/textures/ui/White.png');
});
test('a namespace may hold hyphens and colons',()=>{
 const files=pack({'ui/a.json':{namespace:'my-pack:menu',base:{type:'label',text:'ok'},'page@my-pack:menu.base':{}}});
 assert.equal(resolveProject(files,'RP/ui/a.json').data['page@my-pack:menu.base'].text,'ok');
});
test('a list with one row for the right title is a page of that title',()=>{
 const files=pack({'ui/server_form.json':{namespace:'server_form',long_form:{type:'panel',controls:[
   {gate:{type:'collection_panel',collection_name:'pages',factory:{name:'f',control_name:'shop.page'},bindings:[title,{binding_type:'view',source_property_name:"((not ((#title_text - 'shop:') = #title_text)) * 1)",target_property_name:'#collection_length'}]}}]}},
  'ui/shop.json':{namespace:'shop',page:{type:'label',text:'goods'}}});
 const model=navigationModel(files,screens(files)),route=routeForTitle(model,'shop:1');
 assert.equal(route.sample,'shop:');assert.equal(route.definition.node.name,'page');
 assert.deepEqual(texts(cardAnalysis(files,route.screen,{formTitle:'shop:'},route)),['goods']);
 assert.deepEqual(texts(cardAnalysis(files,route.screen,{formTitle:'other'},route)),[]);
});
test('a list can be given as names of templates',()=>{
 const data={namespace:'demo',page:{type:'stack_panel',collection_name:'rows',factory:{name:'f',control_ids:{a:'@demo.a',b:'@demo.b'}},property_bag:{'#list':['b','a','b']},bindings:[{binding_type:'view',source_property_name:"'#list'",target_property_name:'#collection_length'}]},a:{type:'label',text:'A'},b:{type:'label',text:'B'}};
 const files=pack({'ui/demo.json':data}),made=instantiateCollections(resolveProject(files,'RP/ui/demo.json').data,files,'RP/ui/demo.json',{},undefined,{rootName:'page'});
 assert.deepEqual(made.data.page.controls.map(entry=>Object.values(entry)[0].text),['B','A','B']);
});
test('the sample title also opens the part inside the page',()=>{
 const size=(name,code)=>({[name]:{type:'label',text:name,$code:code,bindings:[title,visible('(not ((#title_text - $code) = #title_text))')]}});
 const files=pack({'ui/server_form.json':{namespace:'server_form',long_form:{type:'panel',controls:[
  {chest:{type:'panel',bindings:[title,visible("(not ((#title_text - 'box') = #title_text))")],controls:[size('small','box9'),size('large','box54')]}}]}}});
 const [route]=navigationModel(files,screens(files)).routes;assert.equal(route.sample,'box9');
 assert.deepEqual(texts(cardAnalysis(files,route.screen,{formTitle:route.sample},route)),['small']);
});
test('a title kept in a variable is read as text',()=>{
 const files=pack({'ui/server_form.json':{namespace:'server_form',long_form:{type:'panel',controls:[{page:{type:'panel',$target:"Trader’s Goods",bindings:[title,visible('(not ((#title_text - $target) = #title_text))')]}}]}}});
 assert.equal(navigationModel(files,screens(files)).routes[0].sample,'Trader’s Goods');
});
test('a HUD part that waits for a script text gets one that opens it',()=>{
 const hud={binding_name:'#hud_title_text_string'},gate=code=>[hud,visible(`(not ((#hud_title_text_string - '${code}') = #hud_title_text_string))`)];
 const files=pack({'ui/hud_screen.json':{namespace:'hud',
  score:{type:'label',text:'score',bindings:gate('pts:')},
  nested:{type:'panel',bindings:gate('[A]'),controls:[{inner:{type:'label',text:'inner',bindings:gate('[B]')}}]},
  scare:{type:'panel',factory:{name:'hud_actionbar_text_factory',control_ids:{hud_actionbar_text:'boo@hud.boo'}}},
  boo:{type:'label',text:'boo',$atext:'$actionbar_text',visible:"($atext = 'boo!')"},
  off:{type:'label',text:'x',visible:false},plain:{type:'label',text:'always'}}});
 const all=Object.values(screens(files)).flat(),find=name=>{const screen=all.find(item=>item.node?.name===name);assert.ok(screen,name);return screen;};
 assert.deepEqual(hudSample(files,find('score')),{title:'pts:示例'});
 assert.deepEqual(hudSample(files,find('nested')),{title:'[A][B]'});
 assert.deepEqual(hudSample(files,find('scare')),{actionbar:'boo!'});
 assert.deepEqual(hudSample(files,find('off')),{});assert.deepEqual(hudSample(files,find('plain')),{});
 assert.equal(hudSample(files,find('score'),{title:'mine'}),null);
});
