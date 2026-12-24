// Neutral while an official texture is being read; the checkerboard only marks textures that are really absent.
export function showMissingTexture(el,resource,{tile=16,slot=false,load,retry,refresh=()=>{}}){
  if(resource.pending&&load){
    el.classList.add('texture-loading');el.title=resource.message;
    load([resource.official]).then(()=>{if(!el.isConnected)return;el.classList.remove('texture-loading');el.title='';refresh();retry();});
    return;
  }
  el.title=resource.message||'贴图缺失';
  if(slot)el.classList.add('missing-slot-texture');
  else el.style.background=`repeating-conic-gradient(#a34e9a 0% 25%,#25202b 0% 50%) 0/${tile}px ${tile}px`;
}
