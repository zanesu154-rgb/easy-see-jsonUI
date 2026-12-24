// What an element that belongs to a container index is for. The kind comes from how the control is built;
// the use is only told by names, so it is reported with the name it was read from.

const PLAYER=/^(?:hotbar|inventory|combined_hotbar_and_inventory|armor|offhand|cursor|recipe_book|bundle)\w*$/;
const TAKES=/^button\.container_(?:take|place|auto_place)/;
const word=words=>new RegExp('(?:^|[^a-z])(?:'+words+')s?\\d*(?=$|[^a-z])','i');

const SLOT_ROLES=[
 ['upgrade',word('upgrade')],
 ['fuel',word('fuel')],
 ['output',word('output|result|product|out')],
 ['input',word('input|ingredient|catalyst|material|reagent|in')],
];
const GAUGES=[
 ['energy',word('energy|power|battery')],
 ['gas',word('gas')],
 ['liquid',word('liquid|fluid|water|lava|tank')],
 ['experience',word('xp|experience')],
 ['fuel',word('fuel|burn|flame|fire')],
 ['progress',word('progress|arrow')],
];
const DIRECTIONS=SLOT_ROLES.slice(2);

/** First name, innermost first, that one of the rules recognises. A control's own name says more than its template's. */
function match(names,rules){
 for(const name of names)for(const part of name.split('@'))for(const [value,rule]of rules)if(rule.test(part))return {value,name};
 return null;
}

/** Slots and pictures are both drawn as items; only the buttons of a slot move them. */
const movesItems=objects=>objects.some(obj=>Array.isArray(obj.button_mappings)&&obj.button_mappings.some(mapping=>TAKES.test(String(mapping?.to_button_id))));

/** The kind of an element: slot, gauge (an item drawn as a picture), button or text. Null when it shows nothing of the container. */
function elementKind(objects){
 if(objects.some(obj=>obj.type==='custom'&&obj.renderer==='inventory_item_renderer'))return movesItems(objects)?'slot':'gauge';
 if(objects.some(obj=>obj.type==='button'))return 'button';
 if(objects.some(obj=>obj.type==='label'))return 'text';
 return null;
}

/** `names` run from the element outwards; `textures` are the pictures drawn inside it. */
function elementRole(kind,{collection='',names=[],textures=[]}){
 if(kind==='slot'){
  if(PLAYER.test(collection))return {role:'player',reason:'集合 '+collection+' 属于玩家背包'};
  const named=match(names,SLOT_ROLES);if(named)return {role:named.value,reason:'控件名 '+named.name};
  const drawn=match(textures.map(path=>path.split('/').pop()),SLOT_ROLES);if(drawn)return {role:drawn.value,reason:'格子贴图 '+drawn.name};
  return {role:'unknown',reason:'控件名和贴图都没有说明用途'};
 }
 if(kind==='gauge'){
  const medium=match(names,GAUGES),direction=match(names,DIRECTIONS);
  const result=medium?{role:medium.value,reason:'控件名 '+medium.name}:{role:'unknown',reason:'只显示物品图标，控件名没有说明含义'};
  return direction?{...result,direction:direction.value}:result;
 }
 return {};
}

const outwards=node=>{const names=[];for(let at=node;at;at=at.parent)names.push(at.name);return names;};

/** Reads what the controls of one laid-out screen show of the container. `list` comes from `nodes`, `runtime` from `layoutScene`. */
export function elementReader(list,runtime){
 const children=new Map();
 for(const node of list)if(node.parent){const id=node.parent.id,known=children.get(id);if(known)known.push(node);else children.set(id,[node]);}
 const inside=node=>[node,...(children.get(node.id)||[]).flatMap(inside)];
 const indexOf=node=>runtime.get(node.id)?._containerIndex??node.obj.collection_index;
 const describe=node=>{
  const state=runtime.get(node.id),index=indexOf(node);
  if(!Number.isInteger(index))return null;
  // A frame can read one item for itself and still hold the slots of others; those are the elements then.
  const parts=inside(node);if(parts.some(part=>{const own=indexOf(part);return Number.isInteger(own)&&own!==index;}))return null;
  const objects=parts.map(part=>runtime.get(part.id)||part.obj),kind=elementKind(objects);if(!kind)return null;
  const collection=state?._context?._collectionName||null;
  const textures=objects.filter(obj=>obj.type==='image'&&typeof obj.texture==='string').map(obj=>obj.texture);
  return {name:node.name.split('@')[0],kind,...elementRole(kind,{collection:collection||'',names:outwards(node),textures}),collection,index};
 };
 return {
  describe,
  children:node=>children.get(node.id)||[],
  /** The element a control belongs to, which is the outermost one around it. */
  around(node){let found=null;for(let at=node;at;at=at.parent){const element=describe(at);if(element)found={node:at,element};}return found;},
 };
}

const SLOT_LABELS={input:'材料格',output:'产物格',fuel:'燃料格',upgrade:'升级格',player:'玩家背包格',unknown:'用途未知的格子'};
const GAUGE_LABELS={energy:'能量条',liquid:'液体槽',gas:'气体槽',experience:'经验槽',fuel:'燃料进度',progress:'进度显示',unknown:'用物品图标显示的画面'};
const DIRECTION_LABELS={input:'材料',output:'产物'};

/** Short Chinese name of an element for people. */
export function elementLabel({kind,role,direction}){
 if(kind==='slot')return SLOT_LABELS[role];
 if(kind==='gauge')return GAUGE_LABELS[role]+(direction?'（'+DIRECTION_LABELS[direction]+'）':'');
 return kind==='button'?'按钮':'文字';
}
