import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {elementLabel,elementReader} from '../src/engine/roles.js';
import {listPages,readPage,recognize} from '../src/engine/index.js';

const encode=value=>new TextEncoder().encode(typeof value==='string'?value:JSON.stringify(value));
const pack=entries=>new Map(Object.entries(entries).map(([path,value])=>[path,encode(value)]));

// A small stand-in for the game's own interface files.
const vanilla=()=>pack({
 'ui/_ui_defs.json':{ui_defs:['ui/ui_common.json','ui/chest_screen.json']},
 'ui/ui_common.json':{namespace:'common',
  item:{type:'input_panel',size:[18,18],'$button|default':'common.take','$index|default':0,collection_index:'$index',controls:[{icon:{type:'custom',renderer:'inventory_item_renderer',size:[16,16]}},{'button@$button':{}}]},
  take:{type:'button',size:['100%','100%'],button_mappings:[{from_button_id:'button.menu_select',to_button_id:'button.container_take_all_place_all',mapping_type:'pressed'}]},
  look:{type:'button',size:['100%','100%']},
 },
 'ui/chest_screen.json':{namespace:'chest',small_chest_screen:{type:'screen',size:['100%','100%'],controls:[{'content@$screen_content':{}}]},
  small_chest_panel:{type:'panel',size:[176,166]}},
});
const machine=()=>pack({
 'RP/ui/chest_screen.json':{namespace:'chest',small_chest_screen:{'$screen_content|default':'chest.small_chest_panel',type:'screen',size:['100%','100%'],controls:[{'content@$screen_content':{}}],
  variables:[{requires:"($container_title = 'tile.mill')",$screen_content:'mill.page'}]}},
 'RP/ui/mill.json':{namespace:'mill',
  page:{type:'panel',size:[176,166],controls:[
   {'top':{type:'collection_panel',collection_name:'container_items',size:['100%',72],controls:[
    {'grain@mill.input_slot':{$index:3,offset:[-40,0]}},
    {'flour@common.item':{$index:4,offset:[40,0]}},
    {'plain@common.item':{$index:5}},
    {'water_bar@common.item':{$index:6,$button:'common.look',size:[16,50]}},
    {'out_gauge@common.item':{$index:7,$button:'common.look',size:[16,50]}},
    {'step':{type:'button',size:[18,16],collection_index:8,button_mappings:[{from_button_id:'button.menu_select',to_button_id:'button.container_take_all_place_all',mapping_type:'pressed'}]}},
    {'closed_result@common.item':{$index:9,visible:false}},
    {'title':{type:'label',text:'tile.mill'}},
    {'back':{type:'image',size:[20,20],texture:'textures/ui/mill'}},
    {'lost':{type:'image',size:[20,20],texture:'textures/ui/none'}},
   ]}},
   {'bag':{type:'collection_panel',collection_name:'hotbar_items',size:['100%',18],anchor_from:'bottom_left',anchor_to:'bottom_left',controls:[{'slot_0@common.item':{}}]}},
  ]},
  'input_slot@common.item':{},
 },
 'RP/textures/ui/mill.png':'png','RP/texts/zh_CN.lang':'tile.mill=磨坊',
});
const mill=()=>recognize(machine(),{vanilla:vanilla()}).pages.find(page=>page.title==='tile.mill');
const by=(page,index)=>page.elements.find(element=>element.index===index&&element.collection!=='hotbar_items');

