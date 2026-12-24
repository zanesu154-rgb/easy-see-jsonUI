import {test} from 'node:test';
import assert from 'node:assert/strict';
import {historyShortcut,resolveTheme} from '../src/editor-shell.js';
test('undo and redo shortcuts leave text fields and dialogs to the browser',()=>{
 const canvas={closest:()=>null},field={closest:()=>({})};
 assert.equal(historyShortcut({key:'z',ctrlKey:true,target:canvas}),'undo');
 assert.equal(historyShortcut({key:'Z',metaKey:true,shiftKey:true,target:canvas}),'redo');
 assert.equal(historyShortcut({key:'y',ctrlKey:true,target:canvas}),'redo');
 assert.equal(historyShortcut({key:'z',target:canvas}),null);
 assert.equal(historyShortcut({key:'z',ctrlKey:true,target:field}),null);
 assert.equal(historyShortcut({key:'z',ctrlKey:true,target:canvas},{dialogOpen:true}),null);
});
test('the theme follows the system unless light or dark was chosen',()=>{
 assert.equal(resolveTheme('system',true),'dark');assert.equal(resolveTheme('system',false),'light');
 assert.equal(resolveTheme('light',true),'light');assert.equal(resolveTheme('dark',false),'dark');assert.equal(resolveTheme(null,true),'dark');
});
