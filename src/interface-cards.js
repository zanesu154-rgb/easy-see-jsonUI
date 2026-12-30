import {restingOffsets} from './animations.js';
import {gameFontFamily} from './game-font.js';
import {resolveProject,resolveScene} from './resolver.js';
import {nodes} from './core.js';
import {instantiateCollections} from './collections.js';
import {layoutScene} from './layout.js';
import {presentScene} from './scene-presentation.js';
import {sceneIssues} from './diagnostics.js';
import {textureResource} from './resources.js';
import {tintFilter} from './tint.js';
import {textureInfo,textureRegion,tileSize} from './texture-style.js';
import {nineSlice,sliceRects} from './engine/nine-slice.js';
import {languageTexts} from './engine/language.js';
import {packContent} from './container-samples.js';
import {nodeContains,screenLabel,UNUSED,UNUSED_NOTE} from './navigation.js';

// The pattern is one drawing step, however small the tiles are.
function fillTiles(context,image,[w,h],r){
  const pattern=context.createPattern(image,'repeat');pattern.setTransform(new DOMMatrix([w/image.width,0,0,h/image.height,0,0]));
  context.save();context.translate(r.x,r.y);context.fillStyle=pattern;context.fillRect(0,0,r.w,r.h);context.restore();
}

export function cardAnalysis(files,screen,simulation,route){
  simulation=route?.kind==='container'?{...simulation,containerTitle:route.sample}:simulation;
  const resolved=route?.kind==='container'?resolveScene(files,screen.file,simulation,screen.node.name):resolveProject(files,screen.file),instances=instantiateCollections(resolved.data,files,screen.file,simulation,undefined,{rootName:screen.node.name,previewFactory:!route&&Boolean(screen.node.obj.factory)}),all=nodes(instances.data);
  const rootId=route?.node.id||screen.node.id;
  // Layout and counts must use this branch, including hidden descendants, rather
  // than every sibling under long_form. Keep original paths for diagnostics.
  const ns=route?all.filter(n=>nodeContains(route.node,n)).map(n=>n.id===rootId?{...n,parent:null}:n):all;
  const scene=layoutScene(ns,rootId,{width:640,height:360,simulation,mode:'preview',texts:languageTexts(files),restingOffset:restingOffsets(files,screen.file)}),presentation=presentScene(ns,scene);
  let issues=sceneIssues({parsed:{data:resolved.data},resolved,ns,runtime:scene.runtime,files,file:screen.file,rootName:screen.node.name,layoutIssues:scene.issues});
  if(route)issues=issues.filter(issue=>!issue.path&&!issue.paths?.length||(issue.paths||[issue.path]).some(path=>path.every((part,i)=>route.node.path[i]===part)||route.node.path.every((part,i)=>path[i]===part)));
  const content=route?.kind==='container'?packContent(ns,resolved.origins,screen.node.name):null;
  return {scene,presentation,issues,content};
}

