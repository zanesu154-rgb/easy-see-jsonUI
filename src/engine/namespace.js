import {vanillaRootIndex} from '../vanilla-root-index.js';

// A pack file at the path of a game file is merged into it, so it may leave the namespace out.
export function withNamespace(file,data){
 if(!data||typeof data!=='object'||Array.isArray(data)||data.namespace)return data;
 const match=/(?:^|\/)ui\/(.+)$/.exec(file),known=match&&vanillaRootIndex.files[match[1].split('/').at(-1)];
 return known?{namespace:known.namespace,...data}:data;
}
