// Spawned entities and their item containers for the script runtime. Only what a chest screen needs:
// no movement, physics or combat. Sizes come from the pack's own entity definitions.
const MAX_ENTITIES=1000,MAX_SLOTS=2048;
export function createEntityWorld({definitions={},ItemStack,itemState,dynamic,wrap,dispatch,missing}){
 const entities=new Map();let next=1,opened=null;
 class ScriptEntity{
  hasTag(tag){return this._tags.has(tag);}addTag(tag){if(this._tags.has(tag))return false;this._tags.add(tag);return true;}removeTag(tag){return this._tags.delete(tag);}getTags(){return [...this._tags];}
  teleport(location,options={}){this.location={x:location.x,y:location.y,z:location.z};if(options.dimension)this.dimension=options.dimension;}
 }
 function container(size){
  const slots=Array(size).fill(undefined),check=index=>{if(!Number.isInteger(index)||index<0||index>=size)throw Error('容器格子序号越界：'+index);};
  return {size,isValid:true,get emptySlotsCount(){return slots.filter(item=>!item).length;},getItem(index){check(index);return slots[index]?.clone();},setItem(index,item){check(index);slots[index]=item?.clone();},
   addItem(item){let left=item.amount;for(let index=0;index<size&&left>0;index++)if(!slots[index]){slots[index]=item.clone();left=0;}return left?item.clone():undefined;},clearAll(){slots.fill(undefined);},_slots:slots};
 }
 class SpawnedEntity extends ScriptEntity{
  constructor(typeId,location,dimension){super();Object.assign(this,dynamic('entity'));this.id='easysee-entity-'+next++;this.typeId=typeId;this.nameTag='';this.location={x:location.x,y:location.y,z:location.z};this.dimension=dimension;this.isValid=true;this.isSneaking=false;this._tags=new Set();const size=definitions[typeId]?.size;this._container=size?container(Math.min(MAX_SLOTS,size)):null;}
  getComponent(id){if(['inventory','minecraft:inventory'].includes(id))return this._container?{container:this._container,inventorySize:this._container.size,containerType:definitions[this.typeId].containerType}:undefined;missing('Entity.getComponent('+id+')');return undefined;}
  remove(){if(!this.isValid)return;this.isValid=false;if(this._container)this._container.isValid=false;entities.delete(this.id);if(opened?.id===this.id)opened=null;}
 }
 function spawn(typeId,location,dimension){
  if(entities.size>=MAX_ENTITIES)throw Error('模拟实体超过 '+MAX_ENTITIES+' 个');
  typeId=String(typeId?.id||typeId);if(!typeId.includes(':'))typeId='minecraft:'+typeId;
  const entity=wrap(new SpawnedEntity(typeId,location,dimension),'Entity');entities.set(entity.id,entity);return entity;
 }
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
 const list=(dimension,options={})=>[...entities.values()].filter(entity=>entity.dimension.id===dimension.id&&(!options.type||[options.type,'minecraft:'+options.type].includes(entity.typeId))&&!(options.excludeTypes||[]).includes(entity.typeId)&&(options.tags||[]).every(tag=>entity.hasTag(tag))&&!(options.excludeTags||[]).some(tag=>entity.hasTag(tag))&&(!options.name||options.name===entity.nameTag)&&(!options.location||options.maxDistance===undefined||distance(entity.location,options.location)<=options.maxDistance));
 // The container entities a player standing here would reach, nearest first.
 const inReach=player=>list(player.dimension,{location:player.location,maxDistance:7}).filter(entity=>entity._container).sort((a,b)=>distance(a.location,player.location)-distance(b.location,player.location));
 // The game titles a container after its entity: the name tag, or the name of the entity type.
 const titleOf=entity=>String(entity.nameTag||'entity.'+entity.typeId+'.name');
 const reachable=(player,title)=>inReach(player).find(entity=>title===undefined||titleOf(entity)===title);
 function open(player,entity){
  const itemStack=player.getComponent('inventory').container.getItem(player.selectedSlotIndex),payload={player,target:entity,itemStack,cancel:false};
  dispatch('before','playerInteractWithEntity',payload);if(payload.cancel||!entity.isValid)return false;
  if(opened)close(player);opened=entity;
  dispatch('after','playerInteractWithEntity',{player,target:entity,itemStack,beforeItemStack:itemStack});
  dispatch('after','entityContainerOpened',{entity,openSource:{entity:player,entitySourceType:'minecraft:player'}});return true;
 }
 function close(player){const entity=opened;if(!entity)return;opened=null;dispatch('after','entityContainerClosed',{entity,closeSource:{entity:player,entitySourceType:'minecraft:player'}});}
 // Pressing a slot moves its stack to the player's inventory, as button.container_auto_place does.
 function take(player,index){
  if(!opened)throw Error('没有打开的实体箱子');if(!Number.isInteger(index)||index<0||index>=opened._container.size)throw Error('容器格子序号越界：'+index);
  const item=opened._container.getItem(index);if(!item)return false;
  const left=player.getComponent('inventory').container.addItem(item);if(left?.amount===item.amount)return false;
  opened._container.setItem(index,left);dispatch('after','playerInventoryItemChange',{player,itemStack:item,beforeItemStack:undefined,slot:player.selectedSlotIndex,inventoryType:'Inventory'});return true;
 }
 function state(){
  if(!opened)return null;const items=opened._container._slots.map(item=>item?{name:String(item.nameTag??''),count:item.amount,typeId:item.typeId}:null);while(items.length&&!items.at(-1))items.pop();
  return {id:opened.id,typeId:opened.typeId,title:titleOf(opened),size:opened._container.size,items};
 }
 return {ScriptEntity,spawn,list,reachable,open,close,take,state,get:id=>entities.get(id),clear(){for(const entity of [...entities.values()])entity.remove();}};
}
