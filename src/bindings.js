import {simulationVariables} from './conditional-variables.js';
import {collectionScope} from './collections.js';
import {expression} from './expression.js';
import {engineState} from './engine-state.js';

const properties = new Set(['visible', 'text', 'texture', 'alpha', 'color', 'size', 'offset', 'enabled', 'clip_ratio', 'grayscale']);
// State a property bag can start with; text and textures refer to their bag entry by name instead.
const initialState = new Set(['visible', 'enabled', 'clip_ratio']);

/**
 * One control with its bindings applied. `sources` reads other controls, `assumed` adds values for names nobody provides,
 * and `typed` holds what the viewer entered, by property name; it wins over whatever a binding writes to that property.
 */
export function runtimeObject(obj, form, simulation = {}, parentContext = {}, sources, {assumed = {}, typed = {}} = {}) {
  const title = simulation.formTitle ?? form?.title ?? '';
  const body = simulation.formBody ?? form?.fields.find(f => f.kind === 'body')?.text ?? '';
  const scope = collectionScope(obj, parentContext, simulation, form);
  // Copy the surrounding context first and fill gaps afterwards: engines copy one whole object much faster than they merge several.
  const context = {...scope.context};
  const base = {
    ...(simulation.containerTitle!==undefined||scope.containerIndex!==undefined?{'#toggle_state':false}:{}),
    ...simulationVariables(simulation),
    '#using_touch':simulation.touch??false,
    '$touch': simulation.touch ?? false
  };
  for (const key in base) if (!Object.hasOwn(context, key)) context[key] = base[key];
  Object.assign(context, {
    '#title_text': title, '#text': title, '#name': title,
    '#body_text': body, '#form_text': body,
    '#hud_title_text_string': simulation.title || '',
    '#hud_subtitle_text_string': simulation.subtitle || '',
    '#hud_actionbar_text_string': simulation.actionbar || '',
    ...simulation.bindings,
    ...(obj._eventContext||parentContext._eventContext),
    _eventContext:obj._eventContext||parentContext._eventContext,
    _eventTick:obj._eventTick??parentContext._eventTick??simulation.runtimeSceneTick
  });
  if (scope.index !== undefined) {
    context['#form_button_text'] = scope.context['#form_button_text'];
    context['#form_button_texture'] = scope.context['#form_button_texture'];
    context._collectionIndex = scope.index;
  }
  for (const [key, value] of Object.entries(obj)) {
    // The values worked out for this control are written without "|default"; a bare default only fills a gap.
    if (!key.startsWith('$')) continue;
    if (!key.endsWith('|default')) context[key] = value;
    else if (!Object.hasOwn(context, key.slice(0, -8))) context[key.slice(0, -8)] = value;
  }
  const result = {...obj}, trace = [], own = {};
  for (const [key, value] of Object.entries(obj.property_bag && typeof obj.property_bag === 'object' && !Array.isArray(obj.property_bag) ? obj.property_bag : {})) {
    if (!key.startsWith('#') || typeof value === 'string' && value.startsWith('$')) continue;
    const initial = Object.hasOwn(simulation.bindings || {}, key) ? simulation.bindings[key] : value;
    context[key] = own[key] = initial;
    if (initialState.has(key.slice(1))) result[key.slice(1)] = initial;
  }
  if (typeof result.ignored === 'string') {
    const evaluated = expression(result.ignored, context);
    trace.push({expression: result.ignored, target: 'ignored', ...evaluated});
    if (!evaluated.error) result.ignored = evaluated.value;
  }
  // Values the game would report. They only step in for a name that nothing else provides.
  const engine = engineState(simulation);
  const assume = (source, given = {}) => {
    let values = null;
    for (const name of typeof source === 'string' ? source.match(/#\w+/g) || [] : []) {
      if (Object.hasOwn(context, name) || Object.hasOwn(given, name)) continue;
      const value = Object.hasOwn(engine, name) ? engine[name] : name.endsWith('_enabled') ? true : assumed[name];
      if (value !== undefined) (values ??= {})[name] = value;
    }
    return values;
  };
  const assign = (target, value) => {
    if (Object.hasOwn(typed, target)) value = typed[target];
    context[target] = own[target] = value;
    const key = target.replace(/^#/, '');
    if (properties.has(key)) result[key] = value;
  };
  for (const binding of Array.isArray(obj.bindings) ? obj.bindings : []) {
    if (!binding || typeof binding !== 'object' || Array.isArray(binding)) continue;
    const name=binding.binding_name;
    if (typeof name === 'boolean') assign(binding.binding_name_override ?? '#visible', name);
    else if (name) {
      let evaluated,guess=null;
      if(Object.hasOwn(context,name))evaluated={value:context[name]};
      else if(typeof name==='string'&&name.startsWith('(')){
        // Binding-name expressions can contain variables naming other bindings.
        const source=name.replace(/\$[\w:]+/g,key=>typeof context[key]==='string'&&/^#[\w]+$/.test(context[key])?context[key]:key);
        guess=assume(source);
        evaluated=expression(source,context,guess);
      }else if((guess=assume(name)))evaluated={value:guess[name]};
      else evaluated={error:'缺少模拟值 '+name};
      if(evaluated.error)trace.push({expression:name,...evaluated});
      else if(binding.binding_name_override){assign(binding.binding_name_override,evaluated.value);trace.push({expression:name,target:binding.binding_name_override,...evaluated,...(guess&&{assumed:true})});}
      else own[name]=evaluated.value;
    }
    if (typeof binding.source_property_name === 'boolean' && binding.target_property_name) assign(binding.target_property_name, binding.source_property_name);
    if (typeof binding.source_property_name !== 'string') continue;
    // "source_control_name" reads the property of another control.
    let sourceName = binding.source_control_name;
    if (typeof sourceName === 'string' && sourceName.startsWith('$')) sourceName = context[sourceName];
    // It can also be put together from variables, such as ("tab_" + $name).
    else if (typeof sourceName === 'string' && sourceName.startsWith('(')) sourceName = expression(sourceName, context).value;
    const source = typeof sourceName === 'string' && sources?.(sourceName, binding);
    const guess = assume(binding.source_property_name, source || {});
    const evaluated = expression(binding.source_property_name, source ? {...context, ...source} : context, guess);
    trace.push({expression: binding.source_property_name, target: binding.target_property_name, ...evaluated, ...(guess && {assumed: true})});
    if (!evaluated.error && binding.target_property_name) assign(binding.target_property_name, evaluated.value);
  }
  for (const target of Object.keys(typed)) assign(target, typed[target]);
  if (typeof result.text === 'string' && result.text.startsWith('#')) {
    if (Object.hasOwn(context, result.text)) result.text = context[result.text];
    else {
      trace.push({expression: result.text, error: '缺少模拟值 ' + result.text});
      result.text = '';
    }
  }
  if (typeof result.texture === 'string' && Object.hasOwn(context, result.texture)) result.texture = context[result.texture];
  const output = {
    ...result, visible: scope.missing ? false : result.visible,
    _containerIndex:scope.containerIndex,_containerItem:scope.item,_containerTexture:scope.item?.texture,
    _collectionIndex: scope.index, _collectionMissing: scope.missing || false,
    _trace: trace, _context: context
  };
  // What other controls can read from this one. Not enumerable, so it never counts as part of the control itself.
  for (const key of ['visible', 'enabled', 'text', 'texture']) if (output[key] !== undefined) own['#' + key] ??= output[key];
  own['#visible'] ??= true;
  return Object.defineProperty(output, '_own', {value: own});
}
