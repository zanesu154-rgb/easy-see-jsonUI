import {test,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {resolveProject,resolveScene} from '../src/resolver.js';
import {applyModification} from '../src/engine/modifications.js';
import {resolveSize} from '../src/engine/size.js';
import {nineSlice,sliceRects} from '../src/engine/nine-slice.js';
import {languageTexts,localize,parseLang} from '../src/engine/language.js';
import {packStack,setPackOrder} from '../src/engine/packs.js';
import {orderedPacks,moveUp} from '../src/pack-order.js';
import {EditSession} from '../src/edit-session.js';
import {expression} from '../src/expression.js';
import {textureStyle} from '../src/texture-style.js';
import {textureResource} from '../src/resources.js';
import {layoutScene} from '../src/layout.js';
import {nodes,at} from '../src/core.js';

const bytes=value=>new TextEncoder().encode(typeof value==='string'?value:JSON.stringify(value));
const pack=entries=>new Map(Object.entries(entries).map(([path,value])=>[path,bytes(value)]));
const names=control=>control.controls.flatMap(entry=>Object.keys(entry));
const layout=(files,file,root,options={})=>{
 const resolved=resolveScene(files,file,{},root),ns=nodes({[root]:resolved.data[root]});
 const scene=layoutScene(ns,JSON.stringify([root]),{width:640,height:360,mode:'preview',...options});
 return {resolved,ns,scene,find:name=>{const node=ns.find(n=>n.name.split('@')[0]===name);return {node,rect:scene.rects.get(node.id),runtime:scene.runtime.get(node.id)};}};
};
afterEach(()=>setPackOrder([]));

const vanillaHud={namespace:'hud',root_panel:{type:'panel',size:['100%','100%'],controls:[{'title@hud.title':{}},{bar:{type:'panel'}}]},title:{type:'label',text:'原版',layer:1}};

test('controls inserted with modifications join the vanilla screen and stay editable at their source',()=>{
 const source={namespace:'hud',root_panel:{modifications:[{array_name:'controls',operation:'insert_front',value:[{badge:{type:'image',size:[20,20]}}]}]}};
 const files=pack({'RP/ui/hud_screen.json':source,'__vanilla__/ui/hud_screen.json':vanillaHud});
 const {resolved,find}=layout(files,'RP/ui/hud_screen.json','root_panel');
 assert.deepEqual(names(resolved.data.root_panel),['badge','title@hud.title','bar']);
 assert.equal(find('badge').rect.w,20);assert.equal(find('title').runtime.text,'原版');
 const badge=resolved.origins.get(find('badge').node.id);
 assert.equal(badge.file,'RP/ui/hud_screen.json');assert.deepEqual(at(source,badge.path),{type:'image',size:[20,20]});
 assert.equal(resolved.origins.get(find('bar').node.id).file,'__vanilla__/ui/hud_screen.json');
 assert.equal(resolved.issues.length,0);
});

test('modifying a definition that is not loaded is reported instead of leaving a silent blank',()=>{
 const files=pack({'RP/ui/hud_screen.json':{namespace:'hud',root_panel:{modifications:[{array_name:'controls',operation:'remove',control_name:'bar'}]}}});
 const messages=resolveProject(files,'RP/ui/hud_screen.json').issues.map(issue=>issue.message);
 assert.ok(messages.some(message=>message.includes('未找到被修改的原定义：hud.root_panel')));
 assert.ok(messages.some(message=>message.includes('remove 找不到目标')));
});

test('every modification operation edits the list in place',()=>{
 const items=['a','b','c'].map(name=>({value:{[name+'@x.y']:{}}})),wrap=value=>({value});
 const run=mod=>{const result=applyModification(items,mod,wrap);assert.equal(result.error,undefined);return result.items.map(item=>Object.keys(item.value)[0][0]).join('');};
 const n=[{n:{}}];
 assert.equal(run({operation:'insert_front',value:n}),'nabc');assert.equal(run({operation:'insert_back',value:n}),'abcn');
 assert.equal(run({operation:'insert_before',control_name:'b',value:n}),'anbc');assert.equal(run({operation:'insert_after',control_name:'b',value:n}),'abnc');
 assert.equal(run({operation:'move_front',control_name:'c'}),'cab');assert.equal(run({operation:'move_back',control_name:'a'}),'bca');
 assert.equal(run({operation:'move_before',control_name:'a',target:'c'}),'cab');assert.equal(run({operation:'move_after',control_name:'c',target:'a'}),'bca');
 assert.equal(run({operation:'swap',control_name:'a',target:'c'}),'cba');assert.equal(run({operation:'replace',control_name:'b',value:n}),'anc');assert.equal(run({operation:'remove',control_name:'b'}),'ac');
 assert.match(applyModification(items,{operation:'explode'},wrap).error,/未知/);
 const bindings=[{value:{binding_name:'#a'}},{value:{binding_name:'#b'}}];
 assert.deepEqual(applyModification(bindings,{operation:'remove',where:{binding_name:'#a'}},wrap).items,[bindings[1]]);
});

test('partial overrides keep the vanilla type, children and template',()=>{
 const files=pack({'RP/ui/hud_screen.json':{namespace:'hud',title:{layer:9}},'__vanilla__/ui/hud_screen.json':vanillaHud});
 const own=resolveProject(files,'RP/ui/hud_screen.json').data.title;
 assert.deepEqual([own.type,own.text,own.layer],['label','原版',9]);
 const used=resolveProject(files,'__vanilla__/ui/hud_screen.json').data.root_panel.controls[0]['title@hud.title'];
 assert.equal(used.layer,9);
 const extended=pack({'RP/ui/hud_screen.json':{namespace:'hud','title@hud.title':{alpha:.5}},'__vanilla__/ui/hud_screen.json':vanillaHud});
 const result=resolveProject(extended,'RP/ui/hud_screen.json');
 assert.equal(result.data['title@hud.title'].text,'原版');assert.equal(result.issues.length,0);
});

test('pack order decides which override and texture win',()=>{
 const manifest=name=>({header:{name}});
 const files=pack({'A/manifest.json':manifest('A'),'A/ui/x.json':{namespace:'x',box:{type:'panel',layer:1}},'A/textures/t.png':'a','B/manifest.json':manifest('B'),'B/ui/x.json':{namespace:'x',box:{layer:2}},'B/textures/t.png':'b','C/manifest.json':manifest('C'),'C/ui/y.json':{namespace:'y','use@x.box':{}}});
 assert.deepEqual(packStack(files),['A','B','C']);
 assert.equal(resolveProject(files,'C/ui/y.json').data['use@x.box'].layer,1);assert.equal(textureResource(files,'C/ui/y.json','textures/t').path,'A/textures/t.png');
 const reordered=new Map(files);setPackOrder(['B','A']);
 assert.equal(resolveProject(reordered,'C/ui/y.json').data['use@x.box'].layer,2);assert.equal(resolveProject(reordered,'C/ui/y.json').data['use@x.box'].type,'panel');
 assert.equal(textureResource(reordered,'C/ui/y.json','textures/t').path,'B/textures/t.png');
});

test('the order list leaves out behaviour packs',()=>{
 const files=pack({'BP/manifest.json':{},'BP/texts/zh_CN.lang':'a=b','BP/scripts/ui/chest.js':'x','RP/manifest.json':{},'RP/ui/x.json':{namespace:'x'},'Q/manifest.json':{},'Q/ui/y.json':{namespace:'y'}});
 assert.deepEqual(orderedPacks(files),['RP','Q']);assert.deepEqual(moveUp(['RP','Q'],1),['Q','RP']);
});

test('pack order is kept in project settings',()=>{
 const session=new EditSession();session.packOrder=['B','A'];
 const loaded=new EditSession();loaded.loadSettings(session.settings());assert.deepEqual(loaded.packOrder,['B','A']);
 assert.throws(()=>loaded.loadSettings('{"version":1,"generatedFiles":{},"packOrder":[1]}'),/顺序/);
});

test('variables pass through nested templates under the same name',()=>{
 const files=pack({'RP/ui/t.json':{namespace:'t',inner:{type:'label',text:'$text'},middle:{'$text|default':'默认',controls:[{'inner@t.inner':{$text:'$text'}}]},main:{controls:[{'given@t.middle':{$text:'你好'}},{'plain@t.middle':{}}]}}});
 const {data,issues}=resolveProject(files,'RP/ui/t.json'),text=i=>Object.values(data.main.controls[i])[0].controls[0]['inner@t.inner'].text;
 assert.equal(text(0),'你好');assert.equal(text(1),'默认');assert.equal(issues.length,0);
});

test('variables that really refer to each other are still reported',()=>{
 const files=pack({'RP/ui/t.json':{namespace:'t',main:{$a:'$b',$b:'$a',text:'$a'}}});
 assert.ok(resolveProject(files,'RP/ui/t.json').issues.some(issue=>issue.message.includes('变量循环')));
});

test('requires rules and variable expressions apply to every screen',()=>{
 const files=pack({'RP/ui/t.json':{namespace:'t',main:{type:'panel',$big:false,$gap:3,variables:[{requires:'$big',$size:[100,100]},{requires:'(not $big)',$size:[50,50]}],controls:[{box:{type:'image',size:'$size',offset:['($gap + 2)',0]}},{gone:{type:'image',ignored:'(not $big)'}},{hidden:{type:'image',visible:'($big or false)'}}]}}});
 const {find}=layout(files,'RP/ui/t.json','main');
 assert.deepEqual([find('box').rect.w,find('box').rect.x],[50,640/2-25+5]);
 assert.equal(find('gone').rect,undefined);assert.equal(find('hidden').rect,undefined);
});

test('platform flags are off unless a pack sets them, and unquoted words compare as text',()=>{
 const files=pack({'RP/ui/t.json':{namespace:'t',main:{$size:'small',a:1,controls:[{edu:{ignored:'(not $education_edition)'}},{small:{ignored:'(not ($size = small))'}}]}}});
 const {main}=resolveProject(files,'RP/ui/t.json').data;
 assert.equal(main.controls[0].edu.ignored,true);assert.equal(main.controls[1].small.ignored,false);
 assert.ok(expression('alert(1)').error);
});

test('sizes accept several terms and own, child and sibling units',()=>{
 assert.equal(resolveSize('50% + 10% - 4px',{'%':200}),116);assert.equal(resolveSize('100%c+2',{'%c':30}),32);
 assert.equal(resolveSize('-5px',{}),-5);assert.equal(resolveSize('$width',{},7),7);assert.equal(resolveSize('10 20',{},7),7);
 const files=pack({'RP/ui/t.json':{namespace:'t',main:{type:'panel',size:[200,100],controls:[{square:{type:'image',size:[40,'100%x']}},{half:{type:'image',size:['50%y',30]}},{same:{type:'image',size:[30,'100%sm']}},{column:{type:'stack_panel',size:['100%cm','100%c + 4px'],controls:[{one:{type:'image',size:[10,8]}},{two:{type:'image',size:[16,6]}}]}}]}}});
 const {find}=layout(files,'RP/ui/t.json','main'),size=name=>{const {w,h}=find(name).rect;return [w,h];};
 assert.deepEqual(size('square'),[40,40]);assert.deepEqual(size('half'),[15,30]);assert.deepEqual(size('same'),[30,40]);assert.deepEqual(size('column'),[16,18]);
});

test('nine-slice accepts four edges and separates image pixels from GUI units',()=>{
 const slice=nineSlice({nineslice_size:[7,23,8,8],base_size:[17,33]},[34,66]);
 const rects=sliceRects(slice,[34,66],100,80);assert.equal(rects.length,9);
 assert.deepEqual(rects[0],{sx:0,sy:0,sw:14,sh:46,x:0,y:0,w:7,h:23});assert.equal(rects.at(-1).x,92);assert.equal(rects.at(-1).y,72);
 assert.equal(nineSlice({nineslice_size:0},[16,16]),null);
 const png=new Uint8Array(24);png.set([137,80,78,71]);const view=new DataView(png.buffer);view.setUint32(16,34);view.setUint32(20,66);
 const files=new Map([['RP/textures/a.png',png],['RP/textures/a.json',bytes({nineslice_size:[7,23,8,8],base_size:[17,33]})]]);
 const style=textureStyle(files,'RP/textures/a.png',{},{w:100,h:80},'x');
 assert.equal(style.borderImageSlice,'46 16 16 14 fill');assert.equal(style.borderImageWidth,'23px 8px 8px 7px');
});

test('labels use language files, with packs over vanilla and Chinese over English',()=>{
 assert.equal(parseLang('## note\na.b=值\t## comment\nc=x=y').get('a.b'),'值');
 const files=pack({'RP/ui/t.json':{namespace:'t',main:{type:'panel',controls:[{one:{type:'label',text:'my.title'}},{raw:{type:'label',text:'my.title',localize:false}}]}},'RP/texts/zh_CN.lang':'my.title=标题','__vanilla__/texts/zh_CN.lang':'my.title=旧\ngui.ok=确定','RP/texts/en_US.lang':'my.title=Title\nonly.en=English'});
 const texts=languageTexts(files),{find}=layout(files,'RP/ui/t.json','main',{texts});
 assert.equal(find('one').runtime.text,'标题');assert.equal(find('raw').runtime.text,'my.title');
 assert.equal(localize(texts,'only.en'),'English');assert.equal(localize(texts,'按 %gui.ok，进度 50%'),'按 确定，进度 50%');
});
