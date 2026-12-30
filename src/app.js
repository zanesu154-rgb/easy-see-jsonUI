import {inputControls} from './input-controls.js';
import {placeSlider} from './form-inputs.js';
import {PlayerSaves,normalizePlayerState,playerStateSignature} from './player-saves.js';
import {PlayerStatePanel} from './player-state-panel.js';
import {mergeObservations} from './player-fields.js';
import {PlayerPreviewCatalog,playerCardSimulation} from './player-previews.js';
import {EditorShell} from './editor-shell.js';
import {scriptHudScreen} from './script-output.js';
import {ScriptControls,renderRuntimeForm} from './script-controls.js';
import {sampleCatalog} from './state-samples.js';
import {StateSampleControls} from './state-sample-controls.js';
import {cached,forget} from './cache.js';
import {itemStyle,rendererTexture} from './item-icons.js';
import {routePages,applyPage,containerSimulation,packContent} from './container-samples.js';
import {previewReadiness} from './preview-readiness.js';
import {hudSample} from './hud-samples.js';
import {Playback} from './playback.js';
import {Comparison} from './comparison.js';
import {Presets,validateSimulation} from './presets.js';
import {renderFields,renderMatrix,buttonComparisons} from './simulation-studio.js';
import {controlBudget} from './control-budget.js';
import {appendPhysicalFiles} from './physical-files.js';
import {fieldSample} from './form-titles.js';
import {interfaceCards} from './interface-cards.js';
import {navigationModel,interfaceCategory,routeForTitle,routeForSelection,routeMatches,titleSample,searchControls} from './navigation.js';
import {interfaceTree} from './navigation-view.js';
import {editValue,sourceInput} from './source-edit.js';
import {EditSession,isEditorFile} from './edit-session.js';
import {lineChanges,decodeText} from './export-diff.js';
import {presentScene,clipInsets,pointInRect,pickOrder} from './scene-presentation.js';
import {elementReader,elementLabel} from './engine/roles.js';
import {scrollViews,scrolledRects,scrollViewAt,clampScroll} from './scroll.js';
import {PreviewFont} from './preview-font.js';
import {collectionStats} from './collection-stats.js';
import {restingOffsets} from './animations.js';
import {paintGameText} from './text-layout.js';
import {SourceDrafts} from './source-drafts.js';
import {mergeImport} from './import-resources.js';
import {layoutScene} from './layout.js';
import {sceneIssues} from './diagnostics.js';
import {renderIssues} from './issue-list.js';
import {textureStyle} from './texture-style.js';
import {stripFormatting} from './text.js';
import {fontMetrics,FONT_SIZES} from './font.js';
import {installButtonStates} from './button-states.js';
import {formButtons,instantiateCollections} from './collections.js';
import {officialCache} from './official-resources.js';
import {OfficialTextures} from './official-textures.js';
import {officialState} from './official-paths.js';
import {showMissingTexture} from './missing-texture.js';
import {projectResourcePaths,removeShadowedVanilla,resourcePath,sweepOfficial} from './resource-overrides.js';
import {loadOfficial,OFFICIAL_REF} from './official-resources.js';
import {isVanilla,installVanilla,textureResource} from './resources.js';
import {desktopViewport,fitScale,sceneForForm,titleForScene} from './scene.js';
import {textRuns} from './text.js';
import {texturePath} from './runtime.js';
import {invalidate} from './cache.js';
import {resolveProject,resolveScene} from './resolver.js';
import {screens} from './project.js';
import {parse,nodes,at} from './core.js';
import {setPackOrder} from './engine/packs.js';
import {languageTexts,localize} from './engine/language.js';
import {renderPackOrder} from './pack-order.js';
const sourceDrafts=new SourceDrafts();
const previewFont=new PreviewFont();
const editSession=new EditSession();
const sourceApplications=new Map();
const routePresets=new Map();
const presets=new Presets();
const playerSaves=new PlayerSaves();
let showHudExamples=true, projectName='', dependencyNames=[];
let playerPreviewTimer=0,playerPreviewGeneration=0,playerPreviewNeeded=false,lastPlayerEntry='';
let sceneInfo=null,currentInstances=null,currentResolved=null,previewSceneKey='';
let sceneNodes=[],navigationOrigin=null,lastPick=null,homeVisible=false,homeModel=null,sidebarModel=null,lastIssues=[];
const $=id=>document.getElementById(id);let files=new Map(),current='',selection='',history=[],future=[],expanded=new Set(),mode='preview',activeForm=null,simulation={},runtimeNodes=new Map(),appendImport=false;
const shell=new EditorShell({onMode:workspaceModeChanged,onInspect:()=>renderStudio(),onHudExamples:enabled=>{
 showHudExamples=enabled;
 homeModel=null;sidebarModel=null;
 renderHome();renderViewNavigation();
},onPlayer:()=>{if(scriptRuntime.playing){scriptRuntime.playing=false;scriptRuntime.stateMessage='已暂停脚本，修改状态后会重新预览。';scriptRuntime.update();}}});
let applyingSample=false;
const stateSamples=new StateSampleControls($('stateSamples'),{onApply:(value,options)=>{applyingSample=true;try{applySimulation(value);if(options.restoreDraft!==undefined)$('simulation').value=options.restoreDraft;}finally{applyingSample=false;}},onError:toast,getDraft:()=>$('simulation').value});
let runtimeOpen=false,runtimeForm=null,runtimeContainer=null,runtimeHud=null,runtimeBase=null,runtimeReturn=null,runtimePending=false,runtimeDisplayKey='',runtimeTick=0,runtimeVisualKey='',runtimeSceneTick=0;
const scriptRuntime=new ScriptControls($('scriptRuntime'),{
 onOutput:receiveScriptOutput,onSource:showScript,statusBar:$('scriptRunStatus'),getWorking:entry=>playerSaves.current(entry),onSnapshot:rememberPlayerState,
 onStart:()=>{runtimeBase={simulation:structuredClone(simulation),mode,activeForm,current,selection,homeVisible,navigationOrigin,draft:$('simulation').value,animation:$('animationEnabled').checked,dual:$('dualPreview').checked};playback.pause();$('dualPreview').checked=false;runtimeTick=0;runtimeVisualKey='';runtimeSceneTick=0;runtimeDisplayKey='';},
 onStop:()=>{clearTimeout(playerPreviewTimer);playerPreviewGeneration++;playerPreviewNeeded=false;playerPreviews.stop();if(playerPreviews.cache.status==='loading')playerPreviews.invalidate('idle');runtimeForm=null;runtimeContainer=null;runtimeHud=null;runtimeReturn=null;runtimeDisplayKey='';renderRuntimeForm($('scriptFormView'),null);if(runtimeBase){simulation=runtimeBase.simulation;mode=shell.mode==='edit'?'edit':'preview';activeForm=runtimeBase.activeForm;if(files.has(runtimeBase.current)){current=runtimeBase.current;selection=runtimeBase.selection;homeVisible=runtimeBase.homeVisible;navigationOrigin=runtimeBase.navigationOrigin;}const draft=runtimeBase.draft;playback.releaseScript();$('animationEnabled').checked=runtimeBase.animation;$('dualPreview').checked=runtimeBase.dual;runtimeBase=null;$('mode').value=mode;document.body.dataset.mode=mode;syncSimulation();$('simulation').value=draft;render();}}
});
shell.attachRuntime(scriptRuntime);
const playerPreviews=new PlayerPreviewCatalog(cache=>{const entry=scriptRuntime.entry,work=playerSaves.current(entry);if(cache.status==='ready'&&work){playerSaves.setWorking(entry,work.state,{...work,previews:cache});for(const save of playerSaves.entries)if(save.entry===entry&&playerStateSignature(save.state)===playerStateSignature(work.state))save.previews=structuredClone(cache);}homeModel=null;sidebarModel=null;if(files.size){renderHome();renderViewNavigation();}});
const playerStateDock=document.createElement('div');playerStateDock.id='playerStateEditor';shell.playerPanel.insertBefore(playerStateDock,$('closePlayer'));
const playerStateFile=document.createElement('input');playerStateFile.type='file';playerStateFile.accept='.json';playerStateFile.hidden=true;playerStateFile.id='playerSavesFile';document.body.append(playerStateFile);
const playerStatePanel=new PlayerStatePanel(playerStateDock,$('workspaceStatus'),{controller:scriptRuntime,saves:playerSaves,onEdit:applyPlayerState,onLoad:loadPlayerSave,onSave:savePlayerSave,onDelete:id=>{record();playerSaves.remove(id);playerStatePanel.update();renderStudio();},onNew:newPlayerState,onSource:showScript,onExport:()=>download(new Blob([playerSaves.text()],{type:'application/json'}),'easysee-player-saves.json'),onImport:()=>playerStateFile.click()});
const shellRuntimeState=scriptRuntime.onState;scriptRuntime.onState=()=>{const entry=playerEntry();if(entry!==lastPlayerEntry){lastPlayerEntry=entry;invalidatePlayerPreviews();const work=playerSaves.current(entry);if(work?.previews)playerPreviews.restore(work.previews,work.state,scriptRuntime.sourceHash,entry);}shellRuntimeState();playerStatePanel.update();if(playerPreviewNeeded&&scriptRuntime.running&&scriptRuntime.initialized&&!scriptRuntime.busy&&!scriptRuntime.playing)schedulePlayerPreviews();};
playerStateFile.onchange=async event=>{const file=event.target.files[0];if(!file)return;try{const text=await file.text();new PlayerSaves().load(text);record();const imported=new PlayerSaves();imported.load(text);for(const [entry,work]of imported.working)if(!imported.entries.some(save=>save.entry===entry))imported.save(entry,'导入的临时状态',work.state,playerWorkExtra(work));playerSaves.load({version:1,saves:imported.entries},{merge:true});playerStatePanel.update();renderStudio();toast('已导入玩家存档；选择后加载。');}catch(error){toast('玩家存档导入失败：'+error.message);}finally{event.target.value='';}};
function playerEntry(){return scriptRuntime.entry||scriptRuntime.pack.value;}
function playerWorkExtra(work={}){const {state,...extra}=work;return extra;}
function rememberPlayerState(entry,message){
 if(message.type!=='snapshot')return;const previous=playerSaves.current(entry),sourceHash=scriptRuntime.sourceHash,oldState=previous?.state;
 const extra={...playerWorkExtra(previous),sourceHash,action:scriptRuntime.lastAction||previous?.action||null,observations:mergeObservations(previous?.sourceHash===sourceHash?previous?.observations:[],message.reads),reopenOnStart:false};
 const changed=oldState&&playerStateSignature(oldState)!==playerStateSignature(message.state);if(changed){delete extra.previews;playerPreviewNeeded=true;}
 // Every click in an open chest changes the inventory. Redraw the thumbnails once, after it is closed.
 if(message.container){playerSaves.setWorking(entry,message.state,extra);return;}
 if(playerPreviewNeeded){playerPreviews.invalidate('loading');schedulePlayerPreviews();}
 playerSaves.setWorking(entry,message.state,extra);
 if(!scriptRuntime.pendingReopen&&['refresh','start'].includes(message.operation))schedulePlayerPreviews();
}
function schedulePlayerPreviews(){playerPreviewNeeded=true;if(scriptRuntime.snapshot?.container)return;clearTimeout(playerPreviewTimer);const generation=++playerPreviewGeneration;playerPreviewTimer=setTimeout(()=>{if(generation===playerPreviewGeneration&&scriptRuntime.running&&scriptRuntime.initialized&&!scriptRuntime.busy){const work=playerSaves.current(playerEntry());if(work){playerPreviewNeeded=false;playerPreviews.generate(scriptRuntime,work.state);}}},150);}
function invalidatePlayerPreviews(){playerPreviewNeeded=true;clearTimeout(playerPreviewTimer);playerPreviewGeneration++;playerPreviews.invalidate(scriptRuntime.running?'loading':'idle');}
function applyPlayerState(input){
 const state=normalizePlayerState(input),entry=playerEntry();if(!entry)throw Error('请先导入行为包');if(scriptRuntime.busy)throw Error('请等待当前脚本操作完成');
 if(scriptRuntime.running){scriptRuntime.refresh(state);invalidatePlayerPreviews();}
 else{const work=playerSaves.current(entry);playerSaves.setWorking(entry,state,{...playerWorkExtra(work),previews:undefined,reopenOnStart:Boolean(work?.action)});invalidatePlayerPreviews();playerStatePanel.update();renderStudio();}
}
function savePlayerSave(name){const entry=playerEntry(),work=playerSaves.current(entry);if(!work)throw Error('请先触发动作或设置玩家状态');record();playerSaves.save(entry,name,work.state,playerWorkExtra(work));playerStatePanel.name.value='';playerStatePanel.update();renderStudio();toast('已保存玩家存档；导出编辑器工程可在下次恢复。');}
async function loadPlayerSave(id){
 if(scriptRuntime.busy)throw Error('请等待当前脚本操作完成');const save=playerSaves.entries.find(value=>value.id===id);if(!save||save.entry!==scriptRuntime.pack.value)throw Error('请选择当前行为包入口的存档');
 record();const running=scriptRuntime.running;playerSaves.select(id);invalidatePlayerPreviews();const work=playerSaves.current(save.entry);work.reopenOnStart=Boolean(work.action);
 if(running)await scriptRuntime.boot({seed:save.state,action:work.action,reopen:true});else{playerPreviews.restore(work.previews,work.state,scriptRuntime.sourceHash,save.entry);playerStatePanel.update();renderStudio();}
}
async function newPlayerState(){const entry=playerEntry();if(!entry)throw Error('请先导入行为包');if(scriptRuntime.busy)throw Error('请等待当前脚本操作完成');record();const running=scriptRuntime.running;playerSaves.active.delete(entry);playerSaves.setWorking(entry,normalizePlayerState(),{sourceHash:scriptRuntime.sourceHash,observations:[]});invalidatePlayerPreviews();if(running)await scriptRuntime.boot({seed:normalizePlayerState(),action:null});else{playerStatePanel.update();renderStudio();}}
function playerSaveLabel(){const entry=playerEntry(),work=playerSaves.current(entry),save=playerSaves.entries.find(save=>save.id===playerSaves.active.get(entry));if(!work)return scriptRuntime.running?'临时模拟玩家':null;const dirty=save&&playerStateSignature(save.state)!==playerStateSignature(work.state);return (save?save.name+(dirty?' · 已修改':''):'临时玩家状态')+(!scriptRuntime.running?' · 未启动':'');}
function playerCardData(screen,route,base){const work=playerSaves.current(playerEntry());return work?playerCardSimulation(files,screen,route,work.state,playerPreviews.cache,base(),{hudExamples:showHudExamples}):null;}

