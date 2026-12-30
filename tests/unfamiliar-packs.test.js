// Small made-up packs, each written in its own style. They guard against rules that only fit one known pack.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import Babel from '../vendor/babel/babel.min.cjs';
import {createBedrockRuntime} from '../src/script-engine.js';
import {createScriptLoader} from '../src/script-loader.js';
import {scriptProject,openingPacks,screenlessPacks} from '../src/script-project.js';
import {itemTexture,rendererTexture} from '../src/item-icons.js';
import {vanillaItems} from '../src/vanilla-items.js';
import {officialPaths} from '../src/official-paths.js';
import {layoutText} from '../src/text-layout.js';
const bytes=value=>new TextEncoder().encode(typeof value==='string'?value:JSON.stringify(value));
const entity=id=>bytes({'minecraft:entity':{description:{identifier:id},components:{'minecraft:inventory':{inventory_size:27,container_type:'inventory'}}}});
const item=(id,components={})=>bytes({'minecraft:item':{description:{identifier:id},components}});
const pack=(root,sources,entries)=>[[root+'/manifest.json',bytes({header:{name:root},modules:[{type:'script',entry:'scripts/index.js'}]})],...Object.entries(sources).map(([name,source])=>[root+'/scripts/'+name,bytes(source)]),...entries.map(([name,data])=>[root+'/'+name,data])];
async function open(files,title,strict=true){
 const project=scriptProject(new Map(files)),tried=[];
 for(const candidate of openingPacks(project,title)){
  tried.push(candidate.entry);const runtime=createBedrockRuntime({entities:project.entities,emit(){}}),loader=createScriptLoader({Babel,runtime,sources:project.sources});
  loader.load(candidate.entry);runtime.boot();const shown=await runtime.trigger({event:'openContainer',items:candidate.items,title,strict});
  if(shown.container)return {shown:shown.container,tried,entry:candidate.entry};
 }
 return {shown:null,tried};
}
// The item id, the title and the spawning code sit in three files; the item is used, not held; the player is prepared on joining.
const shop=pack('Shop',{
 'data.js':`export const cfg={opener:'shop:bell',decoy:'shop:coin',title:'\\u00a7a\\u00a7bshop'};`,
 'box.js':`import {ItemStack} from '@minecraft/server';import {cfg} from './data.js';export function show(p){const e=p.dimension.spawnEntity('shop:till',p.location);e.nameTag=cfg.title;const goods=new ItemStack('minecraft:diamond_sword',1);goods.nameTag='goods';e.getComponent('inventory').container.setItem(3,goods);}`,
 'index.js':`import {world} from '@minecraft/server';import {cfg} from './data.js';import {show} from './box.js';const ready=new Set();world.afterEvents.playerSpawn.subscribe(({player})=>ready.add(player.id));world.afterEvents.itemUse.subscribe(({source,itemStack})=>{if(itemStack.typeId===cfg.opener&&ready.has(source.id))show(source);});`
},[['entities/till.json',entity('shop:till')],['items/coin.json',item('shop:coin')],['items/bell.json',item('shop:bell')]]);
// Opened by holding the item. The container has no name tag, so the game titles it after the entity type.
const crate=pack('Crate',{'index.js':`import {world,system} from '@minecraft/server';let e;system.runInterval(()=>{const p=world.getAllPlayers()[0];const held=p.getComponent('equippable')?.getEquipment('Mainhand')??p.getComponent('inventory').container.getItem(p.selectedSlotIndex);if(held?.typeId==="crate:key"&&!e)e=p.dimension.spawnEntity('crate:box',p.location);},2);`},
 [['entities/box.json',entity('crate:box')],['items/key.json',item('crate:key')]]);