// A local layout overview, not a second editor renderer. Selection always opens
// the full fidelity canvas. No imported scripts or remote image URLs are run.
async function thumbnail(canvas,files,screen,simulation,route,isActive=()=>true){
  if(!isActive())return;
  const {scene,presentation,issues,content}=cardAnalysis(files,screen,simulation,route);
  const context=canvas.getContext('2d');context.setTransform(1,0,0,1,0,0);context.fillStyle='#252c38';context.fillRect(0,0,320,180);context.scale(.5,.5);
  const visual=[...presentation].filter(([id,item])=>item.visible&&item.opacity>0&&item.rect.w>0&&item.rect.h>0&&['image','label','button'].includes(scene.runtime.get(id)?.type)).map(([,item])=>item.rect);
  if(visual.length){
    const left=Math.min(...visual.map(r=>r.x)),top=Math.min(...visual.map(r=>r.y)),width=Math.max(...visual.map(r=>r.x+r.w))-left,height=Math.max(...visual.map(r=>r.y+r.h))-top;
    const scale=Math.min(608/Math.max(width,1),328/Math.max(height,1));
    context.translate((640-width*scale)/2,(360-height*scale)/2);context.scale(scale,scale);context.translate(-left,-top);
  }
  const imageCache=new Map(),pathCache=new Map(),pending=new Set();
  const imageFor=path=>{if(!imageCache.has(path))imageCache.set(path,(async()=>{const url=URL.createObjectURL(new Blob([files.get(path)]));try{const image=new Image();image.src=url;await image.decode();return image;}finally{URL.revokeObjectURL(url);}})());return imageCache.get(path);};
  for(const [id,item]of [...presentation].sort(([,a],[,b])=>a.layer-b.layer)){
    if(!canvas.isConnected||!isActive())return;
    if(!item.visible)continue;
    const obj=scene.runtime.get(id),r=item.rect;context.save();context.globalAlpha=item.opacity;
    if(item.clip){context.beginPath();context.rect(item.clip.x,item.clip.y,item.clip.w,item.clip.h);context.clip();}
    if(obj.type==='image'&&!pathCache.has(obj.texture)){const found=textureResource(files,screen.file,obj.texture);pathCache.set(obj.texture,found.path);if(found.pending)pending.add(found.official);}
    const path=obj.type==='image'&&pathCache.get(obj.texture);
    if(path){
      try{const image=await imageFor(path);context.imageSmoothingEnabled=false;context.filter=tintFilter(obj.color)||'none';const info=textureInfo(files,path),region=textureRegion(obj),slice=nineSlice(info.metadata,info.dimensions,obj),tile=!region&&!slice&&tileSize(info,obj,r);if(region)context.drawImage(image,...region,r.x,r.y,r.w,r.h);else if(slice)for(const part of sliceRects(slice,info.dimensions,r.w,r.h))context.drawImage(image,part.sx,part.sy,part.sw,part.sh,r.x+part.x,r.y+part.y,part.w,part.h);else if(tile)fillTiles(context,image,tile,r);else context.drawImage(image,r.x,r.y,r.w,r.h);}catch{}
    }else if(['panel','screen','button'].includes(obj.type)){context.strokeStyle=obj.type==='button'?'#8bbda5':'#526575';context.strokeRect(r.x,r.y,r.w,r.h);}
    if(scene.textLayouts.has(id)){
      const layout=scene.textLayouts.get(id);context.font='8px '+gameFontFamily;context.fillStyle=item.color?`rgb(${item.color.map(c=>c*255).join(',')})`:'#e3e8ef';context.textBaseline='top';
      layout.lines.forEach((line,i)=>{let x=r.x;for(const glyph of line.glyphs){context.fillText(glyph.char,x,r.y+i*layout.lineHeight);x+=glyph.width;}});
    }
    context.restore();
  }
  const visible=[...presentation].filter(([id,item])=>item.visible&&item.opacity>0&&(!content||content.has(id))&&['image','label','button','custom'].includes(scene.runtime.get(id)?.type)).length;
  // Values that only the running game provides are not problems in the pack.
  return {total:scene.total,issues:issues.filter(issue=>!['vanilla-runtime','container-runtime'].includes(issue.category)).length,visible,pending:[...pending]};
}