function workspaceModeChanged(next){
 mode=next==='edit'?'edit':'preview';$('mode').value=mode;$('buttonState').disabled=mode!=='edit';document.body.dataset.mode=mode;
 if(scriptRuntime.running&&next==='edit'){scriptRuntime.playing=false;scriptRuntime.update();playback.releaseScript();$('animationEnabled').checked=false;}
 render();if(scriptRuntime.running&&next==='view')playback.followScript(runtimeTick/20);
}
function receiveScriptOutput(message){
 if(message.type==='form')runtimeForm=message.form;
 if(message.type==='formClosed')runtimeForm=null;
 if(message.type==='hud')runtimeHud={title:message.title,subtitle:message.subtitle,actionbar:message.actionbar,messages:message.messages};
 if(message.type==='snapshot'){if(message.reset){runtimeDisplayKey='';runtimeVisualKey='';renderRuntimeForm($('scriptFormView'),null);}runtimeForm=message.form;runtimeContainer=runtimeItems(message.container);runtimeHud=message.hud;runtimeTick=message.tick;}
 if(runtimePending)return;runtimePending=true;requestAnimationFrame(()=>{runtimePending=false;if(scriptRuntime.running){paintScriptOutput();if(!homeVisible&&shell.mode==='view')playback.followScript(runtimeTick/20);}});
}
// Snapshots come from imported code; keep only the plain fields the canvas uses.
function runtimeItems(value){
 if(!value||!Array.isArray(value.items))return null;
 return {title:String(value.title??''),items:value.items.slice(0,2048).map(item=>item?{name:String(item.name??''),count:Number.isInteger(item.count)&&item.count>0?item.count:1,...(typeof item.typeId==='string'&&{typeId:item.typeId})}:null)};
}
function runtimeContainerRoute(){
 const routes=model().routes.filter(route=>route.kind==='container'),title=runtimeContainer.title,root=JSON.parse(selection||'[]')[0];
 const matches=routes.filter(route=>route.sample===title);
 return matches.find(route=>route.screen.file===current&&route.node.path[0]===root)||matches[0]||routes.find(route=>route.sample==='普通箱子');
}
function paintScriptOutput(){
 const key=JSON.stringify([runtimeForm,runtimeContainer,runtimeHud]);if(key===runtimeDisplayKey)return;runtimeDisplayKey=key;
 const shown=runtimeForm||runtimeContainer;
 if(shown&&!runtimeReturn)runtimeReturn={current,selection,homeVisible,navigationOrigin,simulation,activeForm};
 mode=shell.mode==='edit'?'edit':'preview';$('mode').value=mode;document.body.dataset.mode=mode;activeForm=null;
 if(shown)homeVisible=false;
 const bindings={...simulation.bindings};for(const name of ['#title_text','#body_text','#form_text','#text','#hud_title_text_string','#hud_subtitle_text_string','#hud_actionbar_text_string'])delete bindings[name];
 simulation={...simulation,bindings,title:runtimeHud?.title||'',subtitle:runtimeHud?.subtitle||'',actionbar:runtimeHud?.actionbar||'',formTitle:runtimeForm?.title||'',formBody:runtimeForm?.body||'',formButtons:runtimeForm?.buttons||[],chatMessages:runtimeHud?.messages||[]};
 const route=runtimeForm?.kind==='action'&&routeForTitle(model(),runtimeForm.title);
 if(route){const selectedPath=JSON.parse(selection||'[]');if(current!==route.screen.file||!route.node.path.every((part,index)=>selectedPath[index]===part))selection=route.node.id;current=route.screen.file;navigationOrigin=null;}
 else if(!runtimeForm&&runtimeContainer){
  const target=runtimeContainerRoute(),{containerSample,...rest}=simulation;
  if(!runtimeOpen)scrollChoices.clear();runtimeOpen=true;
  simulation={...rest,containerTitle:runtimeContainer.title,containerItems:runtimeContainer.items};
  if(target){current=target.screen.file;selection=target.node.id;navigationOrigin=null;expanded.add(target.screen.id);}
  else toast('脚本打开了箱子，但资源包里没有找到对应的箱子界面。');
 }
 else if(!runtimeForm){
  const last=runtimeHud?.messages?.at(-1)?.text;
  if(last)simulation.bindings['#text']=last;
  const project=screens(files);
  const target=scriptHudScreen(files,simulation,[...project.entries,...(project.custom||[])],current+'::'+selection);
  if(target){
   current=target.file;selection=target.node.id;homeVisible=false;navigationOrigin=null;
  }else if(runtimeReturn){
   const output=simulation;
   ({current,selection,homeVisible,navigationOrigin,simulation,activeForm}=runtimeReturn);
   simulation={...simulation,bindings:{...simulation.bindings}};
   // Preserve output emitted as the form closed, even without a matching HUD control.
   for(const [key,binding] of [['title','#hud_title_text_string'],['subtitle','#hud_subtitle_text_string'],['actionbar','#hud_actionbar_text_string']]){
    if(!output[key])continue;
    simulation[key]=output[key];
    delete simulation.bindings[binding];
   }
   if(last){simulation.chatMessages=output.chatMessages;simulation.bindings['#text']=last;}
   const root=JSON.parse(selection||'[]')[0];
   if(model().routes.some(item=>item.kind!=='container'&&item.screen.file===current&&item.node.path[0]===root)){
    homeVisible=true;homeModel=null;
   }
  }
 }
 if(!shown)runtimeReturn=null;if(!runtimeContainer)runtimeOpen=false;
 const visualKey=JSON.stringify([current,JSON.parse(selection||'[]')[0],runtimeForm?.id,runtimeForm?null:[runtimeHud?.title,runtimeHud?.subtitle,runtimeHud?.actionbar]]);if(visualKey!==runtimeVisualKey){runtimeVisualKey=visualKey;runtimeSceneTick=runtimeTick;}simulation.runtimeSceneTick=runtimeSceneTick;
 syncSimulation();renderPicture();
 const custom=runtimeForm?.kind==='action'&&route&&route.kind!=='fallback'&&route.sample!==undefined&&$('canvas').querySelectorAll('.control').length>1;
 renderRuntimeForm($('scriptFormView'),runtimeForm&&!custom?runtimeForm:null,response=>scriptRuntime.respond(response));
 if(runtimeForm)$('screenName').textContent=stripFormatting(runtimeForm.title)+' · 脚本运行';
}

const comparison=new Comparison($('comparison'));
const playback=new Playback((time,enabled)=>comparison.frame(time,enabled),()=>renderStageFour());

