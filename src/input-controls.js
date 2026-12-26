import {sliderValue} from './form-inputs.js';

/**
 * Lets the viewer use sliders and text boxes on the canvas. `scene()` is whatever is drawn at that moment, `choices()` the
 * entered values of its screen, and `redraw()` draws again, because other controls may read those values.
 */
export function inputControls({scene,choices,redraw}){
 let typing=null;
 const stop=()=>{if(!typing)return;const {field}=typing;typing=null;field.remove();};
 return {
  get typing(){return typing;},stop,
  /** Text goes through a real, invisible field, so input methods work; the canvas shows it in the game's font. */
  type(node,element,options){
   const key=scene().scene.inputs.keys.get(node.id);if(typing?.key===key)return;stop();
   const field=document.createElement(options.enabled_newline===true?'textarea':'input'),box=element.getBoundingClientRect(),limit=Number(options.max_length);
   field.value=scene().scene.inputs.textOf(key,scene().scene.runtime);field.className='canvas-typing';field.setAttribute('aria-label','输入框内容');field.autocomplete='off';field.spellcheck=false;
   if(limit>0)field.maxLength=limit;
   Object.assign(field.style,{left:box.left+'px',top:box.top+'px',width:box.width+'px',height:box.height+'px'});
   let waiting=false;
   field.oninput=()=>{choices().set(key,field.value);if(waiting)return;waiting=true;requestAnimationFrame(()=>{waiting=false;redraw();});};
   field.onkeydown=event=>{event.stopPropagation();if(event.isComposing)return;if(event.key==='Escape'||event.key==='Enter'&&field.tagName==='INPUT')field.blur();};
   field.onblur=()=>{if(typing?.field!==field)return;stop();redraw();};
   document.body.append(field);typing={key,id:node.id,field};field.focus({preventScroll:true});redraw();
  },
  /** The bar and its knob act as one: pressing anywhere on them moves the knob there, dragging follows the pointer. */
  slide(element,sliderId,boxId){
   if(element._slideInstalled)return;element._slideInstalled=true;
   let held=null,hovered=false;
   const show=()=>{const state=held!==null?'pressed':hovered?'hover':'default';for(const id of [sliderId,boxId])if(id)scene()?.setState(id,state);};
   const move=event=>{
    const current=scene(),options=current.scene.runtime.get(sliderId),bar=current.elements.get(sliderId)?.getBoundingClientRect();if(!options||!bar?.width||!bar.height)return;
    const value=sliderValue(options,options.slider_direction==='vertical'?(event.clientY-bar.top)/bar.height:(event.clientX-bar.left)/bar.width);
    choices().set(current.scene.inputs.keys.get(sliderId),value);current.setSlider(sliderId,value);
   };
   const release=()=>{if(held===null)return;held=null;show();redraw();};
   element.addEventListener('pointerenter',()=>{hovered=true;show();});
   element.addEventListener('pointerleave',()=>{hovered=false;show();});
   element.addEventListener('pointerdown',event=>{if(event.button!==0)return;event.stopPropagation();held=event.pointerId;element.setPointerCapture(held);move(event);show();});
   element.addEventListener('pointermove',event=>{if(held===event.pointerId)move(event);});
   element.addEventListener('pointerup',release);element.addEventListener('pointercancel',release);element.addEventListener('lostpointercapture',release);
  }
 };
}
