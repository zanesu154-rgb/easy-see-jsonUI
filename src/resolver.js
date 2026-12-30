import {cached} from './cache.js';
import {simulationVariables} from './conditional-variables.js';
import {definitionLayers,documents} from './engine/documents.js';
import {expandDocument,routesContent} from './engine/expand.js';

function remember(files,name,key,limit,build){
 const cache=cached(files,name,()=>new Map());
 if(!cache.has(key)){if(cache.size>=limit)cache.delete(cache.keys().next().value);cache.set(key,build());}
 return cache.get(key);
}
// Only container screens receive a simulated title; elsewhere it would replace the screen's own default.
function sceneContext(files,file,rootName,simulation){
 const context=simulationVariables(simulation),root=documents(files).docs.get(file)?.[rootName];
 if(!root||!routesContent(root))delete context.$container_title;
 return context;
}

// Resolve an explicit template without expanding every root in its file.
export function resolveTemplate(files,file,reference,options={}){
 if(typeof reference!=='string')return;
 const ref=reference.split('@').at(-1);if(!/^[\w:-]+\.[\w-]+$/.test(ref))return;
 const target=definitionLayers(files,ref,file).layers.at(-1);
 if(!target)return;
 const resolved=resolveProject(files,target.file,{...options,rootName:target.name});
 return {file:target.file,name:target.name,obj:resolved.data[target.name],origins:resolved.origins};
}
export function resolveProject(files,file,{rootName,context}={}){
 const scope=context||simulationVariables();if(!context)delete scope.$container_title;
 return remember(files,rootName?'resolved-roots':'resolved-documents',JSON.stringify([file,rootName,scope]),rootName?512:256,()=>expandDocument(files,file,{rootName,context:scope}));
}
export function resolveScene(files,file,simulation={},rootName){
 const raw=documents(files).docs.get(file);
 if(!raw?.[rootName])return resolveProject(files,file);
 const context=sceneContext(files,file,rootName,simulation);
 return remember(files,'resolved-scenes',JSON.stringify([file,rootName,context]),12,()=>expandDocument(files,file,{rootName,context}));
}

/** Only the root control of a scene, without its children: enough to see which content a title opens. */
export function resolveSceneRoot(files,file,simulation,rootName){
 return expandDocument(files,file,{rootName,context:sceneContext(files,file,rootName,simulation),shallow:true}).data[rootName];
}