const generations=new WeakMap(),observers=new WeakMap();
export function interfaceCards(container,model,files,{simulation,presetFor,openScreen,openRoute,compact=false,lazy=false,cardData,loadTextures,sampleFor,notice=''}){
  observers.get(container)?.disconnect();const generation={};generations.set(container,generation);const active=()=>container.isConnected&&!container.hidden&&generations.get(container)===generation;
  let running=false;const queue=[];
  container.replaceChildren();const jobs=[];
  if(notice){const line=document.createElement('p');line.className='import-notice';line.textContent=notice;container.append(line);}
  for(const [category,screens]of model.groups){
    const wall=document.createElement('div');wall.className='screen-cards';
    const later=[],unused=category===UNUSED;
    if(unused){
      // Kept within reach but folded, and drawn only when opened.
      const group=document.createElement('details'),summary=document.createElement('summary'),note=document.createElement('p');
      group.className='unused-screens';summary.textContent=category+'（'+screens.length+'）';note.textContent=UNUSED_NOTE;group.append(summary,note,wall);container.append(group);
      if(!lazy)group.addEventListener('toggle',()=>{queue.push(...later.splice(0));drain();});
    }else{const heading=document.createElement('h3');heading.textContent=category;container.append(heading,wall);}
    for(const screen of screens){
      // Mounted definitions are reachable from their branch card.
      if(model.routes.some(route=>route.definition?.id===screen.id))continue;
      const routes=model.routes.filter(route=>route.screen.id===screen.id),entries=routes.length?routes.map(route=>({route,label:route.label})):[{label:screenLabel(screen)}];
      for(const entry of entries){
        const card=document.createElement('button');card.className=compact?'side-screen':'screen-card';card.title=screen.file;card.dataset.screen=screen.id;
        if(entry.route)card.dataset.route=entry.route.id;
        const canvas=document.createElement('canvas');canvas.width=320;canvas.height=180;canvas.setAttribute('aria-label','布局缩略图');
        const name=document.createElement('strong');name.textContent=entry.label;
        const stats=document.createElement('small');stats.textContent='布局缩略图 · 正在计算…';
        card.append(canvas,name,stats);wall.append(card);card.onclick=()=>entry.route?openRoute(entry.route):openScreen(screen);
        // Working out the sample page of a container resolves its whole screen, so cards do it when they are drawn.
        const makeSample=()=>{
          if(entry.route)return presetFor(entry.route);
          let sample={...simulation};
          for(const trigger of screen.triggers||[]){
            if(!/^[A-Z][A-Z0-9_]*:/.test(trigger.name))continue;
            const key=trigger.fields.some(f=>/subtitle/.test(f))?'subtitle':trigger.fields.some(f=>/actionbar/.test(f))?'actionbar':trigger.fields.some(f=>/hud_title/.test(f))?'title':null;
            if(key&&!sample[key])sample={...sample,[key]:trigger.name+'示例'};
          }
          return sampleFor?{...sample,...sampleFor(screen,sample)}:sample;
        };
        const playerData=cardData?.(screen,entry.route,makeSample);let sample=null;if(playerData){card.dataset.playerState=playerData.status;const caption=document.createElement('span');caption.className='thumbnail-state';caption.textContent=playerData.caption||'当前玩家存档';card.append(caption);if(!playerData.simulation){stats.textContent=caption.textContent;continue;}sample=playerData.simulation;}
        const job={card,run:async()=>{try{const result=await thumbnail(canvas,files,screen,sample??=makeSample(),entry.route,active);if(result){card.dataset.count=result.total;stats.textContent=`定义 ${result.total} · 问题 ${result.issues} 类`+(result.visible?'':' · 模拟数据未触发显示');
          // Draw this card once more when the textures it lacked have been read.
          if(result.pending.length&&loadTextures)loadTextures(result.pending).then(count=>{if(count&&active()){queue.push(job);drain();}});}}catch{stats.textContent='布局暂不可预览，点击查看定义与诊断';}}};
        (unused&&!lazy?later:jobs).push(job);
      }
    }
  }
  // Side navigation only paints cards near the scroll viewport. Editing and
  // fast script ticks must not parse every dormant screen to draw the sidebar.
  const drain=async()=>{if(running)return;running=true;try{while(queue.length&&active()){await queue.shift().run();await new Promise(resolve=>requestAnimationFrame(resolve));}}finally{running=false;}};
  if(lazy&&globalThis.IntersectionObserver){
    const byCard=new Map(jobs.map(job=>[job.card,job])),observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){const job=byCard.get(entry.target);if(job){byCard.delete(entry.target);observer.unobserve(entry.target);queue.push(job);}}drain();},{root:container.closest('aside'),rootMargin:'160px'});
    observers.set(container,observer);jobs.forEach(job=>observer.observe(job.card));
  }else{queue.push(...jobs);drain();}
}
