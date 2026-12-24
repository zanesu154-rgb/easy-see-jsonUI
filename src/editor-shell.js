const $=id=>document.getElementById(id);
const element=(tag,text,className)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node;};
const action=(text,handler,id)=>{const button=element('button',text);if(id)button.id=id;button.onclick=handler;return button;};
// Fixed line icons, drawn for this editor.
const ICONS={
 mark:'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M3 9h18M9 9v12"/>',
 sidebar:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
 undo:'<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
 redo:'<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
 more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
 screen:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
};
const icon=name=>{const holder=element('span',undefined,'icon');holder.setAttribute('aria-hidden','true');holder.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+ICONS[name]+'</svg>';return holder;};
const iconButton=(button,name,label)=>{button.replaceChildren(icon(name));button.classList.add('icon-button');button.setAttribute('aria-label',label);button.title=label;return button;};
// Personal view settings. They stay in this browser and never enter a project or an export.
const preference={
 read(key){try{return localStorage.getItem('easysee-'+key);}catch{return null;}},
 write(key,value){try{localStorage.setItem('easysee-'+key,value);}catch{/* Private windows may refuse storage. */}},
};
export function resolveTheme(choice,systemDark){return choice==='light'||choice==='dark'?choice:systemDark?'dark':'light';}
// Text fields keep the browser's own undo.
export function historyShortcut(event,{dialogOpen=false}={}){
 if(dialogOpen||event.defaultPrevented||event.altKey||!(event.ctrlKey||event.metaKey)||event.target?.closest?.('input,textarea,select,[contenteditable="true"]'))return null;
 const key=event.key.toLowerCase();
 return key==='z'?(event.shiftKey?'redo':'undo'):key==='y'&&!event.shiftKey?'redo':null;
}
export function canvasTabShortcut(event,{dialogOpen=false}={}){
 if(event.key!=='Tab'||event.shiftKey||event.ctrlKey||event.metaKey||event.altKey||event.defaultPrevented)return false;
 const target=event.target;
 return !dialogOpen&&!target?.closest?.('input,textarea,select,button,a,summary,dialog,[contenteditable="true"],[role="textbox"]');
}
// Layout changes move existing DOM nodes. They do not reload resources, restart
// scripts, replace input elements, or apply source/simulation drafts.
export class EditorShell{
 constructor({onMode,onInspect,onPlayer,onHudExamples}){this.mode='view';this.zooms={view:'fit',edit:'fit'};this.scrolls={view:0,edit:0};this.onMode=onMode;this.onInspect=onInspect;this.onPlayer=onPlayer;this.onHudExamples=onHudExamples;this.right='properties';this.bottom=null;this.playerOpen=false;this.buildHeader();this.buildFooter();this.buildPanels();this.wire();this.layout();document.body.dataset.shellReady='true';}
 buildHeader(){
  const header=document.querySelector('header'),brand=header.querySelector('.brand'),project=$('project'),importButton=$('import'),exportButton=$('export');
  const old=Object.fromEntries([...header.querySelectorAll('button,label.file-button')].map(node=>[node.id||'vanillaZip',node]));
  brand.replaceChildren(icon('mark'),element('strong','Easy See'));
  this.sidebarButton=iconButton(action('',()=>this.toggleSidebar(),'toggleSidebar'),'sidebar','收起或展开左栏');
  const info=element('div',undefined,'project-heading');info.append(this.sidebarButton,brand,project);
  this.modeButtons=element('div',undefined,'workspace-switch');this.modeButtons.setAttribute('role','group');this.modeButtons.setAttribute('aria-label','看或改');
  this.viewButton=action('看',()=>this.setMode('view'),'viewMode');this.editButton=action('改',()=>this.setMode('edit'),'editMode');this.viewButton.title=this.editButton.title='在画面上按 Tab 切换；输入框和菜单内保留焦点导航';this.modeButtons.append(this.viewButton,this.editButton);
  const actions=element('div',undefined,'project-actions');importButton.textContent='导入';exportButton.textContent='导出';this.playerButton=action('玩家状态',()=>this.togglePlayer(),'togglePlayer');this.playerButton.hidden=true;this.playerButton.setAttribute('aria-controls','playerPanel');
  this.menu=element('details');this.menu.id='projectMenu';const summary=iconButton(element('summary'),'more','更多工具');const menuBody=element('div',undefined,'project-menu-body');this.menu.append(summary,menuBody);
  const group=(label,nodes)=>{menuBody.append(element('small',label));for(const node of nodes)if(node)menuBody.append(node);};
  group('工程',[old.dependency,old.demo,old.exportWorkspace,old.importSettings,old.exportSettings]);
  const hudExamples=action('HUD 缩略图示例：开启',()=>{
   const enabled=hudExamples.getAttribute('aria-pressed')!=='true';
   hudExamples.setAttribute('aria-pressed',String(enabled));
   hudExamples.textContent='HUD 缩略图示例：'+(enabled?'开启':'关闭');
   this.onHudExamples?.(enabled);
  },'toggleHudExamples');
  hudExamples.setAttribute('aria-pressed','true');
  group('预览与高级',[hudExamples,action('原版资源、字体与缓存…',()=>this.resourceDialog.showModal(),'openResources'),action('高级 › 手写模拟数据',()=>this.openInspector('data',{manual:true}),'openManualSimulation')]);
  const appearance=element('label','外观','menu-field'),theme=element('select');theme.id='themeSelect';
  for(const [value,label]of [['system','跟随系统'],['light','浅色'],['dark','深色']]){const option=element('option',label);option.value=value;theme.append(option);}
  appearance.append(theme);group('编辑器',[appearance]);this.wireTheme(theme);
  iconButton(old.undo,'undo','撤销（Ctrl+Z）');iconButton(old.redo,'redo','重做（Ctrl+Shift+Z）');exportButton.classList.add('primary');
  actions.append(old.undo,old.redo,this.playerButton,importButton,exportButton,this.menu);header.replaceChildren(info,this.modeButtons,actions);
  const resourceDialog=element('dialog');resourceDialog.id='resourceDialog';resourceDialog.setAttribute('aria-labelledby','resourceTitle');const title=element('h2','原版资源、字体与缓存');title.id='resourceTitle';resourceDialog.append(title,$('vanillaStatus'));
  const resources=element('div',undefined,'resource-actions');for(const id of ['vanilla','vanillaZip','vanillaFolder'])resources.append(old[id]);resourceDialog.append(resources);const packOrder=element('section');packOrder.id='packOrder';packOrder.hidden=true;resourceDialog.append(packOrder);
  const fonts=element('div');fonts.id='fontTools';for(const id of ['importFont','resetFont','fontStatus'])fonts.append($(id));resourceDialog.append(fonts);
  const cache=[...document.querySelectorAll('.bottom>details')].find(node=>node.querySelector('summary')?.textContent==='字体与原版缓存');if(cache){cache.open=true;resourceDialog.append(cache);}
  resourceDialog.append(element('small','文件只在本机处理，不会上传。'),action('关闭',()=>resourceDialog.close(),'closeResources'));document.body.append(resourceDialog);this.resourceDialog=resourceDialog;resourceDialog.addEventListener('close',()=>this.menu.querySelector('summary').focus());
  document.querySelector('.sub').hidden=true;
 }
 wireTheme(select){
  const system=matchMedia('(prefers-color-scheme: dark)'),apply=()=>{document.documentElement.dataset.theme=resolveTheme(select.value,system.matches);};
  const saved=preference.read('theme');select.value=['light','dark'].includes(saved)?saved:'system';
  select.onchange=()=>{preference.write('theme',select.value);apply();};system.addEventListener('change',apply);apply();
 }
 toggleSidebar(open=document.body.dataset.sidebar==='closed'){
  document.body.dataset.sidebar=open?'open':'closed';this.sidebarButton.setAttribute('aria-expanded',String(open));preference.write('sidebar',open?'open':'closed');
 }
 buildPanels(){
  this.toggleSidebar(preference.read('sidebar')!=='closed');
  const browser=document.querySelector('.browser');this.editNavigation=element('div');this.editNavigation.id='editNavigation';browser.querySelector('.browser-tools .heading').textContent='控件';$('homeButton').textContent='总览';this.editNavigation.append(browser.querySelector('.browser-tools'),$('searchResults'),$('tree'));
  this.viewNavigation=element('div');this.viewNavigation.id='viewNavigation';const top=element('div',undefined,'view-navigation-top');top.append(element('strong','界面'));this.overview=action('总览',()=>$('homeButton').click(),'viewOverview');top.append(this.overview);this.viewNavigation.append(top);
  this.viewScreens=element('div');this.viewScreens.id='viewScreens';this.viewScreens.setAttribute('aria-label','界面缩略图导航');this.viewNavigation.append(this.viewScreens);
  this.viewExamples=element('details');this.viewExamples.id='viewExamples';this.viewExamples.append(element('summary','预览数据'),$('stateSamples'));
  this.runtime=$('scriptRuntime');browser.replaceChildren(this.runtime,this.viewExamples,this.viewNavigation,this.editNavigation);
  const inspector=document.querySelector('.inspector');this.playerPanel=element('section');this.playerPanel.id='playerPanel';this.playerPanel.append(element('h3','玩家状态'));this.playerSummary=element('div');this.playerSummary.id='playerSummary';const summaryDetails=element('details');summaryDetails.append(element('summary','摘要'),this.playerSummary);this.playerPanel.append(summaryDetails);this.playerPanel.append(action('收起',()=>this.togglePlayer(false),'closePlayer'));
  this.editInspector=element('section');this.editInspector.id='editInspector';const tabs=element('div',undefined,'inspector-tabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','编辑工具');this.rightButtons=new Map();this.rightPanes=new Map();
  for(const [id,label]of [['properties','属性'],['source','源码'],['data','数据'],['matrix','矩阵']]){const button=action(label,()=>this.openInspector(id),'inspect'+id[0].toUpperCase()+id.slice(1));button.setAttribute('role','tab');button.setAttribute('aria-controls','pane-'+id);tabs.append(button);this.rightButtons.set(id,button);const pane=element('div');pane.id='pane-'+id;pane.setAttribute('role','tabpanel');pane.setAttribute('aria-labelledby',button.id);this.rightPanes.set(id,pane);}
  this.editInspector.append(tabs,...this.rightPanes.values());this.rightPanes.get('properties').append($('properties'));const source=$('sourceDetails');source.open=true;this.rightPanes.get('source').append(source);
  const sim=$('simulationDetails');sim.querySelector('summary').textContent='预览数据与预设';this.manual=element('details');this.manual.id='manualSimulation';this.manual.append(element('summary','高级 › 手写模拟数据'));
  for(const id of ['simulation','simulate','importSimulation'])this.manual.append($(id));const help=[...sim.querySelectorAll(':scope>small')].find(node=>node.textContent.includes('formButtons'));if(help)this.manual.append(help);sim.append(this.manual);sim.open=true;
  this.rightPanes.get('data').append(sim);this.rightPanes.get('matrix').append($('matrixDetails'));inspector.replaceChildren(this.playerPanel,this.editInspector);
  this.toolbar=document.querySelector('.toolbar');const tools=this.toolbar.querySelector('div');$('mode').value='preview';$('mode').hidden=true;$('mode').setAttribute('aria-hidden','true');tools.className='editor-toolbar-tools';const display=element('details');display.id='displayMenu';const displaySummary=iconButton(element('summary'),'screen','画面尺寸与 GUI 缩放');display.append(displaySummary);const displayBody=element('div',undefined,'display-menu-body');for(const [id,label]of [['resolution','屏幕尺寸'],['guiScale','GUI 缩放']]){const field=element('label',label,'menu-field');field.append($(id));displayBody.append(field);}display.append(displayBody);const page=element('select');page.id='containerPage';page.hidden=true;page.setAttribute('aria-label','容器示例页');this.toolbar.append(page,$('zoom'),display);
  const bottom=document.querySelector('.bottom');bottom.id='bottomTools';this.bottomButtons=new Map();this.bottomPanes=new Map();const bottomTabs=element('div',undefined,'bottom-tabs');bottomTabs.setAttribute('role','tablist');bottomTabs.setAttribute('aria-label','检查和时间轴');
  for(const [id,label]of [['issues','问题检查'],['budget','控件预算'],['playback','动画 / 双屏']]){const button=action(label,()=>this.openBottom(id));button.setAttribute('role','tab');button.setAttribute('aria-controls','bottom-'+id);this.bottomButtons.set(id,button);bottomTabs.append(button);const pane=element('div');pane.id='bottom-'+id;pane.setAttribute('role','tabpanel');this.bottomPanes.set(id,pane);}
  bottomTabs.append(action('收起',()=>this.openBottom(null),'closeBottom'));
  const issuePane=this.bottomPanes.get('issues');issuePane.append($('count'),$('issues'));const budgetPane=this.bottomPanes.get('budget');for(const id of ['controlBudget','budgetBranches','controlStats','collectionStats','clickResult'])budgetPane.append($(id));const playback=$('playbackDetails');playback.open=true;this.bottomPanes.get('playback').append(playback);bottom.replaceChildren(bottomTabs,...this.bottomPanes.values());
 }
 buildFooter(){
  const footer=element('footer');footer.id='workspaceStatus';footer.setAttribute('aria-label','预览状态');this.previewLabel=element('span','默认模拟');this.previewLabel.id='previewPresetLabel';this.runtimeClock=element('div');this.runtimeClock.id='runtimeClockDock';
  this.issueButton=action('问题 0',()=>this.openBottom(this.bottom==='issues'?null:'issues'),'issueBadge');this.budgetButton=action('本包 0 · 原版 0',()=>this.openBottom(this.bottom==='budget'?null:'budget'),'budgetBadge');const animation=action('动画 / 双屏',()=>this.openBottom(this.bottom==='playback'?null:'playback'),'openPlayback');animation.className='edit-only';
  const status=$('scriptRunStatus');footer.append(this.previewLabel,status,this.runtimeClock,this.issueButton,this.budgetButton,animation);document.querySelector('main').after(footer);
 }
 wire(){
  const arrowTabs=(buttons,activate)=>buttons.forEach((button,index)=>button.addEventListener('keydown',event=>{const keys={ArrowRight:(index+1)%buttons.length,ArrowLeft:(index+buttons.length-1)%buttons.length,Home:0,End:buttons.length-1};if(Object.hasOwn(keys,event.key)){event.preventDefault();activate(keys[event.key]);buttons[keys[event.key]].focus();}}));
  arrowTabs([...this.rightButtons.values()],index=>this.openInspector([...this.rightButtons.keys()][index]));arrowTabs([...this.bottomButtons.values()],index=>this.openBottom([...this.bottomButtons.keys()][index]));
  document.addEventListener('keydown',event=>{if(canvasTabShortcut(event,{dialogOpen:Boolean(document.querySelector('dialog[open]'))})){event.preventDefault();this.setMode(this.mode==='view'?'edit':'view');}else if(event.key==='Escape'&&$('displayMenu').open){$('displayMenu').open=false;$('displayMenu').querySelector('summary').focus();}else if(event.key==='Escape'&&this.menu.open){this.menu.open=false;this.menu.querySelector('summary').focus();}});
  document.addEventListener('keydown',event=>{const step=historyShortcut(event,{dialogOpen:Boolean(document.querySelector('dialog[open]'))});if(step){event.preventDefault();$(step).click();}});
  // The page already accepts dropped files; show that while one is held over the window.
  let depth=0;const files=event=>[...(event.dataTransfer?.types||[])].includes('Files'),drop=()=>{depth=0;delete document.body.dataset.dropping;};
  document.addEventListener('dragenter',event=>{if(files(event)){depth++;document.body.dataset.dropping='true';}});
  document.addEventListener('dragleave',event=>{if(files(event)&&--depth<=0)drop();});document.addEventListener('drop',drop,true);
  document.addEventListener('pointerdown',event=>{for(const menu of [this.menu,$('displayMenu')])if(menu.open&&!menu.contains(event.target))menu.open=false;});
  this.menu.addEventListener('click',event=>{if(event.target.closest('button'))this.menu.open=false;});
  $('viewport').setAttribute('role','region');$('viewport').tabIndex=0;$('viewport').setAttribute('aria-label','游戏画面，Tab 切换看与改');
 }
 setMode(mode){if(!['view','edit'].includes(mode)||this.mode===mode)return;this.zooms[this.mode]=$('zoom').value;this.scrolls[this.mode]=document.querySelector('.browser').scrollTop;this.mode=mode;$('zoom').value=this.zooms[mode];this.layout();this.onMode(mode);document.querySelector('.browser').scrollTop=this.scrolls[mode];}
 layout(){
  const edit=this.mode==='edit';this.playerButton.hidden=!this.playerAvailable||edit;document.body.dataset.workspace=this.mode;document.body.dataset.playerOpen=String(!edit&&this.playerOpen);this.viewButton.setAttribute('aria-pressed',String(!edit));this.editButton.setAttribute('aria-pressed',String(edit));
  this.viewNavigation.hidden=edit;this.viewScreens.hidden=edit;this.editNavigation.hidden=!edit;this.editInspector.hidden=!edit;this.playerPanel.hidden=edit||!this.playerOpen;
  this.rightPanes.get('data').prepend(...(edit?[$('stateSamples')]:[]));if(!edit)this.viewExamples.append($('stateSamples'));this.viewExamples.hidden=edit||$('stateSamples').hidden;
  for(const [id,pane]of this.rightPanes){pane.hidden=id!==this.right;this.rightButtons.get(id).setAttribute('aria-selected',String(id===this.right));}
  $('bottomTools').hidden=!this.bottom;for(const [id,pane]of this.bottomPanes){pane.hidden=id!==this.bottom;this.bottomButtons.get(id).setAttribute('aria-selected',String(id===this.bottom));}
 }
 openInspector(id,{manual=false}={}){this.right=id;this.menu.open=false;this.setMode('edit');this.layout();if(id==='matrix')$('matrixDetails').open=true;if(id==='source')$('sourceDetails').open=true;if(id==='data')$('simulationDetails').open=true;if(manual){this.manual.open=true;$('simulation').focus();}else this.rightButtons.get(id)?.focus();this.onInspect?.(id);}
 openBottom(id){const previous=this.bottom;this.bottom=id;this.layout();if(id==='playback')$('playbackDetails').open=true;if(!id&&previous)$(previous==='issues'?'issueBadge':previous==='budget'?'budgetBadge':'openPlayback').focus();}
 togglePlayer(value=!this.playerOpen){if(value)this.onPlayer?.();this.playerOpen=value;this.layout();this.playerButton.setAttribute('aria-expanded',String(this.playerOpen));if(!value&&!this.playerButton.hidden)this.playerButton.focus();}
 attachRuntime(controller){this.runtimeClock.append(this.runtime.querySelector('.script-clock'));const body=this.runtime.querySelector('details>div'),setup=element('details');this.loading=element('small','正在启动脚本…');this.loading.id='scriptLoading';this.loading.setAttribute('role','status');body.prepend(this.loading);setup.id='scriptSetup';setup.append(element('summary','行为包与运行详情'));const pack=body.querySelector('select'),status=$('scriptStatus'),notes=[...body.children].filter(node=>node.tagName==='SMALL'&&node!==this.loading),extras=[...body.children].filter(node=>node.tagName==='DETAILS');setup.append(...notes,pack,status,...extras);body.append(setup);controller.onState=()=>this.runtimeState(controller);this.runtimeState(controller);}
 runtimeState(controller){
  const snapshot=controller.snapshot,active=controller.running;this.runtimeActive=active;this.playerAvailable=Boolean(controller.project?.packs.length);document.body.dataset.scriptRunning=String(active);this.loading.hidden=!active||controller.initialized;this.loading.textContent=snapshot?.type==='failed'?'脚本未能启动，请查看底部错误':'正在启动脚本…';controller.close.hidden=!(snapshot?.form||snapshot?.container);this.runtimeClock.hidden=!active;this.playerButton.hidden=!this.playerAvailable||this.mode==='edit';
  if(!this.playerAvailable&&this.playerOpen)this.togglePlayer(false);
  const state=snapshot?.state||controller.getWorking?.(controller.entry||controller.pack.value)?.state;this.playerSummary.replaceChildren();if(!state){this.playerSummary.append(element('p',active?'正在加载模拟玩家…':'启动脚本后查看当前模拟玩家。'));return;}
  const facts=[['身份','模拟玩家 · OP'],['维度',state.dimension||'overworld'],['背包',(state.inventory||[]).filter(Boolean).length+' / 36 格'],['玩家动态属性',Object.keys(state.player||{}).length+' 项'],['世界动态属性',Object.keys(state.world||{}).length+' 项'],['标签',(state.tags||[]).length+' 项'],['计分项',Object.keys(state.scores||{}).length+' 项']];
  const list=element('dl');for(const [key,value]of facts)list.append(element('dt',key),element('dd',value));this.playerSummary.append(list);
 }
 refresh({issues=[],budget,previewLabel}={}){
  const custom=issues.filter(issue=>!['vanilla-runtime','container-runtime'].includes(issue.category));this.issueButton.textContent='问题 '+custom.length;this.issueButton.className=custom.some(issue=>issue.severity==='error')?'danger':custom.length?'warning':'';this.issueButton.title='本包 '+custom.length+' 类；折叠的原版提示 '+(issues.length-custom.length)+' 类';
  if(budget){this.budgetButton.textContent='本包 '+budget.custom+' · 原版 '+budget.vanilla;this.budgetButton.className=budget.severity;this.budgetButton.title='已创建 '+budget.total+' 个控件（含隐藏）；点击查看口径和分支';}
  if(previewLabel){this.previewLabel.textContent=previewLabel;this.previewLabel.title=previewLabel;}
  this.viewExamples.hidden=this.mode==='edit'||$('stateSamples').hidden;
 }
 highlight(screenId,routeId){for(const card of this.viewScreens.querySelectorAll('.side-screen')){const selected=routeId?card.dataset.route===routeId:card.dataset.screen===screenId;card.classList.toggle('active',selected);if(selected)card.setAttribute('aria-current','page');else card.removeAttribute('aria-current');}}
}
