import {test} from 'node:test';
import assert from 'node:assert/strict';
import {downloadOfficial,loadOfficial} from '../src/official-resources.js';
import {OfficialTextures} from '../src/official-textures.js';
import {officialPaths,officialState} from '../src/official-paths.js';
import {textureResource} from '../src/resources.js';

const bytes=value=>new TextEncoder().encode(typeof value==='string'?value:JSON.stringify(value));
const noCache={get:async()=>null,put:async()=>true};
const relative=url=>url.split('/resource_pack/')[1];
const image='textures/ui/button.png',extra='textures/ui/button.json';
const loader=(fetcher,options={})=>{
  const loads=[],idle=[],state={active:true,failed:new Set()};
  const textures=new OfficialTextures({fetcher,cache:noCache,available:new Set([image,extra,'textures/ui/a.png','textures/ui/b.png']),state,onLoad:map=>loads.push([...map.keys()]),onIdle:batch=>idle.push(batch),...options});
  return {textures,loads,idle,state};
};

test('a texture arrives together with its nine-slice file and is fetched once',async()=>{
  const calls=[];const {textures,loads,idle}=loader(async url=>{calls.push(relative(url));return new Response('x');});
  assert.deepEqual(await Promise.all([textures.load([image]),textures.load([image,'textures/private/mine.png'])]),[1,1]);
  assert.deepEqual(calls.sort(),[extra,image]);
  assert.deepEqual(loads,[['__vanilla__/'+image,'__vanilla__/'+extra]]);
  assert.deepEqual(idle,[{loaded:1,failed:0}]);
  assert.equal(await textures.load([image]),1);
  assert.equal(calls.length,2);assert.equal(loads.length,2,'handed over again for a project that no longer has it');
});

test('a texture on screen overtakes the ones that are only preloaded',async()=>{
  const calls=[];const {textures}=loader(async url=>{calls.push(relative(url));return new Response('x');},{concurrency:1});
  await Promise.all([textures.load(['textures/ui/a.png',image,'textures/ui/b.png'],{background:true}),textures.load(['textures/ui/b.png'])]);
  assert.deepEqual(calls.filter(path=>path.endsWith('.png')),['textures/ui/a.png','textures/ui/b.png',image]);
});

test('a failed texture is not requested again until a retry',async()=>{
  let online=false,calls=0;const {textures,state,idle}=loader(async()=>{calls++;if(!online)throw Error('offline');return new Response('x');});
  assert.equal(await textures.load(['textures/ui/a.png']),0);
  const before=calls;assert.equal(await textures.load(['textures/ui/a.png']),0);assert.equal(calls,before);
  assert.deepEqual(idle,[{loaded:0,failed:1}]);assert.ok(state.failed.has('textures/ui/a.png'));
  online=true;assert.equal(await textures.load(textures.retry()),1);assert.equal(state.failed.size,0);
});

test('a silent address is overtaken by the second one, which is then used first',async()=>{
  const calls=[],fetcher=(url,{signal})=>{calls.push(url);return url.startsWith('https://raw.')?new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Error('aborted')))):Promise.resolve(new Response('x'));};
  const options={fetcher,cache:noCache,hedge:20};
  assert.equal((await downloadOfficial(image,options)).length,1);
  const before=calls.length;await downloadOfficial(extra,options);
  assert.deepEqual(calls.slice(before).map(url=>new URL(url).host),['cdn.jsdelivr.net']);
});

test('a missing official texture is pending in the editor and only failed once it could not be read',()=>{
  const texture='textures/ui/cell_image',path=texture+'.png',files=new Map([['P/ui/a.json',bytes({})]]);
  assert.ok(officialPaths.has(path));assert.equal(textureResource(files,'P/ui/a.json',texture).pending,undefined);
  officialState.active=true;
  try{
    assert.equal(textureResource(files,'P/ui/a.json',texture).pending,true);
    assert.equal(textureResource(files,'P/ui/a.json','textures/mine/none').pending,undefined);
    officialState.failed.add(path);const failed=textureResource(files,'P/ui/a.json',texture);
    assert.equal(failed.pending,undefined);assert.match(failed.message,/没有读取成功/);
  }finally{officialState.active=false;officialState.failed.clear();}
});

test('definitions can be read alone, listing the textures of the project',async()=>{
  const calls=[],paths=['ui/ui_common.json','textures/ui/mine.png','textures/ui/vanilla.png'];
  const project=new Map([['P/ui/a.json',bytes({namespace:'a','main@common.panel':{texture:'textures/ui/mine'}})]]);
  const run=vanillaTextures=>loadOfficial(project,{index:{paths},cache:noCache,definitionsOnly:true,vanillaTextures,fetcher:async url=>{calls.push(relative(url));return new Response(JSON.stringify({namespace:'common',panel:{texture:'textures/ui/vanilla'}}));}});
  assert.deepEqual((await run(false)).textures,['textures/ui/mine.png']);
  assert.deepEqual((await run(true)).textures.sort(),['textures/ui/mine.png','textures/ui/vanilla.png']);
  assert.deepEqual([...new Set(calls)],['ui/ui_common.json']);
});
