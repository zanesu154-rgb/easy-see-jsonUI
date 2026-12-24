import {downloadOfficial,officialCache} from './official-resources.js';
import {officialPaths,officialState} from './official-paths.js';
import {VANILLA} from './resources.js';

const sidecar=path=>path.replace(/\.(png|jpe?g)$/i,'.json');

// Reads single textures from the pinned official repository when a view needs them.
// Everything loaded stays in `store`, so undo or a new import does not lose it.
export class OfficialTextures {
  constructor({fetcher,cache=officialCache,available=officialPaths,state=officialState,concurrency=16,onLoad=()=>{},onIdle=()=>{}}={}){
    Object.assign(this,{fetcher,cache,available,state,concurrency,onLoad,onIdle});
    this.store=new Map();this.entries=new Map();this.queue=[];this.background=[];this.active=0;this.batch={loaded:0,failed:0};
    this.stats={cached:0,downloaded:0};
  }
  // Resolves with the number of requested textures that are ready to use.
  async load(paths,{background=false}={}){
    const results=await Promise.all([...new Set(paths)].filter(path=>this.available.has(path)).map(path=>this.one(path,background)));
    return results.filter(Boolean).length;
  }
  one(path,background){
    if(this.store.has(VANILLA+path)){this.onLoad(this.files(path));return Promise.resolve(true);}
    if(this.state.failed.has(path))return Promise.resolve(false);
    let entry=this.entries.get(path);
    if(!entry){
      entry={path,background};entry.promise=new Promise(resolve=>{entry.resolve=resolve;});
      this.entries.set(path,entry);(background?this.background:this.queue).push(entry);
    }else if(entry.background&&!background&&!entry.started){
      // Something on screen now needs a texture that was only being preloaded.
      entry.background=false;this.queue.push(entry);
    }
    this.pump();return entry.promise;
  }
  files(path){return new Map([path,sidecar(path)].map(name=>VANILLA+name).filter(name=>this.store.has(name)).map(name=>[name,this.store.get(name)]));}
  pump(){
    while(this.active<this.concurrency){
      const entry=this.queue.shift()||this.background.shift();if(!entry)break;
      if(!entry.started){entry.started=true;this.active++;this.run(entry);}
    }
  }
  async run(entry){
    const {path}=entry,extra=sidecar(path);let ok=false;
    try{
      // The nine-slice description must arrive with its image, or borders are drawn stretched.
      const names=[path,...(extra!==path&&this.available.has(extra)?[extra]:[])];
      const contents=await Promise.all(names.map(name=>downloadOfficial(name,{fetcher:this.fetcher,cache:this.cache,stats:this.stats})));
      names.forEach((name,i)=>this.store.set(VANILLA+name,contents[i]));ok=true;this.batch.loaded++;
      this.onLoad(this.files(path));
    }catch{this.state.failed.add(path);this.batch.failed++;}
    this.entries.delete(path);this.active--;entry.resolve(ok);this.pump();
    if(!this.active&&!this.entries.size){const batch=this.batch;this.batch={loaded:0,failed:0};this.onIdle(batch);}
  }
  // Allow failed textures to be requested again.
  retry(){const paths=[...this.state.failed];this.state.failed.clear();return paths;}
}
