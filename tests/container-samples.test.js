import {test} from 'node:test';
import assert from 'node:assert/strict';
import {expressionTree} from '../src/expression.js';
import {textureRegion,textureStyle} from '../src/texture-style.js';
import {tintOf} from '../src/tint.js';
import {nameFor,requiredName,containerPages,containerSimulation,routePages,applyPage,packContent} from '../src/container-samples.js';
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

const view=(source,target)=>({binding_type:'view',source_property_name:source,target_property_name:target});
const control=(name,obj)=>({[name]:{collection_name:'container_items',...obj}});
const book2=()=>{
 const clean="((#hover_text - '§f') - '§r')",frame=`((${clean} - ('%.2s' * ${clean})) - '|x|')`,off="(not (not ((#hover_text - '|overlay|') = #hover_text)))";
 const sheet=(id,title)=>control('page_'+id,{type:'collection_panel',collection_index:0,bindings:[view(has('page:'+id),'#visible'),view(off,'#enabled')],controls:[{title:{type:'label',text:title}},
  control('frame',{type:'image',collection_index:4,texture:'textures/frame_round_locked',bindings:[view(frame,'#texture')]}),
  control('badge',{type:'image',collection_index:4,texture:'textures/badge_n',bindings:[view(`('textures/badge_' + ('%.1s' * ${clean}))`,'#texture'),view(has('|'),'#visible')]})]});
 const row=(index,at,text,extra=[])=>control(`entry_${index}_${at}`,{type:'panel',collection_index:index+1,bindings:[view(has(`|y:0${at}|`),'#visible')],controls:[{caption:{type:'label',text}},...extra]});
 const arrow=state=>control(state,{type:'image',collection_index:1,offset:[1,3],size:[6,6],texture:'textures/'+state,bindings:[view(has(`|${state}|`),'#visible')]});
 const list=(id,rows)=>control('list_'+id,{type:'collection_panel',collection_index:0,bindings:[view(has(`|camp:${id}|`),'#visible'),view(off,'#enabled')],controls:rows});
 return {type:'screen',controls:[sheet('a','ch.a'),sheet('b','ch.b'),sheet('c','ch.c'),control('scroll_a',{type:'panel',collection_index:0,bindings:[view(has('page:a'),'#visible')]}),
  list('one',[row(0,0,'group',[arrow('open'),arrow('closed')]),row(1,1,'ch.a'),row(2,1,'ch.b'),row(2,2,'ch.b')]),list('two',[row(0,0,'ch.c.short')]),
  control('popup',{type:'panel',collection_index:0,bindings:[view(has('|modal:1|'),'#visible')],controls:[{text:{type:'label',text:'pop'}}]})]};
};

test('names are worked out backwards from a texture binding',()=>{
 const from=(source,target)=>nameFor(expressionTree(source).tree,target);
 assert.deepEqual(from("(#hover_text - '§r')",'textures/a'),{skip:0,text:'textures/a'});
 assert.deepEqual(from("((#hover_text - ('%.2s' * #hover_text)) - '|x|')",'textures/a'),{skip:2,text:'textures/a'});
 assert.deepEqual(from("('textures/badge_' + ('%.1s' * #hover_text))",'textures/badge_n'),{start:'n'});
 assert.equal(from("('icons/' + #hover_text)",'textures/a'),null);assert.equal(from('#other','textures/a'),null);
});

test('a sample page brings its chapter list, rows, frames and status badges',()=>{
 const pages=containerPages(book2(),new Set(['textures/badge_n','textures/badge_l']));
 assert.deepEqual(pages.map(item=>item.id),['page_a','page_b','page_c','popup']);
 assert.deepEqual(pages[0].items.map(item=>item?.name),['page:a|camp:one|','|y:00||open|','|y:01|','|y:02|','l|textures/frame_round_locked']);
 assert.equal(pages[2].items[0].name,'page:c|camp:two|');assert.equal(pages[3].items[0].name,'|modal:1|');
 assert.equal(containerPages(book2())[0].items[4].name,'n|textures/frame_round_locked');
});

test('an animated strip shows one frame and image colors tint the texture',()=>{
 assert.deepEqual(textureRegion({uv:'@chest.flip',uv_size:[16,16]}),[0,0,16,16]);assert.deepEqual(textureRegion({uv:[16,0],uv_size:[16,16]}),[16,0,16,16]);assert.equal(textureRegion({uv:[0,0]}),null);
 const png=new Uint8Array(24);png.set([137,80,78,71]);const data=new DataView(png.buffer);data.setUint32(16,48);data.setUint32(20,16);
 const style=textureStyle(new Map([['RP/textures/strip.png',png]]),'RP/textures/strip.png',{uv:'@chest.flip',uv_size:[16,16]},{w:20,h:20},'x');
 assert.equal(style.backgroundSize,'60px 20px');assert.equal(style.backgroundPosition,'0px 0px');
 assert.deepEqual(tintOf([0,0,0]),[0,0,0]);assert.equal(tintOf([1,1,1]),null);assert.equal(tintOf('$c'),null);
});

