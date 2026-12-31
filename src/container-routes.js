import {parse,nodes} from './core.js';
import {variableRules} from './conditional-variables.js';
import {resolveSceneRoot} from './resolver.js';
import {withNamespace} from './engine/namespace.js';
import {isVanilla} from './resources.js';
export function containerRoutes(files){
 const roots=[];
 for(const [file,bytes]of files){
  if(isVanilla(file)||!/\.json$/i.test(file)||file.includes('/textures/'))continue;
  const data=withNamespace(file,parse(new TextDecoder().decode(bytes)).data);
  for(const node of nodes(data).filter(n=>!n.parent)){
   const rules=variableRules(node.obj);if(!rules.some(rule=>rule?.$screen_content))continue;
   const screen={file,node,namespace:data.namespace||'',id:file+'::'+node.id,triggers:[],links:[],insertions:[]};
   const titles=[...new Set(rules.flatMap(rule=>[...String(rule.requires||'').matchAll(/=\s*(['"])([^'"]*)\1/g)].map(match=>match[2])))];
   const samples=[{title:'普通箱子',label:/chest|barrel|shulker/.test(node.name)?'普通箱子':'默认界面'},...titles.map(title=>({title,label:'标题 = '+title}))];
   const branches=samples.map(({title,label})=>{
    const content=resolveSceneRoot(files,file,{containerTitle:title},node.name)?.$screen_content;
    return {id:screen.id+'::container:'+title,kind:'container',screen,node,sample:title,label:label+(content?' → '+content:''),content,links:[],expression:rules.map(rule=>rule.requires).filter(Boolean).join('；')};
   });
   roots.push({screen,branches});
  }
 }
 return roots;
}
