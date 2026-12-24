import test from 'node:test';
import assert from 'node:assert/strict';
import {containerRoutes} from '../src/container-routes.js';
import {resolveScene,resolveSceneRoot} from '../src/resolver.js';
import {applyVariables,evaluate,flatScope} from '../src/engine/variables.js';
import {nameRules} from '../src/name-rules.js';

const pack=entries=>new Map(Object.entries(entries).map(([path,value])=>[path,new TextEncoder().encode(JSON.stringify(value))]));

test('an inner scope sees outer variables, and changes stay inside it',()=>{
 const outer=applyVariables({'$a':1,'#text':'hi'},{'$b|default':2}),inner=applyVariables(outer,{'$a':3,'$b|default':9,'$c':'$a'});
 assert.deepEqual(flatScope(inner),{'$a':3,'#text':'hi',$b:2,$c:3});
 assert.deepEqual(flatScope(outer),{'$a':1,'#text':'hi',$b:2});
 assert.equal(applyVariables(inner,{type:'panel'}),inner);
 assert.deepEqual(evaluate("(#text = 'hi')",inner),{value:true});
});

test('a control repeats only the variables it assigns',()=>{
 const files=pack({'RP/ui/a.json':{namespace:'a',main:{type:'panel',$one:1,$two:2,controls:[{same:{type:'panel',$one:1}},{other:{type:'panel',$two:5}}]}}});
 const [same,other]=resolveScene(files,'RP/ui/a.json',{},'main').data.main.controls;
 assert.deepEqual(same.same,{type:'panel',$one:1});assert.deepEqual(other.other,{type:'panel',$two:5});
});

test('the root of a scene can be read without its children and says which content a title opens',()=>{
 const files=pack({'RP/ui/chest_screen.json':{namespace:'chest',small_chest_screen:{type:'screen',$screen_content:'chest.plain',controls:[{'c@$screen_content':{}}],variables:[{requires:"($container_title = 'x')",$screen_content:'chest.special'}]},plain:{type:'panel'},special:{type:'panel'}}});
 const file='RP/ui/chest_screen.json',root=resolveSceneRoot(files,file,{containerTitle:'x'},'small_chest_screen');
 assert.equal(root.$screen_content,'chest.special');
 assert.equal(root.$screen_content,resolveScene(files,file,{containerTitle:'x'},'small_chest_screen').data.small_chest_screen.$screen_content);
 assert.equal(root.controls,undefined);
 assert.deepEqual(containerRoutes(files)[0].branches.map(branch=>branch.content),['chest.plain','chest.special']);
});

test('title rules use the nearest value of a variable',()=>{
 const rule=name=>({bindings:[{source_property_name:'(#title_text = $name)'}],...(name?{$name:name}:{})});
 const names=nameRules({"$name|default":"'outer'",controls:[{a:rule("'inner'")},{b:rule()}]}).map(item=>item.name);
 assert.deepEqual(names,['inner','outer']);
});