test('an opening item is found although its id, the title and the spawning code are in different files',async()=>{
 const {shown}=await open(shop,'§a§bshop');assert.equal(shown.title,'§a§bshop');assert.equal(shown.items[3].typeId,'minecraft:diamond_sword');
});
test('a container without a name tag is titled after its entity type',async()=>{
 const {shown}=await open(crate,'entity.crate:box.name');assert.equal(shown.title,'entity.crate:box.name');assert.equal(shown.size,27);
});
test('with several packs each title is opened by the pack it belongs to',async()=>{
 const both=[...crate,...shop];
 assert.deepEqual((await open(both,'§a§bshop')).tried,['Shop/scripts/index.js']);
 assert.equal((await open(both,'entity.crate:box.name')).entry,'Crate/scripts/index.js');
 assert.equal((await open(both,'some other title')).shown,null);
});
test('scripts that open containers without any screen for them are reported',()=>{
 const project=scriptProject(new Map(shop)),plain={kind:'container',sample:'普通箱子'};
 assert.deepEqual(screenlessPacks(project,[plain]),['Shop']);
 assert.deepEqual(screenlessPacks(project,[plain,{kind:'container',sample:'§a§bshop'}]),[]);
 assert.deepEqual(screenlessPacks(scriptProject(new Map()),[]),[]);
});
test('item pictures come from the pack first and then from the game',()=>{
 const files=new Map([
  ['A/manifest.json',bytes({modules:[{type:'data'}]})],['B/manifest.json',bytes({modules:[{type:'resources'}]})],
  ['A/items/a.json',item('demo:short',{'minecraft:icon':'short_icon'})],['A/items/b.json',item('demo:long',{'minecraft:icon':{textures:{default:'long_icon'}}})],
  ['A/items/c.json',item('demo:old',{'minecraft:icon':{texture:'apple'}})],['A/items/d.json',item('demo:lost',{'minecraft:icon':'nowhere'})],
  ['A/blocks/e.json',bytes({'minecraft:block':{description:{identifier:'demo:block'},components:{'minecraft:material_instances':{'*':{texture:'face'}}}}})],
  ['B/blocks.json',bytes({format_version:[1,1,0],'demo:listed':{textures:{up:'top',side:'face'}}})],
  ['B/textures/item_texture.json',bytes({texture_data:{short_icon:{textures:'textures/items/short'},long_icon:{textures:['textures/items/long','x']}}})],
  ['B/textures/terrain_texture.json',bytes({texture_data:{face:{textures:{variations:[{path:'textures/blocks/face'}]}},top:{textures:'textures/blocks/top'}}})]
 ]);
 const expected={'demo:short':'textures/items/short','demo:long':'textures/items/long','demo:old':'textures/items/apple','demo:lost':null,'demo:block':'textures/blocks/face','demo:listed':'textures/blocks/face','minecraft:diamond_sword':'textures/items/diamond_sword',stone:'textures/blocks/stone','demo:none':null,'minecraft:constructor':null};
 for(const [id,path]of Object.entries(expected))assert.equal(itemTexture(files,id),path,id);
 const slot={type:'custom',renderer:'inventory_item_renderer',_containerItem:{typeId:'demo:short'}};
 assert.equal(rendererTexture(files,slot),'textures/items/short');
 assert.equal(rendererTexture(files,{...slot,_containerItem:{typeId:'demo:short',texture:'textures/own'}}),null);
 assert.equal(rendererTexture(files,{...slot,renderer:'progress_bar_renderer'}),null);
});
test('every listed vanilla item points at an official texture',()=>{
 assert.deepEqual(Object.values(vanillaItems).filter(path=>!officialPaths.has('textures/'+path+'.png')),[]);
});
test('words stay whole, eastern text breaks anywhere except before a closing mark',()=>{
 const lines=(text,width)=>layoutText({text},width).lines.map(line=>line.glyphs.map(glyph=>glyph.char).join(''));
 assert.deepEqual(lines('open the door',50),['open the','door']);
 assert.deepEqual(lines('甲乙丙。丁',24),['甲乙','丙。丁']);
 assert.deepEqual(lines('ABCDEFGH',18),['ABC','DEF','GH']);
});