test('the recognition core loads and runs without the editor or a page',()=>{
 assert.equal(globalThis.document,undefined);
 const seen=new Set(),walk=url=>{if(seen.has(url.href))return;seen.add(url.href);for(const [,to]of readFileSync(url,'utf8').matchAll(/^(?:import|export)[^'"\n]*?['"](\.[^'"]+)['"]/gm))walk(new URL(to,url));};
 walk(new URL('../src/engine/index.js',import.meta.url));
 const reached=[...seen].map(href=>href.split('/src/')[1]);
 assert(reached.includes('layout.js'));
 assert.deepEqual(reached.filter(name=>/^(?:app|editor-shell|scene|navigation-view|interface-cards|script-.*|player-.*)\.js$/.test(name)),[]);
});

test('pages are listed with the title that opens them and its translation',()=>{
 const pages=listPages(machine(),{vanilla:vanilla()});
 assert.deepEqual(pages.map(page=>[page.title,page.name,page.content]),[['普通箱子','普通箱子','chest.small_chest_panel'],['tile.mill','磨坊','mill.page']]);
});

test('slots, pictures of items, and buttons are told apart by how they are built',()=>{
 const page=mill();assert.equal(page.status,'read');
 assert.equal(by(page,3).kind,'slot');
 assert.equal(by(page,6).kind,'gauge');
 assert.equal(by(page,8).kind,'button');
});

test('each slot says what it is for and where that was read',()=>{
 const page=mill();
 assert.equal(by(page,3).role,'input');assert.match(by(page,3).reason,/input_slot/);
 assert.equal(by(page,5).role,'unknown');assert(by(page,5).reason);
 assert.equal(by(page,6).role,'liquid');
 assert.deepEqual([by(page,7).role,by(page,7).direction],['unknown','output']);
 assert.equal(page.elements.find(element=>element.collection==='hotbar_items').role,'player');
});

test('positions, texts, textures and source files are reported',()=>{
 const page=mill(),slot=by(page,3),centre=by(page,5);
 assert.equal(centre.rect.x-slot.rect.x,40);assert.deepEqual([slot.rect.width,slot.rect.height],[18,18]);
 assert.deepEqual([page.panel.rect.width,page.panel.rect.height],[176,166]);
 assert.equal(slot.source.file,'RP/ui/mill.json');
 const control=name=>page.controls.find(control=>control.name===name);
 assert.equal(control('title').text,'磨坊');
 assert.equal(control('back').texture.file,'RP/textures/ui/mill.png');
 assert.equal(control('lost').texture.status,'missing');
 assert(page.issues.some(issue=>issue.message.includes('textures/ui/none')));
});

test('hidden elements are kept but marked, and game-drawn parts are listed as unsupported',()=>{
 const page=mill();
 assert.equal(by(page,9).visible,false);assert.equal(by(page,9).role,'output');
 assert(!page.controls.some(control=>control.name==='closed_result'));
 assert(page.unsupported.some(entry=>entry.code==='renderer'&&entry.name==='inventory_item_renderer'));
});

test('unreadable input is explained instead of thrown',()=>{
 const files=machine();
 assert.match(readPage(files,{file:'RP/ui/none.json',root:'x'}).reason,/没有这个文件/);
 assert.match(readPage(files,{file:'RP/ui/mill.json',root:'x'}).reason,/没有界面/);
 files.set('RP/ui/broken.json',encode('{"namespace":'));
 const {issues}=recognize(files);
 assert(issues.some(issue=>issue.code==='no-vanilla'));
 assert(issues.some(issue=>issue.code==='syntax'&&issue.file==='RP/ui/broken.json'));
});

test('the caller\'s files are not changed',()=>{
 const files=machine(),before=[...files.keys()];recognize(files,{vanilla:vanilla()});
 assert.deepEqual([...files.keys()],before);
});

test('a control inside a slot leads to the slot around it',()=>{
 const take={type:'button',button_mappings:[{to_button_id:'button.container_take_all_place_all'}]};
 const slot={id:'slot',name:'item@x.fuel_slot',obj:{type:'panel',collection_index:2},parent:{id:'page',name:'page',obj:{type:'panel'}}};
 const list=[slot.parent,slot,{id:'icon',name:'icon',obj:{type:'custom',renderer:'inventory_item_renderer'},parent:slot},{id:'take',name:'take',obj:take,parent:slot},{id:'title',name:'title',obj:{type:'label'},parent:slot.parent}];
 const reader=elementReader(list,new Map()),{node,element}=reader.around(list[3]);
 assert.equal(node,slot);assert.equal(elementLabel(element),'燃料格');assert.equal(element.index,2);
 assert.equal(reader.around(list[4]),null);
});

test('a frame with an index of its own is not taken for the slots inside it',()=>{
 const page={id:'page',name:'page',obj:{type:'panel',collection_index:0}};
 const button={id:'b',name:'chapter',obj:{type:'button',collection_index:4},parent:page},title={id:'t',name:'title',obj:{type:'label'},parent:page};
 const reader=elementReader([page,button,title],new Map());
 assert.equal(reader.around(button).element.index,4);assert.equal(reader.around(title),null);
});