const text=bytes=>new TextDecoder('utf-8',{ignoreBOM:true}).decode(bytes);const bytes=s=>new TextEncoder().encode(s);
function toast(s){$('toast').textContent=s;$('toast').style.display='block';setTimeout(()=>$('toast').style.display='none',5000)}
function updateProjectLabel(){
 const label=$('project');
 label.textContent=projectName+(dependencyNames.length?' +'+dependencyNames.length+' 依赖':'');
 label.title=[projectName,...dependencyNames].join('\n');
}
function snapshot(){return {projectName,dependencyNames,files:new Map(files),current,selection,editing:editSession.snapshot(),presets:presets.text(),playerSaves:playerSaves.text()}}function restore(s){scriptRuntime.stop();projectName=s.projectName;dependencyNames=s.dependencyNames;updateProjectLabel();files=sweepOfficial(s.files,officialStore).files;current=s.current;selection=s.selection;editSession.restore(s.editing);syncPackOrder();presets.load(s.presets);playerSaves.load(s.playerSaves||{version:1,saves:[]});invalidatePlayerPreviews();scriptRuntime.setFiles(files);render()}function record(){invalidate(files);history.push(snapshot());if(history.length>50)history.shift();future=[]}
// The open file is read many times per render; every edit replaces its bytes, so they identify the result.
let parsedFile=null;
function data(){const source=files.get(current);if(parsedFile?.file!==current||parsedFile.source!==source)parsedFile={file:current,source,result:parse(text(source||new Uint8Array()))};return parsedFile.result;}
// Textures keep one address while their bytes stay the same, so redrawing never reloads them.
const textureURLs=new Map();
function textureURL(path){
 const source=files.get(path),known=textureURLs.get(path);if(known?.source===source)return known.url;
 if(known)URL.revokeObjectURL(known.url);
 const url=URL.createObjectURL(new Blob([source],{type:/\.jpe?g$/i.test(path)?'image/jpeg':'image/png'}));textureURLs.set(path,{source,url});return url;
}
function dropTextureURLs(){for(const [path,{source,url}]of textureURLs)if(files.get(path)!==source){URL.revokeObjectURL(url);textureURLs.delete(path);}}
function fileProtection(){return editSession.protected(current,files.get(current));}
function assertWritable(){if(!files.has(current)||fileProtection().locked)throw Error('当前文件只读：'+(fileProtection().reason||'文件不存在')+'。请修改生成器或取消生成文件标记。');}
function editCurrent(path,value){
  assertWritable();hideHome();const original=text(files.get(current)),next=editValue(original,path,value);
  if(next===original)return;
  record();files.set(current,bytes(next));
}
function button(label,fn,cls=''){const el=document.createElement('button');el.textContent=label;el.className=cls;el.onclick=fn;return el}
// Where a preview control is written in the open file. Controls from templates or other files have no path here.
function sourcePath(n){
 if(n.obj._generated)return null;
 if(n.path.length===1)return n.path;
 const origin=currentResolved?.origins.get(n.id);
 return origin?.path&&origin.file===current&&origin.path[0]===n.path[0]?origin.path:null;
}
function syncPackOrder(){
 setPackOrder(editSession.packOrder);invalidate(files);
 renderPackOrder($('packOrder'),files,order=>{record();editSession.packOrder=order;syncPackOrder();render();toast('已调整资源包顺序。');});
}
function buildScene(){
 const rootName=JSON.parse(selection||'[]')[0],resolved=resolveScene(files,current,simulation,rootName),instances=instantiateCollections(resolved.data,files,current,simulation,activeForm,{rootName,previewFactory:true});
 currentResolved=resolved;currentInstances=instances;const ns=nodes(instances.data);if(!ns.some(n=>n.id===selection))selection=ns[0]?.id||'';sceneNodes=ns;return {resolved,instances,ns};
}
let renderedView=null,lastSchemas=[];
function viewKey(){return [files,files.get(current),current,JSON.parse(selection||'[]')[0],simulation.formTitle,simulation.containerTitle,activeForm];}
// For clicks and script output on the screen that is already open: only the picture changes.
// The panels that describe the files are hidden in view mode and catch up in the next full render.
function renderPicture(){
 const key=viewKey();
 if(shell.mode!=='view'||homeVisible||$('dualPreview').checked||!renderedView||key.some((value,i)=>value!==renderedView[i])){render();return;}
 lastPick=null;const {instances,ns}=buildScene();draw(ns,instances.warnings);
 renderPreviewStatus(ns.find(n=>n.path.length===1&&n.path[0]===key[3]),lastSchemas);renderContainerPages();renderStageFour();renderViewNavigation();
}
function render(){lastPick=null;inputs.stop();dropTextureURLs();$('tree').replaceChildren();$('properties').replaceChildren();$('issues').replaceChildren();$('undo').disabled=!history.length;$('redo').disabled=!future.length;$('export').disabled=!files.size;const parsed=data();enterContainer();const {resolved,instances,ns}=buildScene();const selected=ns.find(n=>n.id===selection);const project=screens(files,$('showOriginal').checked);let activeRoot=selected;while(activeRoot?.parent)activeRoot=activeRoot.parent;
const model=navigationModel(files,project);
if($('browseView').value==='files'){
const projectGroups=new Map();let groupKey='',groupBody;for(const screen of project.entries){const key=screen.file+'::'+screen.namespace;if(key!==groupKey){groupKey=key;const group=document.createElement('details');group.open=screen.file===current;const heading=document.createElement('summary');heading.textContent=(screen.namespace||'界面覆盖')+' · '+screen.file;group.append(heading);groupBody=document.createElement('div');group.append(groupBody);projectGroups.set(key,{group,body:groupBody});$('tree').append(group)}const active=screen.file===current&&screen.node.id===activeRoot?.id;const open=expanded.has(screen.id);const row=button((open?'▾ ':'▸ ')+screen.node.name,()=>{activeForm=null;const title=interfaceCategory(screen)==='HUD'?undefined:titleForScene(screen,simulation);if(title!==undefined)simulation={...simulation,formTitle:title};current=screen.file;selection=screen.node.id;if(open)expanded.delete(screen.id);else expanded.add(screen.id);render()},'tree-item file'+(active?' active':''));row.title=screen.file;groupBody.append(row);if(open){const treeResolved=resolveProject(files,screen.file);const children=nodes(instantiateCollections(treeResolved.data,files,screen.file,simulation,activeForm,{rootName:screen.node.name}).data);for(const n of children){let root=n;while(root.parent)root=root.parent;if(root.id!==screen.node.id||!n.parent)continue;if(!$('showOriginal').checked&&isVanilla(treeResolved.origins.get(n.id)?.file||''))continue;const el=button('└ '+n.name,()=>{activeForm=null;if(current!==screen.file||JSON.parse(selection||'[]')[0]!==n.path[0]){current=screen.file;selection=n.id;render()}else selectNode(n)},'tree-item'+(screen.file===current&&selection===n.id?' active':''));el.dataset.node=n.id;el.dataset.file=screen.file;el.style.paddingLeft=(12+(n.path.length-1)/3*14)+'px';groupBody.append(el);}for(const rule of screen.triggers){const hint=document.createElement('small');hint.textContent='名称触发：'+rule.name+' · '+rule.fields.join(', ')+' · '+rule.kind;hint.title=rule.expression;groupBody.append(hint);}for(const link of screen.links){const hint=document.createElement('small');hint.textContent='可能关联脚本：'+(link.displayTitle||stripFormatting(link.title))+' · '+link.file+':'+link.line;groupBody.append(hint);}}}
if(project.custom?.length){
  const groups=new Map();
  for(const screen of project.custom){
    const key=screen.file+'::'+screen.namespace;
    if(!groups.has(key)){
      let owner=projectGroups.get(key);
      if(!owner){const group=document.createElement('details'),summary=document.createElement('summary'),body=document.createElement('div');summary.textContent=screen.namespace+' · '+screen.file;group.append(summary,body);$('tree').append(group);owner={group,body};projectGroups.set(key,owner);}
      owner.group.open=true;
      const group=document.createElement('details'),heading=document.createElement('summary');group.open=true;
      heading.textContent='自定义控件（'+project.custom.filter(s=>s.file===screen.file&&s.namespace===screen.namespace).length+'）';group.append(heading);owner.body.append(group);groups.set(key,group);
    }
    const row=button(screen.namespace+' · '+screen.node.name,()=>{activeForm=null;current=screen.file;selection=screen.node.id;render()},'tree-item'+(current===screen.file&&activeRoot?.id===screen.node.id?' active':''));
    row.title=screen.insertions.map(i=>'插入位置：'+i.file+' → '+i.root+' · '+i.operation).join('\n');groups.get(key).append(row);
  }
}if(project.templates.length){const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='引用模板（'+project.templates.length+'，非独立界面）';details.append(summary);for(const template of project.templates){const el=button(template.namespace+' · '+template.node.name,()=>{activeForm=null;current=template.file;selection=template.node.id;render()},'tree-item');el.title=template.file;details.append(el)}$('tree').append(details)}appendPhysicalFiles($('tree'),files,project,projectGroups,{current,showOriginal:$('showOriginal').checked,open:(file,id)=>{hideHome();activeForm=null;current=file;selection=id;render();}});}else {const holder=document.createElement('div');holder.id='interfaceContents';$('tree').append(holder);interfaceTree(holder,model,{file:current,selected,ns,openScreen,openRoute,selectControl:selectNode});}
if(project.forms.length){const heading=document.createElement('div');heading.className='heading';heading.textContent='脚本表单（静态识别）';$('tree').append(heading);for(const form of project.forms){$('tree').append(button('◇ '+(form.displayTitle||stripFormatting(form.title)),()=>showForm(form),'tree-item'));}}

$('screenName').textContent=current||'界面预览';showSource();const scene=draw(ns,instances.warnings);renderSearch();const issues=sceneIssues({parsed,resolved,ns,runtime:scene.runtime,files,file:current,rootName:selected?.path[0],layoutIssues:scene.issues});$('count').textContent=`(${issues.length} 类 / ${issues.reduce((sum,i)=>sum+i.count,0)} 项)`;lastIssues=issues;renderIssues($('issues'),issues,issue=>{shell.setMode('edit');if(issue.path)selection=JSON.stringify(issue.path);render()});updateNavigation(project,ns,selected);if(selected)properties(selected);else $('properties').textContent=parsed.error?'当前文件解析失败：'+parsed.error:files.has(current)?'当前文件没有可选控件，可在源码中检查定义。':'导入资源包，或打开示例开始编辑。';renderHome();renderStudio();renderStageFour();renderViewNavigation();renderedView=viewKey();}
function showSource(){
  const draft=sourceDrafts.read(current,files.has(current)?text(files.get(current)):'');
  $('source').value=draft.text;
  const protection=fileProtection();
  $('source').readOnly=protection.locked||!files.has(current);
  $('generatedFile').disabled=isVanilla(current)||!files.has(current);
  $('generatedFile').checked=protection.locked&&!isVanilla(current);
  $('fileProtection').textContent=protection.locked?'只读：'+protection.reason+'。请修改生成器；工程设置单独保存，不进入资源包。':'属性编辑和拖动仅修改对应值，保留注释与格式。生成文件标记可单独导出为工程设置。';
  $('apply').disabled=$('source').readOnly;
  $('sourceStatus').textContent=draft.conflict?'源码草稿基于旧版本；应用将覆盖当前文件。':draft.dirty?'源码草稿尚未应用，不会写入导出文件。':data().error?'当前文件解析失败：'+data().error:sourceApplications.get(current)===text(files.get(current)||new Uint8Array())?'已应用':'';
}
$('source').oninput=()=>{
  if(!current||fileProtection().locked)return;
  sourceDrafts.update(current,sourceInput($('source').value,text(files.get(current)||new Uint8Array())),text(files.get(current)||new Uint8Array()));
  const draft=sourceDrafts.read(current,text(files.get(current)||new Uint8Array()));
  $('sourceStatus').textContent=draft.conflict?'源码草稿基于旧版本；应用将覆盖当前文件。':draft.dirty?'源码草稿尚未应用，不会写入导出文件。':data().error?'当前文件解析失败：'+data().error:sourceApplications.get(current)===text(files.get(current)||new Uint8Array())?'已应用':'';
};
// Headings shown above the first field of each group.
const PROPERTY_GROUPS={type:'布局',text:'文字',color:'外观'};
// What the selected control shows of the container. Built on the first selection after a change, not on every redraw.
let containerElements={};
function containerElement(n){
  if(containerElements.runtime!==runtimeNodes)containerElements={runtime:runtimeNodes,reader:elementReader(sceneNodes,runtimeNodes)};
  const found=containerElements.reader.around(n);if(!found)return;
  const {node,element}=found,box=document.createElement('div'),name=document.createElement('strong'),place=document.createElement('span'),reason=document.createElement('small');
  box.className='container-element';box.dataset.role=element.role||element.kind;
  name.textContent=elementLabel(element);
  place.textContent=(element.collection||'容器')+' 第 '+element.index+' 格（从 0 开始）';
  reason.textContent=element.reason?'依据：'+element.reason:'';
  box.append(name,place);if(element.reason)box.append(reason);
  if(node!==n)box.append(button('选中整个'+(element.kind==='slot'?'格子':'控件'),()=>selectNode(node)));
  $('properties').append(box);
}
function properties(n){const source=sourcePath(n),raw=fileProtection().locked||!source?null:at(data().data,source);const resource=textureResource(files,current,runtimeNodes.get(n.id)?.texture??n.obj.texture);if(n.obj.texture!==undefined||runtimeNodes.get(n.id)?.texture!==undefined){const info=document.createElement('small');info.textContent=resource.path?'贴图来源：'+resource.source+' · '+resource.path:resource.message||'未设置贴图';$('properties').append(info);}const runtime=runtimeNodes.get(n.id);if(runtime?._collectionIndex!==undefined){const info=document.createElement('small');info.textContent='表单按钮序号：'+runtime._collectionIndex+'（从 0 开始）';$('properties').append(info);}if(runtime?._trace?.length){const trace=document.createElement('pre');trace.style.whiteSpace='pre-wrap';trace.textContent=runtime._trace.map(t=>t.expression+' → '+(t.error||JSON.stringify(t.value)+(t.assumed?'（未提供，按平时的状态）':''))).join('\n');$('properties').append(trace);}const origin=document.createElement('small');origin.textContent='实例文件：'+current+(n.name.includes('@')?' · 继承：'+n.name.split('@')[1]:'');$('properties').append(origin);const title=document.createElement('h3');title.textContent=n.name;$('properties').append(title);const tag=document.createElement('div');tag.className='tag';tag.textContent=n.obj.type||'未指定类型 / 继承控件';$('properties').append(tag);containerElement(n);const note=document.createElement('small');note.textContent=raw?'显示继承和变量解析后的值；修改会写入当前实例覆盖值。保留原文件注释与格式。':(fileProtection().locked?'当前文件受保护：'+fileProtection().reason+'。请修改生成器。':'此子控件来自继承模板，当前只读。可通过下方按钮跳转定义。');if(!raw){const template=resolveProject(files,current).origins.get(n.id);if(template?.file)$('properties').append(button('打开定义文件',()=>{current=template.file;selection='';render()}));}$('properties').append(note);for(const key of ['type','size','offset','anchor_from','anchor_to','text','font_size','font_scale_factor','color','alpha','texture','visible','layer']){if(PROPERTY_GROUPS[key]){const heading=document.createElement('h4');heading.textContent=PROPERTY_GROUPS[key];$('properties').append(heading);}const label=document.createElement('label');label.textContent=key==='texture'?'贴图路径（texture）':key;const input=document.createElement('input');input.value=n.obj[key]===undefined?'':typeof n.obj[key]==='string'?n.obj[key]:JSON.stringify(n.obj[key]);input.placeholder=key==='texture'?'例如 textures/ui/my_button':key==='font_size'?'normal / small / large / 数字':'未设置';input.disabled=!raw;input.title=!raw?(fileProtection().locked?'只读：'+fileProtection().reason:'继承子控件：请在定义文件中修改'):'修改写入当前实例的覆盖值';input.onchange=()=>{let value=input.value;try{if(!value.trim()){editCurrent([...source,key],undefined);render();return}if(['size','offset','color'].includes(key)){value=JSON.parse(value);if(!Array.isArray(value)||value.length!==(key==='color'?3:2))throw Error('请输入正确长度的数组')}else if(key==='font_size'&&Object.hasOwn(FONT_SIZES,value)){}else if(['font_size','font_scale_factor','alpha','layer'].includes(key)){value=Number(value);if(!Number.isFinite(value))throw Error('请输入数字或有效字号名称');if(['font_size','font_scale_factor'].includes(key)&&(value<0||(key==='font_size'&&value===0)))throw Error('字号必须大于 0，缩放不能小于 0')}else if(key==='visible'){if(!['true','false'].includes(value))throw Error('请输入 true 或 false');value=value==='true'}editCurrent([...source,key],value);render()}catch(e){toast(e.message)}};label.append(input);$('properties').append(label)}}
// What the viewer switched on each screen; a view state that is never written to the project.
const toggleChoices=new Map();
function screenToggles(){const key=current+'::'+JSON.parse(selection||'[]')[0];if(!toggleChoices.has(key))toggleChoices.set(key,new Map());return toggleChoices.get(key);}
// What the viewer typed into text boxes and set on sliders, kept the same way.
const inputChoices=new Map();
function screenInputs(){const key=current+'::'+JSON.parse(selection||'[]')[0];if(!inputChoices.has(key))inputChoices.set(key,new Map());return inputChoices.get(key);}
const inputs=inputControls({scene:()=>sceneInfo,choices:screenInputs,redraw:renderPicture});
const STATEFUL=new Set(['button','toggle','dropdown','edit_box','slider','slider_box']);
function draw(ns,collectionWarnings=[]) {
  const {width:w,height:h}=desktopViewport($('resolution').value,Number($('guiScale').value));
  const zoom=canvasScale(w,h),canvas=$('canvas');
  Object.assign(canvas.style,{width:w+'px',height:h+'px',transform:`scale(${zoom})`});
  canvas.dataset.scale=zoom;$('stage').style.width=w*zoom+'px';$('stage').style.height=h*zoom+'px';
  let root=ns.find(n=>n.id===selection);while(root?.parent)root=root.parent;
  const scene=layoutScene(ns,root?.id,{width:w,height:h,form:activeForm,simulation,mode,measureText:previewFont.measure,texts:languageTexts(files),toggleChoices:screenToggles(),inputChoices:screenInputs(),focusedInput:inputs.typing?.key,restingOffset:restingOffsets(files,current)});
  runtimeNodes=scene.runtime;
  const views=scrollViews(ns,scene),baseRects=scene.rects,offsets=screenScrolls();
  for(const view of views)if(offsets.has(view.id))offsets.set(view.id,clampScroll(view,offsets.get(view.id)));
  scene.rects=scrolledRects(ns,baseRects,views,offsets);
  const previous=new Map();for(const el of canvas.children)if(el.dataset.node&&el._signature)previous.set(el.dataset.node,el);
  const elements=new Map(),states=new Map(),textureCache=new Map();let shown=new Map();
  const resource=value=>{if(!textureCache.has(value))textureCache.set(value,textureResource(files,current,value));return textureCache.get(value);};
  for(const [id]of scene.rects)if(STATEFUL.has(runtimeNodes.get(id)?.type))states.set(id,mode==='edit'?$('buttonState').value:'default');
  const updateStats=presentation=>{
    const hidden=[...elements.values()].filter(el=>el.closest('[hidden]')).length;
    $('controlStats').textContent=`定义控件 ${scene.total} · 已建 ${elements.size} · 显示 ${elements.size-hidden} · 已建但隐藏 ${hidden} · 未建隐藏 ${scene.pruned}`;
    const stats=collectionStats(scene,presentation);
    $('collectionStats').textContent=`按钮数据 ${formButtons(simulation,activeForm).length} 项 · 当前集合按钮 ${stats.total} 个（显示 ${stats.visible} · 隐藏 ${stats.hidden}）· 已建 ${stats.built} · 未建 ${stats.unbuilt}`+(stats.missing?` · ${stats.missing} 个按钮缺少对应数据`:'')+(collectionWarnings.length?' · '+collectionWarnings.join('；'):'');
  };
  const applyPresentation=(rects=scene.rects)=>{
    const presentation=shown=presentScene(ns,{...scene,rects},states);
    for(const [id,el]of elements){
      const item=presentation.get(id);if(!item)continue;
      el.hidden=!item.visible;
      el.dataset.layer=item.layer;
      Object.assign(el.style,{left:item.rect.x+'px',top:item.rect.y+'px',zIndex:String(Math.round(item.layer)),opacity:item.opacity,clipPath:clipInsets(item.rect,item.clip)});
      el.style.color=item.color?`rgb(${item.color.slice(0,3).map(c=>Math.round(c*255)).join(',')})`:'';
    }
    updateStats(presentation);
    if($('animationEnabled').checked&&sceneInfo?.elements===elements)playback.paint();
  };
  const idsAt=event=>pickOrder(document.elementsFromPoint(event.clientX,event.clientY).filter(item=>item.classList.contains('control')&&item.parentElement===canvas&&!item.hidden).map(item=>item.dataset.node),{runtime:scene.runtime,rects:scene.rects,width:w,height:h});
  for(const n of ns) {
    const o=runtimeNodes.get(n.id),r=scene.rects.get(n.id);if(!r)continue;
    const signature=controlSignature(o,[current,n.name,n.parent?.id,r.w,r.h,mode,n.id===selection,$('buttonState').value,previewFont.family,$('stretchGlyphs').checked],value=>{const found=resource(value);return found.path?textureURL(found.path):found.status+found.message;});
    const known=previous.get(n.id),kept=known?._signature===signature,el=kept?known:document.createElement('div');
    if(!kept){
      el._signature=signature;const font=fontMetrics(o);
      el.dataset.node=n.id;el.dataset.file=current;el.dataset.controlName=n.name;el.dataset.parent=n.parent?.id||'';
      if(o._missingDataPlaceholder){el.dataset.missingIndex=o._collectionIndex;el.title='按钮序号 '+o._collectionIndex+' 缺少模拟数据；当前仅为编辑占位。';}
      el.className='control'+(n.id===selection?' selected':'')+(o._collectionMissing?' missing-data':'');
      Object.assign(el.style,{left:r.x+'px',top:r.y+'px',width:r.w+'px',height:r.h+'px',opacity:typeof o.alpha==='number'?o.alpha:1,zIndex:Number(o.layer)||0,fontSize:font.fontSize+'px',lineHeight:(font.lineHeight+(Number(o.line_padding)||0))+'px'});
      if(o.clips_children===true)el.style.overflow='hidden';
      if(Array.isArray(o.color))el.style.color=`rgb(${o.color.slice(0,3).map(c=>Math.round(c*255)).join(',')})`;
      if(!o._missingDataPlaceholder&&(o.type==='label'||o.type==='button')) {
        const label=document.createElement('div');label.className='control-text';paintGameText(label,o,scene.textLayouts.get(n.id),{family:previewFont.family,bitmap:previewFont.bitmap,stretch:$('stretchGlyphs').checked&&!previewFont.natural});el.append(label);
        Object.assign(el.style,{display:'flex',alignItems:'center',justifyContent:'center'});
        label.style.textAlign=o.text_alignment||(o.type==='label'?'left':'center');
        if(o.type==='label'){label.style.width='100%';el.style.alignItems='flex-start';}
      }
      if(!o._missingDataPlaceholder&&o.type==='button'&&!o.default_control&&!o.hover_control&&!o.pressed_control&&mode!=='preview'){el.style.outline='1px dashed #8caa9a80';el.style.outlineOffset='-1px';}
      if(!o._missingDataPlaceholder&&o.type==='image'&&typeof o.texture==='string'&&o.texture) {
        const paint=()=>{const found=resource(o.texture),path=found.path;
          if(path){Object.assign(el.style,textureStyle(files,path,o,r,textureURL(path)));}
          else showMissingTexture(el,found,{load:loadTextures,retry:paint,refresh:()=>textureCache.delete(o.texture)});
        };paint();
      }
      const icon=rendererTexture(files,o);
      if(icon){
        const paint=()=>{const found=resource(icon);
          if(found.path)Object.assign(el.style,itemStyle(textureURL(found.path)));
          else showMissingTexture(el,found,{load:loadTextures,retry:paint,refresh:()=>textureCache.delete(icon)});
        };paint();
      }
      if(o._containerSlot){
        el.classList.add('container-slot');el.dataset.containerIndex=o._containerIndex;
        if(o._containerTexture){const preview=document.createElement('div');preview.className='slot-preview';
         const paint=()=>{const found=resource(o._containerTexture),path=found.path;
          if(path){preview.style.backgroundImage=`url("${textureURL(path)}")`;}
          else showMissingTexture(preview,found,{slot:true,load:loadTextures,retry:paint,refresh:()=>textureCache.delete(o._containerTexture)});
         };paint();
         if(o._containerItem?.count>1){const count=document.createElement('span');count.textContent=o._containerItem.count;preview.append(count);}el.append(preview);
        }
      }
    }
    elements.set(n.id,el);
    el.style.pointerEvents=mode==='preview'?(STATEFUL.has(o.type)&&o.enabled!==false&&r.w>0&&r.h>0?'auto':'none'):'auto';
    el.onpointerdown=e=>{
      const underPointer=mode==='edit'?idsAt(e):[],targetId=underPointer.includes(selection)?selection:underPointer[0];
      const target=ns.find(item=>item.id===targetId)||n;
      startDrag(e,target,e.currentTarget,(dx,dy)=>{
        const rects=new Map(scene.rects);
        for(const child of ns)if(target.path.every((value,i)=>child.path[i]===value)){
          const original=scene.rects.get(child.id);if(original)rects.set(child.id,{...original,x:original.x+dx,y:original.y+dy});
        }
        applyPresentation(rects);
      });
    };
    el.onclick=e=>{
      e.stopPropagation();if(el.dataset.dragged){delete el.dataset.dragged;return;}
      if(mode==='preview'&&['toggle','dropdown'].includes(o.type)){if(o.enabled!==false){const [key,value]=scene.toggles.clicks.get(n.id);screenToggles().set(key,value);if(o.radio_toggle_group===true)closeLists(n,true);renderPicture();}return;}
      if(mode==='preview'&&o.type==='edit_box'){if(o.enabled!==false)inputs.type(n,el,o);return;}
      if(mode==='preview'){if(o.type==='button'&&o.enabled!==false&&r.w>0&&r.h>0&&(e.detail===0||pointInRect(el.getBoundingClientRect(),e.clientX,e.clientY)))activateControl(n,ns);return;}
      const ids=e.detail===0?[n.id]:idsAt(e),same=lastPick&&Math.hypot(lastPick.x-e.clientX,lastPick.y-e.clientY)<3&&JSON.stringify(lastPick.ids)===JSON.stringify(ids);
      const index=same?(lastPick.index+1)%Math.max(1,ids.length):0;
      lastPick={x:e.clientX,y:e.clientY,ids,index};
      const picked=ns.find(item=>item.id===ids[index]);if(picked)selectNode(picked);
      document.querySelector('.tree-item.active[data-node]')?.scrollIntoView({block:'nearest'});
    };
    // Unchanged controls stay in place, so their pictures and hover states carry over.
    const at=canvas.childNodes[elements.size-1];if(at&&at===known&&at!==el)at.replaceWith(el);else if(at!==el)canvas.insertBefore(el,at||null);
    if(kept&&states.has(n.id)&&el.dataset.buttonState)states.set(n.id,el.dataset.buttonState);
  }
  while(canvas.childNodes.length>elements.size)canvas.lastChild.remove();
  applyPresentation();
  if($('zoom').value==='focus') {
    const bounds=[...elements].filter(([id,el])=>!el.closest('[hidden]')&&['image','label','button'].includes(runtimeNodes.get(id)?.type)).map(([id])=>scene.rects.get(id));
    if(bounds.length){const left=Math.min(...bounds.map(r=>r.x)),top=Math.min(...bounds.map(r=>r.y)),width=Math.max(...bounds.map(r=>r.x+r.w))-left,height=Math.max(...bounds.map(r=>r.y+r.h))-top,scale=fitScale(Math.max(width,1),Math.max(height,1),$('viewport').clientWidth,$('viewport').clientHeight);canvas.style.transform=`scale(${scale}) translate(${-left}px,${-top}px)`;canvas.dataset.scale=scale;$('stage').style.width=width*scale+'px';$('stage').style.height=height*scale+'px';}
  }
  // An open list closes when one of its entries is picked or something outside it is pressed.
  const openLists=scene.toggles.dropdowns.filter(list=>list.open&&scene.rects.has(list.content?.id)),within=(node,list)=>[list.content,ns.find(item=>item.id===list.id)].some(part=>part.path.every((value,i)=>node?.path[i]===value));
  const closeLists=(node,picked=false)=>{const closing=openLists.filter(list=>picked?list.id!==node.id:!within(node,list));for(const list of closing)screenToggles().set(list.key,false);return closing.length>0;};
  const scrollTo=(view,offset)=>{
    const next=clampScroll(view,offset);if(next===(offsets.get(view.id)||0))return false;
    offsets.set(view.id,next);scene.rects=scrolledRects(ns,baseRects,views,offsets);applyPresentation();return true;
  };
  canvas.style.touchAction=mode==='preview'&&views.some(view=>view.range)?'none':'';
  if(mode==='preview')for(const view of views)if(view.range)for(const part of ['box','track']){const el=elements.get(view[part]);if(el){el.style.pointerEvents='auto';el.dataset.scrollPart=part;}}
  if(mode==='preview')for(const [id,el]of elements)if(runtimeNodes.get(id).type==='slider'&&runtimeNodes.get(id).enabled!==false){
    const box=ns.find(n=>scene.rects.has(n.id)&&n.obj.type==='slider_box'&&n.parent?.id===id)?.id;
    for(const part of [el,elements.get(box)])if(part)inputs.slide(part,id,box);
  }
  if(inputs.typing&&states.has(inputs.typing.id)){states.set(inputs.typing.id,'pressed');applyPresentation();}
  // The list itself catches presses between its entries, so nothing below it is used.
  if(mode==='preview')for(const list of openLists)elements.get(list.content.id).style.pointerEvents='auto';
  sceneInfo={scene,elements,states,ns,views,scrollTo,closeLists,
    setSlider(id,value){placeSlider(ns,{runtime:scene.runtime,rects:baseRects},ns.find(n=>n.id===id),value);scene.rects=scrolledRects(ns,baseRects,views,offsets);applyPresentation();},
    scrollOffset:view=>offsets.get(view.id)||0,scrollAt:(x,y)=>scrollViewAt(views,shown,x,y),
    setState(id,state){if(inputs.typing?.id===id)state='pressed';if(states.get(id)===state)return;states.set(id,state);applyPresentation();}};
  for(const [id,el]of elements){
    const o=runtimeNodes.get(id);
    // A kept element still has its listeners, so they report to whichever scene is current.
    if(['button','toggle','dropdown','edit_box'].includes(o.type)&&!el._statesInstalled){el._statesInstalled=true;installButtonStates(el,o,{mode,forcedState:$('buttonState').value,onChange:state=>{if(el.isConnected)sceneInfo?.setState(id,state);}});}
  }
  return scene;
}
// Everything that decides how one control is drawn. Position, visibility and stacking are applied separately.
function controlSignature(o,context,textureKey){
  const skipped=['controls','bindings','variables','anims','offset','_restOffset','_containerItem','_context','_trace','_eventContext','_eventTick'];
  const own=Object.entries(o).filter(([key,value])=>value!==undefined&&!key.startsWith('$')&&!skipped.includes(key));
  return JSON.stringify([context,own,o.type==='image'&&typeof o.texture==='string'&&o.texture?textureKey(o.texture):null,o._containerSlot&&o._containerTexture?[textureKey(o._containerTexture),o._containerItem?.count]:null,rendererTexture(files,o)&&textureKey(rendererTexture(files,o))]);
}
const scrollChoices=new Map();
function screenScrolls(){const key=current+'::'+JSON.parse(selection||'[]')[0];if(!scrollChoices.has(key))scrollChoices.set(key,new Map());return scrollChoices.get(key);}
function installScrolling(){
  const canvas=$('canvas');let drag=null,dragged=false;
  const point=event=>{const r=canvas.getBoundingClientRect(),scale=r.width/canvas.offsetWidth||1;return {x:(event.clientX-r.left)/scale,y:(event.clientY-r.top)/scale,scale};};
  canvas.addEventListener('wheel',event=>{
    if(event.ctrlKey||event.metaKey||!sceneInfo)return;
    const {x,y,scale}=point(event),view=sceneInfo.scrollAt(x,y);if(!view?.range)return;
    // The content follows the wheel by the same distance on screen as a normal page would.
    const pixels=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?$('viewport').clientHeight:1);
    if(sceneInfo.scrollTo(view,sceneInfo.scrollOffset(view)+pixels/scale)||mode==='preview')event.preventDefault();
  },{passive:false});
  // While a list is open, a press outside it only closes it, as in the game.
  canvas.addEventListener('pointerdown',event=>{
    drag=null;dragged=false;if(mode!=='preview'||event.button!==0||!sceneInfo)return;
    if(sceneInfo.closeLists(sceneInfo.ns.find(n=>n.id===event.target.dataset?.node))){dragged=true;event.stopPropagation();renderPicture();}
  },true);
  canvas.addEventListener('pointerdown',event=>{
    if(mode!=='preview'||event.button!==0||!sceneInfo)return;
    const {x,y,scale}=point(event),part=event.target.dataset?.scrollPart,id=event.target.dataset?.node;
    const view=part?sceneInfo.views.find(view=>view[part]===id):sceneInfo.scrollAt(x,y);if(!view?.range)return;
    const offset=sceneInfo.scrollOffset(view);
    if(part==='track'){const box=sceneInfo.scene.rects.get(view.box),page=sceneInfo.scene.rects.get(view.port).h;sceneInfo.scrollTo(view,offset+(y<box.y?-page:page));return;}
    // A mouse uses the bar or the wheel; a finger can also push the content itself.
    if(part!=='box'&&event.pointerType==='mouse')return;
    drag={view:view.id,pointer:event.pointerId,start:event.clientY,offset,ratio:(part==='box'?view.travel&&view.range/view.travel:-1)/scale,moving:part==='box'};
    if(part==='box')event.target.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove',event=>{
    if(drag?.pointer!==event.pointerId)return;const distance=event.clientY-drag.start;
    if(!drag.moving&&Math.abs(distance)<6)return;drag.moving=dragged=true;
    const view=sceneInfo.views.find(view=>view.id===drag.view);if(view)sceneInfo.scrollTo(view,drag.offset+distance*drag.ratio);
  });
  for(const type of ['pointerup','pointercancel'])canvas.addEventListener(type,()=>{drag=null;});
  // Pushing the content must not press the button the finger started on.
  canvas.addEventListener('click',event=>{if(dragged){dragged=false;event.stopPropagation();event.preventDefault();}},true);
}
installScrolling();
async function unpack(zip,prefix,target,depth=0){if(depth>4)throw Error('嵌套包层数过多');for(const entry of Object.values(zip.files)){if(entry.dir)continue;const name=entry.name.replace(/\\/g,'/');if(name.split('/').includes('..')||name.startsWith('/'))throw Error('包内路径无效');const b=await entry.async('uint8array');if(b.length>100*1024*1024)throw Error('单个文件过大');if(/\.(mcpack|mcaddon|mcworld|mctemplate)$/i.test(name)){await unpack(await JSZip.loadAsync(b),prefix+name+'/',target,depth+1)}else target.set(prefix+name,b);if(target.size>60000)throw Error('包内文件过多')}}
async function load(list,appendImport){if(!list.length)return;try{const next=appendImport?new Map(files):new Map([...files].filter(([p])=>isVanilla(p)));const incoming=new Map();for(const f of list){if(f.size>150*1024*1024)throw Error('第一版支持 150 MB 以下的文件');if(/\.json$/i.test(f.name))incoming.set(f.name,new Uint8Array(await f.arrayBuffer()));else{if(!globalThis.JSZip)throw Error('压缩包组件未加载');await unpack(await JSZip.loadAsync(f),'',incoming)}}const settingsEntries=[...incoming].filter(([path])=>isEditorFile(path)&&path.endsWith('/project.json'));
if(settingsEntries.length>1)throw Error('包中包含多份工程设置，请分别导入。');
const importedSettings=settingsEntries.length?text(settingsEntries[0][1]):null;
if(importedSettings!==null)new EditSession().loadSettings(importedSettings);
const presetEntries=[...incoming].filter(([path])=>isEditorFile(path)&&path.endsWith('/presets.json'));if(presetEntries.length>1)throw Error('包中包含多份预设文件');
const importedPresets=presetEntries.length?text(presetEntries[0][1]):null;if(importedPresets!==null)new Presets().load(importedPresets);
const playerSaveEntries=[...incoming].filter(([path])=>isEditorFile(path)&&path.endsWith('/saves.json'));if(playerSaveEntries.length>1)throw Error('包中包含多份玩家存档文件');const importedPlayerSaves=playerSaveEntries.length?text(playerSaveEntries[0][1]):null;if(importedPlayerSaves!==null)new PlayerSaves().load(importedPlayerSaves);
for(const [path]of incoming)if(isEditorFile(path))incoming.delete(path);
const merged=mergeImport(next,incoming),changedPaths=[...merged.files].filter(([path,content])=>next.get(path)!==content).map(([path])=>path);next.clear();for(const [p,b]of merged.files)next.set(p,b);const candidates=[...next.keys()].filter(p=>!isVanilla(p)&&/\.json$/i.test(p)&&(/(^|\/)ui\//.test(p)||parse(text(next.get(p))).data?.namespace));if(!candidates.length)throw Error('未找到 UI JSON，请导入包含 ui 文件夹的资源包，或独立 UI JSON。');scriptRuntime.stop();record();editSession.acceptImport(next,{replace:!appendImport,changedPaths});if(importedSettings!==null)editSession.loadSettings(importedSettings);if(!appendImport){stateSamples.clear();previewSceneKey='';presets.clear();playerSaves.clear();invalidatePlayerPreviews();homeVisible=shell.mode==='edit';homeModel=null;sidebarModel=null;sourceDrafts.clear();toggleChoices.clear();inputChoices.clear();scrollChoices.clear();sourceApplications.clear();routePresets.clear();navigationOrigin=null;}if(importedPlayerSaves!==null)playerSaves.load(importedPlayerSaves,{merge:appendImport});if(importedPresets!==null)presets.load(importedPresets,{merge:appendImport});activeForm=null;const swept=sweepOfficial(next);files=swept.files;syncPackOrder();if(!appendImport||!files.has(current)){current=candidates.find(p=>!p.endsWith('_ui_defs.json'))||candidates[0];selection='';const listed=screens(files).entries,entry=listed.find(e=>e.file===current&&!e.unused)||listed.find(e=>!e.unused)||listed[0]||screens(files).custom?.[0];if(entry){current=entry.file;selection=entry.node.id;}}const names=list.map(file=>file.name);if(appendImport&&projectName){dependencyNames=[...dependencyNames,...names];}else{[projectName,...dependencyNames]=names;}updateProjectLabel();scriptRuntime.setFiles(files,{reset:!appendImport});const playerWork=playerSaves.current(playerEntry());if(playerWork?.previews)playerPreviews.restore(playerWork.previews,playerWork.state,scriptRuntime.sourceHash,playerEntry());render();$('vanillaStatus').textContent='已重新清扫：移除 '+swept.removed.length+' 个重复原版文件';toast('导入完成，共 '+files.size+' 个文件；已清扫 '+swept.removed.length+' 个重复原版文件'+(merged.relocated.length?' · 定位 '+merged.relocated.length+' 个补充文件':'')+(merged.ambiguous.length?' · '+merged.ambiguous.length+' 个贴图路径不明确，保留原路径':''));syncOfficial()}catch(e){toast('导入失败：'+e.message)}}
$('import').onclick=()=>{appendImport=false;$('files').click()};$('dependency').onclick=()=>{appendImport=true;$('files').click()};$('files').onchange=e=>load([...e.target.files],appendImport);document.addEventListener('dragover',e=>e.preventDefault());document.addEventListener('drop',e=>{e.preventDefault();load([...e.dataTransfer.files],appendImport)});$('search').oninput=renderSearch;$('resolution').onchange=refreshScene;$('guiScale').onchange=refreshScene;$('zoom').onchange=refreshScene;$('undo').onclick=()=>{if(history.length){future.push(snapshot());restore(history.pop())}};$('redo').onclick=()=>{if(future.length){history.push(snapshot());restore(future.pop())}};$('apply').onclick=()=>{if(!current||fileProtection().locked)return;hideHome();const s=sourceInput($('source').value,text(files.get(current)));record();sourceDrafts.remove(current);files.set(current,bytes(s));sourceApplications.set(current,s);render();toast(data().error?'源码解析失败：'+data().error:'已应用源码。')};
function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
let reviewedFiles=null;
function reviewExport(){
  if([...files].some(([p,b])=>!isVanilla(p)&&!isEditorFile(p)&&/\.json$/i.test(p)&&parse(text(b)).error)){toast('存在 JSON 语法错误，请修复后导出。');return;}
  reviewedFiles=new Map([...files].filter(([path])=>!isVanilla(path)&&!isEditorFile(path)));
  const changes=editSession.changes(reviewedFiles),drafts=sourceDrafts.pending(files);
  $('exportSummary').textContent=`${reviewedFiles.size} 个资源文件 · 相对导入原文有 ${changes.length} 个文件变化。原版预览资源、模拟数据和工程设置不包含在资源包中。`;
  $('exportDrafts').textContent=drafts.length?'以下源码草稿尚未应用，本次导出使用已应用版本：'+drafts.join('、'):'';
  $('exportChanges').replaceChildren();
  if(!changes.length)$('exportChanges').textContent='没有文件内容变化，将导出导入时的原始字节。';
  for(const change of changes){
    const details=document.createElement('details'),summary=document.createElement('summary');
    summary.textContent=({added:'新增',removed:'删除',modified:'修改'}[change.kind])+' · '+change.path;
    details.append(summary);let loaded=false;
    details.ontoggle=()=>{
      if(!details.open||loaded)return;loaded=true;
      const before=decodeText(change.before),after=decodeText(change.after);
      if(before===null||after===null){const note=document.createElement('p');note.textContent=`二进制文件：${change.before?.length||0} → ${change.after?.length||0} 字节`;details.append(note);return;}
      const diff=lineChanges(before,after),pre=document.createElement('pre');pre.className='export-diff';
      if(diff.fallback)pre.textContent='文件差异较大，以下显示完整原文与当前内容：\n--- 导入原文\n'+before+'\n+++ 当前内容\n'+after;
      else for(const row of diff.rows){
        const line=document.createElement('span');line.className='diff-'+row.kind;
        const content=row.text.replace(/\r/g,'␍').replace(/\uFEFF/g,'[BOM]');
        line.textContent=row.kind==='gap'?'…\n':String(row.old??'').padStart(5)+' '+String(row.new??'').padStart(5)+' '+({add:'+',remove:'-',same:' '}[row.kind])+content+(content.endsWith('\n')?'':'\n\\ No newline at end of file\n');
        pre.append(line);
      }
      details.append(pre);
    };
    $('exportChanges').append(details);
  }
  $('exportReview').showModal();
}
$('export').onclick=reviewExport;
$('cancelExport').onclick=()=>{$('exportReview').close();reviewedFiles=null;};
$('exportReview').addEventListener('close',()=>{if(!$('exportReview').open)reviewedFiles=null;});
$('confirmExport').onclick=async()=>{
  if(!reviewedFiles)return;const reviewed=reviewedFiles;$('confirmExport').disabled=true;
  try{
    if(reviewed.size===1){const [path,content]=[...reviewed][0];download(new Blob([content],{type:/\.json$/i.test(path)?'application/json':'application/octet-stream'}),path.split('/').pop());}
    else{if(!globalThis.JSZip)throw Error('压缩包组件未加载');const zip=new JSZip();for(const [p,b]of reviewed)zip.file(p,b);const blob=await zip.generateAsync({type:'blob'});if(reviewedFiles!==reviewed)return;download(blob,'easy-see-edited.zip');}
    $('exportReview').close();toast('已导出审核过的资源文件；嵌套包已展开为文件夹。');
  }catch(error){toast(error.message);}finally{$('confirmExport').disabled=false;}
};
$('generatedFile').onchange=()=>{
  if(isVanilla(current)||!files.has(current))return;
  record();editSession.protection.set(current,$('generatedFile').checked);render();
};
$('exportSettings').onclick=()=>download(new Blob([editSession.settings()],{type:'application/json'}),'easysee-project.json');
$('importSettings').onclick=()=>$('settingsFile').click();
$('settingsFile').onchange=async event=>{
  const file=event.target.files[0];if(!file)return;
  try{const source=await file.text();new EditSession().loadSettings(source);record();editSession.loadSettings(source);syncPackOrder();render();toast('已导入工程设置，不会写入资源包。');}
  catch(error){toast('工程设置导入失败：'+error.message);}finally{event.target.value='';}
};
function model(){return navigationModel(files,screens(files,$('showOriginal').checked));}
function syncSimulation(){ $('simulation').value=JSON.stringify(simulation,null,2); }
function routePreset(route){const saved=routePresets.get(route.id);return saved&&routeMatches(route,route.kind==='container'?saved.containerTitle:saved.formTitle)?saved:undefined;}
function rememberSimulation(){homeModel=null;sidebarModel=null;const navigation=model(),route=navigation.routes.find(r=>r.kind==='container'&&r.screen.file===current&&r.sample===simulation.containerTitle)||routeForTitle(navigation,simulation.formTitle);if(route)routePresets.set(route.id,structuredClone(simulation));}
let hudExample=null;
function openScreen(screen){
  homeVisible=false;activeForm=null;navigationOrigin=null;current=screen.file;selection=screen.node.id;
  const title=titleForScene(screen,simulation);if(title!==undefined)simulation={...simulation,formTitle:title};
  // A sample text belongs to the part it opened, so it goes away with it unless the user changed it.
  if(hudExample&&!scriptRuntime.running)for(const [key,text]of Object.entries(hudExample))if(simulation[key]===text){const {[key]:gone,...rest}=simulation;simulation=rest;}
  hudExample=scriptRuntime.running?null:hudSample(files,screen,simulation);if(hudExample)simulation={...simulation,...hudExample};
  syncSimulation();render();
}
function openRoute(route){
  homeVisible=false;
  // Items the script put into another container do not belong in this one.
  if(scriptRuntime.running&&runtimeContainer&&simulation.containerTitle===runtimeContainer.title&&route.sample!==runtimeContainer.title){const {containerItems,containerSample,...rest}=simulation;simulation=rest;}
  const saved=routePreset(route),matchesCurrent=routeMatches(route,route.kind==='container'?simulation.containerTitle:simulation.formTitle);
  simulation=saved?structuredClone(saved):route.kind==='container'?containerSimulation(files,route,simulation):matchesCurrent?simulation:route.sample===undefined?{...simulation,formTitle:''}:{...simulation,formTitle:route.sample,formBody:'',formButtons:[]};
  // A script that shows another container makes room for this one.
  if(scriptRuntime.running&&runtimeContainer&&route.kind==='container'&&runtimeContainer.title!==route.sample&&simulation.containerSample){
    Object.assign(runtimeBase,{simulation:structuredClone(simulation),activeForm:null,current:route.screen.file,selection:route.node.id,homeVisible:false,navigationOrigin:null});
    expanded.add(route.screen.id);scriptRuntime.stop();return;
  }
  // Coming back to a container the script still has open shows what is in it, not an older sample.
  if(scriptRuntime.running&&runtimeContainer&&runtimeContainerRoute()?.id===route.id){const {containerSample,...rest}=simulation;simulation={...rest,containerTitle:runtimeContainer.title,containerItems:runtimeContainer.items};}
  activeForm=null;navigationOrigin=null;current=route.screen.file;selection=route.node.id;expanded.add(route.screen.id);syncSimulation();render();
  if(route.sample===undefined&&!saved&&!matchesCurrent)toast('此标题条件无法自动推断，请在模拟数据中指定 formTitle。');
}
function renderSearch(){
  const query=$('search').value.trim(),container=$('searchResults');container.replaceChildren();container.hidden=!query;$('tree').hidden=Boolean(query);
  if(!query)return;
  const result=searchControls(files,query,{includeVanilla:$('showOriginal').checked,file:current,runtime:runtimeNodes,sceneNodes});
  const count=document.createElement('small');count.textContent=`${result.total} 个匹配`+(result.total>result.results.length?`（显示前 ${result.results.length} 个）`:'');container.append(count);
  for(const hit of result.results){const row=button(hit.path,()=>{activeForm=null;current=hit.file;selection=hit.node.id;render();},'tree-item search-result');row.title=hit.terms;container.append(row);}
}
function updateNavigation(project,ns,selected){
  const crumbs=$('breadcrumbs');crumbs.replaceChildren();
  const chain=[];for(let n=selected;n;n=n.parent)chain.unshift(n);
  for(const [i,n]of chain.entries()){if(i)crumbs.append(document.createTextNode(' › '));const crumb=button(n.name.split('@')[0],()=>selectNode(n));crumb.dataset.node=n.id;crumb.setAttribute('aria-current',n.id===selection?'true':'false');crumbs.append(crumb);}
  const links=$('screenLinks');links.replaceChildren();
  const navigation=navigationModel(files,project);let route=selected&&navigation.routes.find(r=>r.kind==='container'&&r.screen.file===current&&r.node.path[0]===selected?.path[0]&&r.sample===(simulation.containerTitle??'普通箱子'))||routeForSelection(navigation,current,selected)||selected&&navigation.routes.find(r=>r.definition?.file===current&&r.definition.node.path[0]===selected.path[0])||navigationOrigin&&navigation.routes.find(r=>r.screen.file===navigationOrigin.file&&r.node.id===navigationOrigin.id);
  if(route){
    if(route.kind==='container'){const content=runtimeNodes.get(route.node.id)?.$screen_content;const definition=[...project.entries,...project.templates,...project.custom].find(d=>d.namespace+'.'+d.node.name.split('@')[0]===content);if(definition)route={...route,definition};}
    const note=document.createElement('small');note.textContent=route.label+' · 挂载：'+route.screen.file;links.append(note);
    if(route.definition&&(route.definition.file!==current||route.definition.node.path[0]!==selected?.path[0]))links.append(button('打开定义 · '+route.definition.file,()=>{navigationOrigin={file:current,id:route.node.id};current=route.definition.file;selection=route.definition.node.id;activeForm=null;render();}));
  }
  if(route&&route.screen.file!==current&&!navigationOrigin)links.append(button('打开挂载界面',()=>openRoute(route)));
  if(navigationOrigin)links.append(button('返回挂载界面',()=>{current=navigationOrigin.file;selection=navigationOrigin.id;navigationOrigin=null;render();}));
  const forms=route?.links||project.entries.find(s=>s.file===current&&s.node.path[0]===selected?.path[0])?.links||[];
  if(forms.length){const caption=document.createElement('small');caption.textContent=`关联脚本 ${forms.length} 项：`;links.append(caption);}
  for(const form of forms){
    links.append(button('◇ '+(form.displayTitle||stripFormatting(form.title)),()=>showForm(form)));
    links.append(button('查看脚本 · '+form.file+':'+form.line,()=>showScript(form)));
  }
  if(route&&!forms.length){const note=document.createElement('small');note.textContent='未静态识别到打开此分支的脚本。';links.append(note);}
}
function showScript(form){
  $('scriptTitle').textContent=form.file+':'+form.line;
  const source=text(files.get(form.file)||new Uint8Array()),lines=source.split('\n'),pre=$('scriptSource');pre.replaceChildren();
  lines.forEach((line,i)=>{const row=document.createElement('span');row.textContent=String(i+1).padStart(5)+' '+line+'\n';if(i+1===form.line){row.className='script-target';row.id='scriptTarget';}pre.append(row);});
  $('scriptDialog').showModal();requestAnimationFrame(()=>document.getElementById('scriptTarget')?.scrollIntoView({block:'center'}));
}
$('closeScript').onclick=()=>$('scriptDialog').close();
$('browseView').onchange=render;
function hideHome(){homeVisible=false;$('home').hidden=true;$('viewport').hidden=$('dualPreview').checked;$('comparison').hidden=!$('dualPreview').checked;$('breadcrumbs').hidden=false;$('screenLinks').hidden=false;}
$('tree').addEventListener('click',event=>{if(event.target.closest('button'))hideHome();},true);
$('searchResults').addEventListener('click',hideHome,true);
$('homeButton').onclick=()=>{homeVisible=!homeVisible;if(homeVisible){playback.pause();comparison.dispose();homeModel=null;renderHome();}else render();};
function routeSimulation(route){const preset=routePreset(route);return preset?structuredClone(preset):route.kind==='container'?containerSimulation(files,route,simulation):routeMatches(route,simulation.formTitle)?simulation:{...simulation,formTitle:route.sample,formButtons:[]};}
function screenlessNotice(navigation){
  const names=scriptRuntime.screenless(navigation.routes);
  return names.length?'「'+names.join('」「')+'」的脚本会打开箱子界面，但导入的文件里没有这些界面的画面。如果这是模板或源码，请导入由它导出的成品包；如果画面在另一个资源包里，请一起导入。':'';
}
function renderHome(){
  const home=$('home');home.hidden=!homeVisible;if(homeVisible){$('previewStatus').hidden=true;$('stateSamples').hidden=true;}$('viewport').hidden=homeVisible||$('dualPreview').checked;$('comparison').hidden=homeVisible||!$('dualPreview').checked;$('breadcrumbs').hidden=homeVisible;$('screenLinks').hidden=homeVisible;
  if(!homeVisible)return;
  $('properties').replaceChildren();$('properties').textContent='选择一个界面查看属性。';
  $('screenName').textContent='界面总览 · 布局缩略图';
  const navigation=model();if(homeModel===navigation)return;homeModel=navigation;
  interfaceCards(home,navigation,files,{simulation,presetFor:routeSimulation,openScreen,openRoute,cardData:playerCardData,loadTextures,sampleFor:(screen,sample)=>scriptRuntime.running?null:hudSample(files,screen,sample),notice:screenlessNotice(navigation)});
}

function renderViewNavigation(){
 if(shell.mode!=='view'){sidebarModel=null;return;}
 const navigation=model();if(sidebarModel!==navigation){sidebarModel=navigation;interfaceCards(shell.viewScreens,navigation,files,{simulation,presetFor:routeSimulation,openScreen,openRoute,compact:true,lazy:true,cardData:playerCardData,loadTextures,sampleFor:(screen,sample)=>scriptRuntime.running?null:hudSample(files,screen,sample),notice:screenlessNotice(navigation)});}
 const selected=sceneNodes.find(node=>node.id===selection),route=navigation.routes.find(item=>item.kind==='container'&&item.screen.file===current&&item.node.path[0]===selected?.path[0]&&item.sample===(simulation.containerTitle??'普通箱子'))||routeForSelection(navigation,current,selected)||routeForTitle(navigation,simulation.formTitle),root=selected?.path[0];
 const screen=[...navigation.groups.values()].flat().find(screen=>screen.file===current&&screen.node.path[0]===root);
 shell.highlight(screen?.id,route?.screen.file===current?route.id:null);
 if(!homeVisible&&!runtimeForm&&screen)$('screenName').textContent=route?.screen.file===current?route.label:(screen.namespace?screen.namespace+' · ':'')+screen.node.name.split('@')[0];
}

function presetScene(value=simulation,inferFromData=false){
 const navigation=model(),node=sceneNodes.find(n=>n.id===selection),root=node?.path[0]??JSON.parse(selection||'[]')[0];
 const container=navigation.routes.find(r=>r.kind==='container'&&r.screen.file===current&&r.node.path[0]===root&&r.sample===value.containerTitle);
 const form=routeForTitle(navigation,value.formTitle);
 if(container)return container.id;
 if(form&&(inferFromData||form.screen.file===current&&form.node.path[0]===root))return form.id;
 if(inferFromData){const target=navigation.routes.find(r=>r.kind==='container'&&r.sample===value.containerTitle);if(target)return target.id;}
 return current+'::'+JSON.stringify(root?[root]:[]);
}
// Container screens rely on state the game always provides. Without a title nothing supplies it, so start on the plain chest,
// exactly as opening its card does.
function enterContainer(){
 if(simulation.containerTitle!==undefined||activeForm||!files.size)return;
 const route=currentContainer();if(route){simulation=containerSimulation(files,route,simulation);syncSimulation();}
}
function currentContainer(){
 const root=JSON.parse(selection||'[]')[0];
 return model().routes.find(r=>r.kind==='container'&&r.screen.file===current&&r.node.path[0]===root&&r.sample===(simulation.containerTitle??'普通箱子'));
}
// Script-driven containers show one page at a time; let the viewer pick which sample page to look at.
function renderContainerPages(){
 const select=$('containerPage'),pages=homeVisible?[]:routePages(files,currentContainer());const running=scriptRuntime.running&&Boolean(runtimeContainer);
 let run=$('containerScript');if(!run){run=button('',()=>{if(scriptRuntime.running&&runtimeContainer){scriptRuntime.declined=true;scriptRuntime.stop();}else scriptRuntime.openContainer(currentContainer()?.sample);});run.id='containerScript';select.after(run);}
 run.hidden=!running&&(!pages.length||!scriptRuntime.canOpenContainer(currentContainer()?.sample));run.textContent=running?'停止脚本':'运行脚本看真实数据';run.title=running?'停止后回到示例页':'在隔离环境中运行包里的脚本：不能联网，也不能读写本机文件。点击画面里的按钮会由脚本处理。';
 select.hidden=!pages.length||running;select.replaceChildren();if(!pages.length||running)return;
 openWithScript();
 const texts=languageTexts(files),option=(value,label)=>{const item=document.createElement('option');item.value=value;item.textContent=label;select.append(item);};
 pages.forEach((page,i)=>option(page.id,`示例页 ${i+1}/${pages.length} · ${page.title?stripFormatting(localize(texts,page.title)):page.id}`));
 option('','不用示例（空格子）');
 const custom=simulation.containerItems?.length&&!simulation.containerSample;if(custom)option('custom','自定义物品数据');
 select.value=custom?'custom':simulation.containerSample||'';
 select.title='示例数据由界面自身的显示条件推断，不代表游戏存档。';
 select.onchange=()=>{const page=pages.find(item=>item.id===select.value);if(select.value==='custom')return;const {containerSample,...rest}=simulation;applySimulation(page?applyPage(rest,page):{...rest,containerItems:[]});};
}
// A pack whose script fills the slots shows the script's own data when its page opens. Samples remain for editing and as a fallback.
let scriptOpening=0;
function openWithScript(){
 clearTimeout(scriptOpening);
 const title=()=>shell.mode==='view'&&!homeVisible&&!scriptRuntime.running&&simulation.containerSample?currentContainer()?.sample:undefined;
 if(title()!==undefined)scriptOpening=setTimeout(()=>{const wanted=title();if(wanted!==undefined)scriptRuntime.autoOpen(wanted);},50);
}
function applySimulation(value){validateSimulation(value);$('simulation').value=JSON.stringify(value,null,2);$('simulate').click();}
// The list holds what the imported packs themselves offer, never the pages of one particular pack.
let presetModel=null;
function listPackScreens(navigation){
 if(presetModel===navigation)return;presetModel=navigation;const select=$('preset');select.length=1;
 for(const route of navigation.routes){const option=document.createElement('option');option.value=route.id;option.textContent=route.label;select.append(option);}
 select.hidden=!navigation.routes.length;
}
function renderStudio(){
 listPackScreens(model());
 const selected=sceneNodes.find(n=>n.id===selection);let root=selected;while(root?.parent)root=root.parent;
 const container=model().routes.some(r=>r.kind==='container'&&r.screen.file===current&&r.node.path[0]===root?.path[0]);$('containerControls').hidden=!container;
 $('containerTitle').value=simulation.containerTitle??'普通箱子';$('containerDevice').value=(simulation.pocketScreen??simulation.touch)?'pocket':'desktop';
 $('containerResolved').textContent=container?'实际内容：'+(runtimeNodes.get(root.id)?.$screen_content||'未解析')+' · 显示标题：'+(runtimeNodes.get(root.id)?.$container_title||''):'';
 const factorySample=root?.obj.factory?.control_ids&&currentInstances?.data?.[root.path[0]];
 const analysisObject=factorySample||(root?currentResolved?.data?.[root.path[0]]||root.obj:{});
 const schemas=renderFields($('channelStudio'),analysisObject,files,simulation,{index:runtimeNodes.get(selection)?._collectionIndex,onApply:applySimulation,onError:toast});
 renderStateSamples(root,selected,analysisObject);
 lastSchemas=schemas;renderPreviewStatus(root,schemas);renderContainerPages();
 if(factorySample){const note=document.createElement('small');note.id='factoryPreviewNote';note.textContent=scriptRuntime.running&&Array.isArray(simulation.chatMessages)?'沿工厂模板显示脚本聊天事件（最近 32 项），动画跟随虚拟 tick。':'沿工厂模板识别通道；画布为只读事件样本，不模拟触发频率或同时实例数。';$('channelStudio').append(note);}
 const select=$('savedPresets'),previous=select.value;select.replaceChildren();
 for(const entry of presets.entries){const option=document.createElement('option');option.value=entry.id;option.textContent=entry.name+' · '+entry.scene.split('::')[0];select.append(option);}
 if([...select.options].some(option=>option.value===previous))select.value=previous;
 $('loadSavedPreset').disabled=!select.options.length;$('deleteSavedPreset').disabled=!select.options.length;
 const branches=model().routes.filter(r=>r.kind!=='container'&&r.screen.file===current&&r.node.path[0]===root?.path[0]);
 const budget=controlBudget(currentInstances?.data||{},root?.path[0],branches,{origins:currentResolved?.origins,file:current});$('controlBudget').className='budget '+budget.severity;$('controlBudget').textContent=`创建预算：本包 ${budget.custom} · 原版 ${budget.vanilla} · 合计 ${budget.total}（含隐藏分支；本包 >1000 黄、>3000 红）`;
 if(currentResolved?.issues.some(issue=>issue.message.includes('未找到'))) $('controlBudget').textContent+=' · 有继承未解析，数量为下限';
 $('budgetBranches').replaceChildren();for(const branch of budget.branches){const row=document.createElement('small');row.textContent=branch.label+'：本包 '+branch.custom+' · 原版 '+branch.vanilla+' · 合计 '+branch.total;$('budgetBranches').append(row);}
 shell.refresh({issues:lastIssues,budget,previewLabel:playerSaveLabel()||(simulation.containerSample&&currentContainer()?'示例格子数据':'')||presets.entries.find(entry=>JSON.stringify(entry.data)===JSON.stringify(simulation))?.name||($('sampleMode')?.dataset.active==='true'?'包内状态示例':Object.keys(simulation).length?'临时预览数据':'默认模拟')});
 const refreshMatrix=()=>{
  if(shell.mode!=='edit'||shell.right!=='matrix'||!$('matrixDetails').open)return;
  renderMatrix($('textureMatrix'),analysisObject,files,current);
  const chooser=$('stateButton'),old=chooser.value;chooser.replaceChildren();
  const buttons=sceneNodes.filter(n=>runtimeNodes.get(n.id)?.type==='button'&&sceneInfo?.scene.rects.has(n.id));
  for(const node of buttons.slice(0,200)){const option=document.createElement('option');option.value=node.id;option.textContent=node.name+' · '+(runtimeNodes.get(node.id)?._collectionIndex??'');chooser.append(option);}
  let button=selected;while(button&&runtimeNodes.get(button.id)?.type!=='button')button=button.parent;
  if(button&&buttons.some(n=>n.id===button.id))chooser.value=button.id;else if(buttons.some(n=>n.id===old))chooser.value=old;
  const draw=()=>{if(sceneInfo)buttonComparisons($('stateComparison'),sceneNodes,sceneInfo.scene,chooser.value,sceneInfo.elements);};chooser.onchange=draw;draw();
 };
 $('matrixDetails').ontoggle=refreshMatrix;refreshMatrix();
}
$('applyContainer').onclick=()=>{try{const pocket=$('containerDevice').value==='pocket';const title=$('containerTitle').value,root=JSON.parse(selection||'[]')[0],route=model().routes.find(r=>r.kind==='container'&&r.screen.file===current&&r.node.path[0]===root&&r.sample===title);applySimulation({...(route?containerSimulation(files,route,simulation):{...simulation,containerTitle:title}),touch:pocket,pocketEdition:pocket,pocketScreen:pocket});hideHome();render();}catch(error){toast(error.message);}};
$('containerDevice').onchange=()=>$('applyContainer').click();
$('savePreset').onclick=()=>{try{record();presets.save(presetScene(),$('presetName').value||'预设 '+(presets.entries.length+1),simulation);renderStudio();toast('已保存预设；请导出编辑器工程或预设 JSON 以便下次恢复。');}catch(error){toast(error.message);}};
$('loadSavedPreset').onclick=()=>{
 const entry=presets.entries.find(entry=>entry.id===$('savedPresets').value);if(!entry)return;
 const route=model().routes.find(r=>r.id===entry.scene),separator=entry.scene.indexOf('::'),file=entry.scene.slice(0,separator);
 if(!route&&!files.has(file)){toast('预设对应文件尚未导入：'+file);return;}
 simulation=structuredClone(entry.data);rememberSimulation();syncSimulation();hideHome();
 if(route)openRoute(route);else{current=file;selection=entry.scene.slice(separator+2);activeForm=null;render();}
};
$('deleteSavedPreset').onclick=()=>{record();presets.remove($('savedPresets').value);renderStudio();};
$('exportPresets').onclick=()=>download(new Blob([presets.text()],{type:'application/json'}),'easysee-presets.json');
$('exportWorkspace').onclick=async()=>{try{if(!globalThis.JSZip)throw Error('压缩包组件未加载');const zip=new JSZip();for(const [path,bytes]of files)if(!isVanilla(path)&&!isEditorFile(path))zip.file(path,bytes);zip.file('.easysee/project.json',editSession.settings());zip.file('.easysee/presets.json',presets.text());zip.file('.easysee/saves.json',playerSaves.text());download(await zip.generateAsync({type:'blob'}),'easy-see-project.zip');}catch(error){toast(error.message);}};
$('demo').onclick=()=>{scriptRuntime.stop();activeForm=null;record();presets.clear();playerSaves.clear();invalidatePlayerPreviews();sourceDrafts.clear();toggleChoices.clear();inputChoices.clear();scrollChoices.clear();files=new Map([['Example_RP/ui/demo.json',bytes(JSON.stringify({namespace:'easy_see',main:{type:'panel',size:[440,260],controls:[{title:{type:'label',text:'你的界面，从这里开始',size:[320,36],offset:[0,-70],font_size:22,color:[.65,.92,.77]}},{subtitle:{type:'label',text:'切换到「改」，选择控件调整参数',size:[320,24],offset:[0,-20],color:[.65,.7,.8]}},{start:{type:'button',text:'开始冒险',size:[180,40],offset:[0,55]}}]}} ,null,2))]]);editSession.acceptImport(files,{replace:true});current='Example_RP/ui/demo.json';selection='';sidebarModel=null;projectName='示例项目';dependencyNames=[];updateProjectLabel();scriptRuntime.setFiles(files,{reset:true});render()};$('demo').click();

function showForm(form,preserve=false){homeVisible=false;const navigation=navigationModel(files,screens(files)),route=routeForTitle(navigation,titleSample(form)),saved=route&&routePreset(route);if(!preserve&&saved)simulation=structuredClone(saved);activeForm=form;const project=screens(files),matches=project.entries.filter(s=>s.links.some(f=>f.id===form.id));const target=sceneForForm(project.entries,form);if(!preserve&&!saved){const titleField=form.fields.find(f=>f.kind==='title'),prefix=titleField?.parts?.slice(0,titleField.parts.indexOf(null)).join('');const keep=form.titlePattern&&prefix&&simulation.formTitle?.startsWith(prefix);simulation={...simulation,formTitle:keep?simulation.formTitle:titleSample(form),formBody:keep?simulation.formBody||'':fieldSample(form.fields.find(f=>f.kind==='body')),formButtons:keep?formButtons(simulation,form):formButtons({},form)}};syncSimulation();if(target){current=target.file;selection=route?.screen.id===target.id?route.node.id:target.node.id;expanded.add(target.id);render();$('screenName').textContent=(form.displayTitle||stripFormatting(form.title))+' · 自定义表单';if($('canvas').querySelectorAll('.control').length>1)return;toast('该布局缺少可渲染的模板，暂显示标准表单。');}render();$('canvas').replaceChildren();$('screenName').textContent=form.title+' · '+(matches.length>1?'多个布局候选，暂用标准表单':'标准表单模拟');const box=document.createElement('div');box.className='form-simulation';const title=document.createElement('h2');paintText(title,simulation.formTitle??form.title);box.append(title);const previewFields=[{kind:'body',text:simulation.formBody||''},...formButtons(simulation,form).map(v=>({...v,kind:'button'}))];for(const field of previewFields){if(field.kind==='title')continue;const el=field.kind==='button'?button('',()=>{if(mode==='preview'){ $('clickResult').textContent='点击：button.form_button_click · 序号：'+field.index;followButton(form,field.index)}else inspectScript(form,field)}):document.createElement('p');if(field.texture){const show=()=>{const found=textureResource(files,form.file,field.texture);if(found.path){const img=document.createElement('img'),url=textureURL(found.path);img.src=url;img.alt='';el.prepend(img)}else if(found.pending)loadTextures([found.official]).then(count=>{if(count&&el.isConnected)show()})};show()}const label=document.createElement('span');paintText(label,field.dynamic?'[动态内容]':field.text);el.append(label);box.append(el)}$('canvas').append(box);const buttons=box.querySelectorAll('button').length;$('collectionStats').textContent=`按钮数据 ${formButtons(simulation,form).length} 项 · 标准表单按钮 ${buttons} 个`;$('controlStats').textContent='标准表单模拟（未使用 JSON UI 集合布局）';inspectScript(form);}
function inspectScript(form,field){$('properties').replaceChildren();const h=document.createElement('h3');h.textContent=stripFormatting(field?field.text:form.title);const note=document.createElement('small');note.textContent='脚本：'+form.file+':'+form.line+'。'+(form.items.length?'候选触发物品：'+form.items.join('、'):'未识别到确定的物品触发入口。')+' 标准脚本表单字段暂只读；动态逻辑不执行。';$('properties').append(h,note);}
function followButton(form,index){const jump=form.jumps.find(j=>j.index===index),target=jump&&screens(files).forms.find(f=>f.id===jump.target);if(target)showForm(target);else toast('该按钮的跳转无法静态确定，未执行游戏脚本。');}
function activateControl(n,ns){let b=n;while(b&&b.obj.type!=='button')b=b.parent;if(!b)return;const item=runtimeNodes.get(b.id);if(item?._containerIndex!==undefined){$('clickResult').textContent='容器格子序号：'+item._containerIndex+' · '+(item._containerItem?.name||'空格');if(scriptRuntime.running&&runtimeContainer&&!runtimeForm&&item._context?._collectionName==='container_items')scriptRuntime.click(item._containerIndex);return;}if(scriptRuntime.running&&runtimeForm&&[b.obj.$pressed_button_name,...(b.obj.button_mappings||[]).map(m=>m.to_button_id)].some(id=>['button.menu_exit','button.menu_cancel','button.close'].includes(id))){scriptRuntime.respond({canceled:true});return;}const index=item?._collectionIndex;const buttonId=b.obj.button_mappings?.find(m=>m.from_button_id==='button.menu_select')?.to_button_id||'button.form_button_click';$('clickResult').textContent='点击：'+buttonId+' · 序号：'+(index??'未绑定集合');if(index===undefined){toast('该按钮没有可确定的集合序号。');return}if(scriptRuntime.running&&runtimeForm&&simulation.formTitle===runtimeForm.title){scriptRuntime.respond({selection:index});return;}if(activeForm)followButton(activeForm,index);else toast('已记录按钮序号；当前没有关联脚本跳转。');}
function startDrag(e,n,el,previewMove){
  if($('animationEnabled').checked||!sourcePath(n)||fileProtection().locked||mode!=='edit'||e.button!==0||!at(data().data,sourcePath(n)))return;
  e.stopPropagation();
  const x=e.clientX,y=e.clientY,zoom=Number($('canvas').dataset.scale)||1,old=n.obj.offset||[0,0];
  let dx=0,dy=0,dragging=false;
  const clear=()=>{el.onpointermove=null;el.onpointerup=null;el.onpointercancel=null;};
  el.setPointerCapture(e.pointerId);
  el.onpointermove=event=>{
    dx=(event.clientX-x)/zoom;dy=(event.clientY-y)/zoom;
    if(dragging||Math.abs(dx)+Math.abs(dy)>3){dragging=true;el.dataset.dragged='true';previewMove(dx,dy);}
  };
  el.onpointercancel=()=>{clear();if(dragging&&el.isConnected)render();};
  el.onpointerup=()=>{
    clear();if(!el.isConnected||!dragging)return;
    if(Math.abs(dx)+Math.abs(dy)<=3){render();return;}
    if(!Array.isArray(old)||old.some(value=>typeof value!=='number')){toast('百分比、变量或动画偏移请在属性或源码中修改');render();return;}
    try{editCurrent([...sourcePath(n),'offset'],[Math.round((old[0]||0)+dx),Math.round((old[1]||0)+dy)]);selection=n.id;}catch(error){toast(error.message);}render();
  };
}
function selectNode(n){selection=n.id;updateNavigation(screens(files),sceneNodes,n);const holder=$('interfaceContents');if(holder){holder.replaceChildren();interfaceTree(holder,model(),{file:current,selected:n,ns:sceneNodes,openScreen,openRoute,selectControl:selectNode});}document.querySelectorAll('[data-node]').forEach(el=>{const active=el.dataset.node===selection&&el.dataset.file===current;el.classList.toggle(el.classList.contains('control')?'selected':'active',active)});$('properties').replaceChildren();properties(n);renderStudio();if($('dualPreview').checked)renderStageFour();}

$('buttonState').onchange=refreshScene;
$('mode').onchange=e=>{hideHome();mode=e.target.value;$('buttonState').disabled=mode!=='edit';document.body.dataset.mode=mode;if(activeForm)showForm(activeForm,true);else render()};

function paintText(el,value){for(const run of textRuns(value)){const span=document.createElement('span');span.textContent=run.text;Object.assign(span.style,run.style);el.append(span)}}

$('simulate').onclick=()=>{try{const value=JSON.parse($('simulation').value);if(!value||typeof value!=='object'||Array.isArray(value))throw Error('需要 JSON 对象');validateSimulation(value);if(scriptRuntime.running)scriptRuntime.stop();if(!applyingSample)stateSamples.manual();simulation=value;rememberSimulation();if(activeForm)showForm(activeForm,true);else render();toast('已应用模拟数据')}catch(e){toast('模拟数据无效：'+e.message)}};
$('preset').onchange=e=>{const route=model().routes.find(item=>item.id===e.target.value);if(!route)return;openRoute(route);if(route.kind!=='container'&&stateSamples.groups.length)stateSamples.first();};

// A fitted picture never needs scrollbars. If they could appear, they would shrink the space, the picture would shrink,
// they would vanish, and it would grow back, on every frame. clientWidth rounds up too, so measure the exact box.
function canvasScale(w,h){
 const zoom=$('zoom').value,viewport=$('viewport');viewport.style.overflow=zoom==='fit'?'clip':'';
 if(zoom!=='fit'&&zoom!=='focus')return Number(zoom);
 const box=zoom==='fit'?viewport.getBoundingClientRect():null;
 return fitScale(w,h,box?Math.floor(box.width):viewport.clientWidth,box?Math.floor(box.height):viewport.clientHeight);
}
function refreshScene(){if(activeForm)showForm(activeForm,true);else render()}
new ResizeObserver(()=>{const canvas=$('canvas'),w=parseFloat(canvas.style.width),h=parseFloat(canvas.style.height);if(!w||!h||$('zoom').value!=='fit')return;const scale=canvasScale(w,h);canvas.style.transform='scale('+scale+')';canvas.dataset.scale=scale;$('stage').style.width=w*scale+'px';$('stage').style.height=h*scale+'px'}).observe($('viewport'));

$('vanilla').onclick=()=>{officialRetries=0;syncOfficial({complete:true})};$('showOriginal').onchange=render;$('vanillaFolder').onclick=()=>$('vanillaDirectory').click();
async function loadVanilla(list){try{const archive=new Map();for(const f of list){if(f.webkitRelativePath){archive.set(f.webkitRelativePath,new Uint8Array(await f.arrayBuffer()))}else{if(!globalThis.JSZip)throw Error('压缩包组件未加载');await unpack(await JSZip.loadAsync(f),'',archive)}}const installed=installVanilla(files,archive);record();files=removeShadowedVanilla(installed.files);refreshScene();$('vanillaStatus').textContent='原版资源：'+installed.count+' 个文件（'+list[0].name+'）';toast('原版资源已加载，仅用于预览，不包含在导出中。')}catch(e){toast('原版资源导入失败：'+e.message)}}
$('vanillaFiles').onchange=e=>{if(e.target.files.length)loadVanilla([...e.target.files]);e.target.value=''};$('vanillaDirectory').onchange=e=>loadVanilla([...e.target.files]);

// Each round is capped; keep going until everything the project uses is loaded.
const OFFICIAL_ROUNDS=12;
// Definitions are read together because layout needs them; textures are read one by one as views ask for them.
const RETRY_DELAYS=[4000,20000,60000];
let officialBusy=false,officialAgain=null,officialRetries=0,officialTimer;
const officialStore=new Map();
officialState.active=true;
const officialTextures=new OfficialTextures({
  // Drawn controls repaint themselves, so a texture never forces a new layout or replaces the inputs being edited.
  onLoad:loaded=>{const own=cached(files,'own-resource-paths',()=>projectResourcePaths(files));for(const [path,bytes]of loaded){officialStore.set(path,bytes);if(!files.has(path)&&!own.has(resourcePath(path)))files.set(path,bytes);}},
  onIdle:({loaded,failed})=>{
    if(loaded){forget(files,key=>/^(sample-|state-samples|save-card)/.test(key));refreshCacheStatus();}
    if(failed){if(!editingText())refreshScene();if(!officialBusy){$('vanillaStatus').textContent=officialState.failed.size+' 张原版贴图没有读取成功，联网后会自动重试';retryOfficial();}}
  },
});
function loadTextures(paths,options){return officialTextures.load(paths,options);}
function editingText(){return Boolean(document.activeElement?.closest('input:not([type=checkbox]),textarea,[contenteditable]'));}
function retryOfficial(){if(officialRetries>=RETRY_DELAYS.length)return;clearTimeout(officialTimer);officialTimer=setTimeout(()=>syncOfficial(),RETRY_DELAYS[officialRetries++]);}
window.addEventListener('online',()=>{officialRetries=0;if(files.size&&(officialState.failed.size||officialFailed))syncOfficial();});
let officialFailed=0;
async function syncOfficial({complete=false}={}){
  if(officialBusy){officialAgain={complete:complete||Boolean(officialAgain?.complete)};return;}
  officialBusy=true;clearTimeout(officialTimer);$('vanilla').disabled=true;$('vanillaStatus').textContent='正在读取官方界面定义…';
  const failedBefore=officialTextures.retry();
  try{
    const result=await loadOfficial(files,{simulation,limit:2000,definitionsOnly:true,vanillaTextures:complete,progress:p=>{$('vanillaStatus').textContent='正在读取官方界面定义：'+p.done+' 项';}});
    officialFailed=result.failed.length;
    // The project may have been edited or replaced meanwhile. Official files fit any project, so never drop them.
    for(const [path,bytes]of result.resources)officialStore.set(path,bytes);
    if(result.resources.size){
      invalidate(files);files=sweepOfficial(files,result.resources).files;
      const listed=screens(files).entries,available=listed.some(e=>!e.unused)?listed.filter(e=>!e.unused):listed;
      if(!(files.has(current)&&Object.hasOwn(resolveProject(files,current).data||{},JSON.parse(selection||'[]')[0]))&&available.length){current=available[0].file;selection=available[0].node.id;}
    }
    if(result.resources.size||failedBefore.length)refreshScene();
    $('vanillaStatus').textContent='正在读取原版贴图…';
    const wanted=[...new Set([...result.textures,...failedBefore])],ready=await loadTextures(wanted,{background:true});
    const failed=result.failed.length+officialState.failed.size;
    $('vanillaStatus').textContent='官方预览资源：界面定义 '+[...files.keys()].filter(path=>path.startsWith('__vanilla__/ui/')).length+' 项 · 贴图 '+ready+'/'+wanted.length+' · 其余贴图显示时读取 · '+OFFICIAL_REF.slice(0,7)+(failed?' · '+failed+' 项失败，联网后会自动重试':'');
    refreshCacheStatus();
    if(failed){retryOfficial();toast('有 '+failed+' 项原版资源没有读取成功。请检查网络，或手动导入原版资源包。');}
    else{officialRetries=0;if(complete)toast('已补齐可获取的官方资源；完整游戏渲染仍取决于版本和功能支持。');}
  }catch(e){$('vanillaStatus').textContent='官方资源加载失败，可重试或手动导入';toast(e.message);}
  finally{officialBusy=false;$('vanilla').disabled=false;if(officialAgain){const options=officialAgain;officialAgain=null;queueMicrotask(()=>syncOfficial(options));}}
}

$('importSimulation').onclick=()=>$('simulationFile').click();
$('simulationFile').onchange=async event=>{
  const file=event.target.files[0];if(!file)return;
  try{
    const value=JSON.parse(await file.text());
    if(!value||typeof value!=='object'||Array.isArray(value))throw Error('需要 JSON 对象');
    if(value.version===1&&Array.isArray(value.presets)){new Presets().load(JSON.stringify(value));record();presets.load(JSON.stringify(value),{merge:true});renderStudio();toast('已导入工程预设');return;}
    validateSimulation(value);
    $('simulation').value=JSON.stringify(value,null,2);
    $('simulate').click();record();presets.save(presetScene(value,true),file.name.replace(/\.json$/i,''),value);renderStudio();
  }catch(error){toast('模拟数据导入失败：'+error.message);}
  finally{event.target.value='';}
};


$('importFont').onclick=()=>$('fontFile').click();
async function useGameFont(){try{$('fontStatus').textContent=await previewFont.builtin();refreshScene();}catch{$('fontStatus').textContent='预览字体：内置字体未能加载，暂用系统字体';}}
$('resetFont').onclick=useGameFont;useGameFont();
$('fontFile').onchange=async event=>{
  const file=event.target.files[0];if(!file)return;
  try{$('fontStatus').textContent=await previewFont.load(file);refreshScene();toast('已加载本地预览字体，不会写入资源包。');}
  catch(error){toast('字体导入失败：'+error.message);}
  finally{event.target.value='';}
};

function renderStageFour(){
 if(!sceneInfo)return;
 if(homeVisible)playback.pause();
 const root=sceneInfo.ns.find(n=>n.id===selection)?.path[0]||JSON.parse(selection||'[]')[0];
 playback.setScene(files,current,sceneInfo,current+'::'+root);
 if($('dualPreview').checked&&!homeVisible){
  comparison.render({files,file:current,rootName:root,simulation,form:activeForm,font:previewFont,stretch:$('stretchGlyphs').checked,event:$('animationEvent').value,safe:Number($('safeArea').value),loadTexture:loadTextures});
  comparison.frame(playback.time,$('animationEnabled').checked);
 }else comparison.dispose();
 $('comparison').hidden=homeVisible||!$('dualPreview').checked;$('viewport').hidden=homeVisible||$('dualPreview').checked;
}
$('dualPreview').onchange=()=>{hideHome();renderStageFour();};$('safeArea').oninput=renderStageFour;
$('stretchGlyphs').onchange=refreshScene;
$('pixelFont').onclick=useGameFont;
$('packFont').onclick=async()=>{try{$('fontStatus').textContent=await previewFont.fromProject(files,current);refreshScene();}catch(error){toast(error.message);}};
async function refreshCacheStatus(){const stats=await officialCache.inspect();$('cacheStatus').textContent=stats.available?`本版本原版缓存：${stats.count} 个文件 · ${(stats.bytes/1024/1024).toFixed(2)} MB`:'浏览器未提供持久缓存，将直接下载资源。';}
$('refreshCache').onclick=refreshCacheStatus;
$('clearCache').onclick=async()=>{await officialCache.clear();await refreshCacheStatus();toast('已清除本版本下载缓存，当前工程中的预览资源仍可使用。');};
refreshCacheStatus();

function openSimulationFields(fill=false){
 shell.openInspector('data',{manual:!fill});
 $('simulationDetails').open=true;
 if(fill)$('channelDetails').open=true;
 const target=(fill?$('channelDetails'):$('simulationDetails')).querySelector('summary');
 target.scrollIntoView({block:'start'});
}
function renderPreviewStatus(root,schemas=[]){
 const status=$('previewStatus');status.replaceChildren();
 const pages=routePages(files,currentContainer()),content=pages.length?packContent(sceneNodes,currentResolved.origins,root?.path[0]):null;
 const readiness=previewReadiness(sceneInfo?.scene||{runtime:new Map(),rects:new Map()},sceneNodes,root?.path[0],{error:data().error,buttonCount:formButtons(simulation,activeForm).length,schemas,mode,content,pages:pages.length});
 const key=current+'::'+root?.path[0],changed=!homeVisible&&key!==previewSceneKey;
 if(!homeVisible)previewSceneKey=key;
 if(changed)document.querySelector('.bottom').scrollTop=0;
 status.hidden=homeVisible||!readiness.message;if(status.hidden)return;
 status.dataset.kind=readiness.kind;
 if(stateSamples.exampleHidden&&readiness.kind!=='parse-error'){readiness.message='当前为隐藏状态示例，选择其他包内状态即可恢复预览。';readiness.canFill=false;}
 const message=document.createElement('span');message.textContent=readiness.message;status.append(message);
 if(readiness.kind==='parse-error')status.append(button('查看源码',()=>{shell.openInspector('source');$('sourceDetails').open=true;$('sourceDetails').scrollIntoView({block:'nearest'});}));
 else{
  if(readiness.pages)status.append(button('显示第一页示例',()=>applySimulation(applyPage(simulation,pages[0]))));
  status.append(button(readiness.canFill?'打开通道填表':'打开模拟数据',()=>openSimulationFields(readiness.canFill)));
  if(stateSamples.groups.length)status.append(button('一键预览包内示例',()=>stateSamples.first()));
  if(readiness.kind==='missing-buttons')status.append(button('导入按钮模拟 JSON',()=>$('importSimulation').click()));
 }
 if(changed){
  if(readiness.kind!=='parse-error'){$('simulationDetails').open=true;if(readiness.canFill)$('channelDetails').open=true;}
 }
}

function renderStateSamples(root,selected,analysisObject){
 const navigation=model();let route=selected&&routeForSelection(navigation,current,selected);
 if(!route&&root)route=navigation.routes.find(item=>item.kind!=='container'&&item.definition?.file===current&&item.definition.node.path[0]===root.path[0]);
 if(!route&&root){const match=routeForTitle(navigation,simulation.formTitle);if(match?.screen.file===current&&match.node.path[0]===root.path[0])route=match;}
 const containers=navigation.routes.filter(item=>item.kind==='container'&&item.screen.file===current&&item.node.path[0]===root?.path[0]);
 const target=route&&route.screen.file===current?at(currentResolved?.data,route.node.path)||analysisObject:analysisObject;
 const key=route?.id||current+'::'+root?.path[0],cacheKey='state-samples:'+current+'::'+key+'::'+(currentResolved?.data?.[root?.path[0]]?.$screen_content||'');
 const groups=cached(files,cacheKey,()=>sampleCatalog(target,files,current,{formTitle:route?.sample,titleMatches:title=>routeMatches(route,title),containers}));
 stateSamples.render(key,groups,simulation,{hidden:homeVisible||scriptRuntime.running});
}
