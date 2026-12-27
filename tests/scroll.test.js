import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runtimeObject} from '../src/bindings.js';
import {nodes} from '../src/core.js';
import {layoutScene} from '../src/layout.js';
import {presentScene} from '../src/scene-presentation.js';
import {scrollViews,scrolledRects,scrollViewAt,clampScroll} from '../src/scroll.js';
import {nineSlice,sliceRects} from '../src/engine/nine-slice.js';
const top={anchor_from:'top_left',anchor_to:'top_left'};
const view=(height,extra={})=>({type:'scroll_view',...top,size:[100,100],scroll_view_port:'port',scroll_content:'content',scrollbar_box:'box',...extra,controls:[
 {port:{type:'panel',...top,size:[90,100],clips_children:true,controls:[{content:{type:'panel',...top,size:[90,height],controls:[{row:{type:'panel',...top,size:[90,10],offset:[0,150]}}]}}]}},
 {track:{type:'scroll_track',anchor_from:'top_right',anchor_to:'top_right',size:[10,100],controls:[{box:{type:'scrollbar_box',...top,size:['100%','100%']}}]}}]});
const scene=controls=>{const ns=nodes({main:{type:'panel',size:[100,100],controls}}),s=layoutScene(ns,ns[0].id,{width:100,height:100,mode:'preview'});return {ns,s,views:scrollViews(ns,s),id:name=>ns.find(n=>n.name===name).id};};
test('scrolling moves the content and the box within their limits',()=>{
 const {ns,s,views:[v],id}=scene([{list:view(200)}]);
 assert.equal(v.range,100);assert.equal(v.travel,50);
 assert.equal(scrolledRects(ns,s.rects,[v],new Map()),s.rects);
 const moved=scrolledRects(ns,s.rects,[v],new Map([[v.id,40]]));
 assert.equal(moved.get(id('row')).y,110);assert.equal(moved.get(id('box')).y,20);assert.equal(moved.get(id('port')).y,0);
 const end=scrolledRects(ns,s.rects,[v],new Map([[v.id,999]]));assert.equal(end.get(id('content')).y,-100);assert.equal(end.get(id('box')).y,50);
 assert.equal(clampScroll(v,-5),0);
});
test('content that fits does not scroll',()=>{const {views:[v]}=scene([{list:view(80)}]);assert.equal(v.range,0);});
test('a dialog above the list takes the input until it is hidden',()=>{
 const {ns,s,views,id}=scene([{list:view(200)},{dialog:{type:'scroll_view',...top,size:[50,50],layer:5}}]);
 const at=(x,y)=>scrollViewAt(views,presentScene(ns,s),x,y)?.id;
 assert.equal(at(10,10),id('dialog'));assert.equal(at(80,80),id('list'));assert.equal(at(200,10),undefined);
 s.runtime.get(id('dialog'))._animationHidden=true;assert.equal(at(10,10),id('list'));
});
test('textures whose borders leave no centre are still filled',()=>{
 assert.equal(nineSlice({nineslice_size:1,base_size:[2,2]},[2,2]),null);
 const slice=nineSlice({nineslice_size:[4,8,4,8]},[20,16]);
 assert.deepEqual(slice.cuts,[4,7,4,8]);assert.equal(sliceRects(slice,[20,16],60,40).length,9);
});
test('dialogs that only the game opens stay closed unless simulated',()=>{
 const dialog={type:'image',bindings:[{binding_name:'#reset_modal_visible',binding_name_override:'#visible'}]};
 assert.equal(runtimeObject(dialog).visible,false);assert.equal(runtimeObject(dialog,undefined,{bindings:{'#reset_modal_visible':true}}).visible,true);
});
test('the bar of a list whose content fits is hidden unless the list always wants it',()=>{
 const bar=(height,extra)=>{const {ns,s,id}=scene([{list:view(height,extra)}]),shown=presentScene(ns,s);return ['track','box','content'].map(name=>shown.get(id(name)).visible);};
 assert.deepEqual(bar(80),[false,false,true]);assert.deepEqual(bar(200),[true,true,true]);assert.deepEqual(bar(80,{scrollbar_always_visible:true}),[true,true,true]);
});
