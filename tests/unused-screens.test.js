import test from 'node:test';
import assert from 'node:assert/strict';
import {screens} from '../src/project.js';
import {navigationModel,UNUSED} from '../src/navigation.js';

const pack=entries=>new Map(Object.entries(entries).map(([path,value])=>[path,new TextEncoder().encode(JSON.stringify(value))]));
const panel=(more={})=>({type:'panel',controls:[{back:{type:'image'}}],...more});
const chest={namespace:'chest',small_chest_screen:{type:'screen',$screen_content:'chest.small_chest_panel',variables:[{requires:"($container_title = 'mill')",$screen_content:'mill.page'}]}};
const named=(files)=>Object.fromEntries(screens(files).entries.map(entry=>[entry.namespace+'.'+entry.node.name,entry.unused===true]));

test('a page nothing refers to is set apart, and a used page in a legacy folder is not',()=>{
 const files=pack({'RP/ui/chest_screen.json':chest,'RP/ui/legacy/mill.json':{namespace:'mill',page:panel()},'RP/ui/old.json':{namespace:'old',page:panel()}});
 const marked=named(files);
 assert.equal(marked['old.page'],true);assert.equal(marked['chest.small_chest_screen'],false);assert.notEqual(marked['mill.page'],true);
 const model=navigationModel(files,screens(files));
 assert.equal([...model.groups.keys()].at(-1),UNUSED);
 assert.deepEqual(model.groups.get(UNUSED).map(screen=>screen.namespace),['old']);
 assert(model.routes.some(route=>route.content==='mill.page'));
});

test('screens of the game, title conditions and full screens stay in the list',()=>{
 const files=pack({'RP/ui/chest_screen.json':chest,'RP/ui/hud_screen.json':{namespace:'hud',my_panel:panel()},'RP/ui/a.json':{namespace:'a',full:panel({type:'screen'}),shop:panel({bindings:[{binding_type:'view',source_property_name:"(#title_text = 'shop')",target_property_name:'#visible'}]})}});
 assert.deepEqual(Object.values(named(files)).filter(Boolean),[]);
});

test('a pack that only holds its own parts is listed as before',()=>{
 assert.deepEqual(named(pack({'RP/ui/parts.json':{namespace:'parts',one:panel(),two:panel()}})),{'parts.one':false,'parts.two':false});
});
