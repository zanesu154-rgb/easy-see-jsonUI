export const ruleList=value=>Array.isArray(value)?value:value&&typeof value==='object'?[value]:[];
export function variableRules(obj){
 let rules=[...ruleList(obj.variables)];
 for(const mod of Array.isArray(obj.modifications)?obj.modifications:[]){
  if(mod?.array_name!=='variables')continue;
  const added=ruleList(mod.value);
  if(mod.operation==='insert_front')rules=[...added,...rules];
  else if(mod.operation==='insert_back')rules.push(...added);
 }
 return rules;
}
export function simulationVariables(sim={}){
 const pocket=sim.pocketScreen??sim.touch??false;
 return {'$container_title':sim.containerTitle??'普通箱子','$actionbar_text':sim.actionbar||'动作栏文字','$pocket_edition':sim.pocketEdition??pocket,'$pocket_screen':pocket,'$desktop_screen':!pocket,'$touch':sim.touch??pocket,'#title_text':sim.formTitle??'','#text':sim.formTitle??'',...sim.variables,...sim.bindings};
}
