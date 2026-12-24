import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {gameAdvance} from '../src/game-font.js';
import {PreviewFont} from '../src/preview-font.js';

test('Latin letters take the built-in font widths and other characters keep the calibrated ones',()=>{
 const width=char=>({A:6,t:4,é:6})[char];
 assert.equal(gameAdvance('t',9,width),4);assert.equal(gameAdvance('A',18,width),12);assert.equal(gameAdvance('é',9,width),6);
 assert.equal(gameAdvance('中',9,()=>8),9);assert.equal(gameAdvance('×',9,()=>6),5);assert.equal(gameAdvance(' ',9,()=>4),4);
});
test('widths fall back to the approximation until the font has loaded',()=>{
 const font=new PreviewFont();assert.equal(font.measure('A',9),6);assert.equal(font.measure('中',9),9);assert.equal(font.natural,true);
});
test('both bundled fonts ship with their licence',()=>{
 for(const [font,licence]of [['macsMinecraft-Regular.woff2','macsMinecraft-OFL.txt'],['unifont-16.0.04.woff2','unifont-16.0.04-OFL.txt']]){
  assert.ok(existsSync(new URL('../fonts/'+font,import.meta.url)));
  assert.match(readFileSync(new URL('../fonts/'+licence,import.meta.url),'utf8'),/SIL OPEN FONT LICENSE/i);
 }
});