test('a scroll box covers the visible share of the content',()=>{
 const main={type:'scroll_view',size:[100,100],scroll_view_port:'port',scroll_content:'content',controls:[{port:{type:'panel',size:['100%','100%'],controls:[{content:{type:'panel',size:['100%',400]}}]}},{track:{type:'panel',size:[8,'100%'],controls:[{box:{type:'scrollbar_box',controls:[{thumb:{type:'image',size:['100%','100%']}}]}}]}}]};
 const ns=nodes({main}),height=()=>{const scene=layoutScene(ns,JSON.stringify(['main']),{width:200,height:200,mode:'preview'});return scene.rects.get(ns.find(n=>n.name==='thumb').id).h;};
 assert.equal(height(),25);
 main.controls[0].port.controls[0].content.size[1]=50;assert.equal(height(),100);
});

// Shapes of a quest book whose script decides what to show from item names.
const part=(slot,names,controls=[],extra={})=>({type:'collection_panel',collection_name:'container_items',collection_index:slot,bindings:visible(names.length===1?has(names[0]):`(${names.map(has).join(' and ')})`),controls,...extra});
const backdrop={frame:{type:'image',size:['100%','100%'],texture:'textures/frame'}},label=text=>({type:'label',text});
const samples=controls=>containerPages({type:'screen',controls}).map(item=>({id:item.id,names:item.items.map(entry=>entry?.name)}));
const overlayOff={binding_type:'view',source_property_name:"((#hover_text - '|overlay|') = #hover_text)",target_property_name:'#enabled'};
const withOverlay=control=>({...control,bindings:[...control.bindings,overlayOff]});
const quest=id=>({['page_'+id]:withOverlay(part(0,['page:'+id+'|'],[backdrop,{title:label('chapter.'+id)}],{size:[300,200]}))});

test('a board with its own backdrop is a page, not a part of every other page',()=>{
 const board={board:withOverlay(part(0,['|board:0|'],[backdrop,{title:label('board.title')},{red:part(1,['|urg:red|'],[{mark:{type:'image'}}])},{plate:part(1,['|bty:'],[{press:{type:'button'}}])},
  {ink:part(1,['|ink:dark|'],[{name:label('one')}])},{pale:part(1,['|ink:light|'],[{name:label('one')}])}],{size:[300,200]}))};
 const found=samples([quest('aaa'),quest('bbb'),board]);
 assert.deepEqual(found.map(item=>item.id),['page_aaa','page_bbb','board']);
 assert.deepEqual(found[0].names,['page:aaa|']);
 assert.equal(found[2].names[0],'|board:0|');assert.match(found[2].names[1],/\|ink:dark\|/);assert.match(found[2].names[1],/\|bty:/);assert.doesNotMatch(found[2].names[1],/ink:light|urg:/);
});

test('a detail opens over the page its name mentions, and a blocking dialog stays closed',()=>{
 const shield={shield:{type:'input_panel',size:['100%','100%']}};
 const detail=id=>({['detail_'+id]:part(0,['|detail:'+id+'-8|'],[backdrop,{title:label('quest.'+id)},{confirm:part(5,['|confirm|'],[shield,{ok:label('确认')}])},{state:part(5,['|locked|'],[{text:label('未解锁')}])}],{size:[200,100]})});
 const found=samples([quest('aaa'),quest('bbb'),detail('aaa'),detail('bbb')]);
 assert.deepEqual(found[2].names,['page:aaa||detail:aaa-8|',undefined,undefined,undefined,undefined,'|locked|']);
 assert.equal(found[3].names[0],'page:bbb||detail:bbb-8|');
});

test('list rows that print the item name show the titles the page can open',()=>{
 const row=slot=>({['row_'+slot]:{type:'panel',controls:[{caption:{type:'label',text:'#text',collection_index:slot,bindings:[{binding_type:'collection',binding_collection_name:'container_items',binding_name:'#hover_text'},view("(#hover_text - ('%.96s' * #hover_text))",'#text')]}}]}});
 const entry=id=>({[id]:part(0,['|detail:'+id+'|'],[{title:label('quest.'+id)}])});
 const [found]=samples([{journal:part(0,['|journal:'],[backdrop,{list:{type:'panel',controls:[{one:part(0,['|journal:trail|'],[row(3),row(4)])}]}},entry('first'),entry('second')],{size:[300,200]})}]);
 assert.equal(found.names[0],'|journal:trail||detail:first|');
 assert.deepEqual(found.names.slice(3).map(name=>[name.length>96,name.slice(96)]),[[true,'quest.first'],[true,'quest.second']]);
});
