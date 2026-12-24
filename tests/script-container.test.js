import {test} from 'node:test';
import assert from 'node:assert/strict';
import Babel from '../vendor/babel/babel.min.cjs';
import {createBedrockRuntime} from '../src/script-engine.js';
import {createScriptLoader} from '../src/script-loader.js';
import {scriptProject,containerActions} from '../src/script-project.js';
const bytes=value=>new TextEncoder().encode(typeof value==='string'?value:JSON.stringify(value));
const book=`import {world,system,ItemStack} from '@minecraft/server';
let box;
const draw=page=>{const slots=box.getComponent('minecraft:inventory').container;slots.clearAll();const mark=new ItemStack('demo:button');mark.nameTag='page:'+page;slots.setItem(0,mark);const next=new ItemStack('demo:button');next.nameTag='next';slots.setItem(4,next);};
system.runInterval(()=>{const player=world.getAllPlayers()[0],held=player.getComponent('inventory').container.getItem(player.selectedSlotIndex);if(held?.typeId==='demo:book'&&!box){box=player.dimension.spawnEntity('demo:box',player.location);box.nameTag='book title';draw(1);}},1);
world.afterEvents.playerInventoryItemChange.subscribe(({itemStack})=>{if(itemStack?.nameTag==='next')draw(2);});
world.afterEvents.entityContainerClosed.subscribe(()=>{box.remove();box=undefined;});`;
const files=(source=book)=>new Map([
 ['P/manifest.json',bytes({header:{name:'demo'},modules:[{type:'script',entry:'scripts/main.js'}]})],
 ['P/scripts/main.js',bytes(source)],
 ['P/entities/box.json',bytes({'minecraft:entity':{description:{identifier:'demo:box'},components:{'minecraft:inventory':{inventory_size:9,container_type:'inventory'}}}})],
 ['P/entities/plain.json',bytes({'minecraft:entity':{description:{identifier:'demo:plain'},components:{}}})],
 ['P/items/book.json',bytes({'minecraft:item':{description:{identifier:'demo:book'},components:{}}})],
 ['P/items/button.json',bytes({'minecraft:item':{description:{identifier:'demo:button',menu_category:{is_hidden_in_commands:true}},components:{}}})]
]);
function run(source){const project=scriptProject(files(source)),runtime=createBedrockRuntime({entities:project.entities,emit(){}}),loader=createScriptLoader({Babel,runtime,sources:project.sources});loader.load('P/scripts/main.js');runtime.boot();return {project,runtime,loader};}
test('packs list entity containers and offer the visible item that opens them',()=>{
 const {project,loader}=run();
 assert.deepEqual({...project.entities},{'demo:box':{size:9,containerType:'inventory'}});
 assert.deepEqual(containerActions(project,loader.loaded).map(action=>action.item),['demo:book']);
 assert.deepEqual(containerActions({...project,entities:{}},loader.loaded),[]);
});
test('opening, pressing a slot and closing run the pack script against its own container',async()=>{
 const {project,runtime,loader}=run(),[action]=containerActions(project,loader.loaded);
 let shown=(await runtime.trigger(action)).container;
 assert.equal(shown.title,'book title');assert.equal(shown.size,9);assert.equal(shown.items[0].name,'page:1');assert.equal(shown.items[4].name,'next');
 shown=(await runtime.container({index:4})).container;assert.equal(shown.items[0].name,'page:2');
 shown=(await runtime.container({index:7})).container;assert.equal(shown.items[0].name,'page:2');
 await assert.rejects(runtime.container({index:9}),/越界/);
 const closed=await runtime.closeContainer();assert.equal(closed.container,null);assert.deepEqual(closed.errors,[]);
});
test('a script that spawns no container leaves a readable note instead of a fake page',async()=>{
 const {runtime}=run(`import {world} from '@minecraft/server';world.afterEvents.worldLoad.subscribe(()=>{});`);
 const result=await runtime.trigger({event:'openContainer',item:'demo:book'});
 assert.equal(result.container,null);assert.match(result.logs.at(-1).text,/没有在玩家面前生成/);
});
test('runaway spawning stops at a limit',async()=>{
 const {runtime}=run(`import {world} from '@minecraft/server';world.afterEvents.worldLoad.subscribe(()=>{const p=world.getAllPlayers()[0];for(;;)p.dimension.spawnEntity('demo:box',p.location);});`);
 assert.match(JSON.stringify(runtime.snapshot().errors),/模拟实体超过/);
});
