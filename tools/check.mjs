import fs from 'node:fs';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {FORMATS,clipOptions,gifInfo,webpInfo,inspectAnimation} from '../media.js';
import {animatedGif} from './fixtures.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
for(const file of ['app.js','media.js','engine.js','mp4.js','sw.js','worker/index.js']){const result=spawnSync(process.execPath,['--check',file],{cwd:root,encoding:'utf8'});assert.equal(result.status,0,result.stderr);}
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8'),app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const ids=new Set([...html.matchAll(/id="([^"]+)"/g)].map(m=>m[1]));for(const [,id]of app.matchAll(/\$\('([^']+)'\)/g))assert(ids.has(id),'Missing UI: '+id);
assert(!html.includes('WhatsApp’a paylaş'),'The UI must not imply a normal file share installs a sticker.');
assert(html.includes('value="mp4"'));assert.equal(FORMATS.mp4.mime,'video/mp4');
assert.deepEqual(clipOptions('mp4','0','5'),{start:0,duration:5});assert.equal(clipOptions('webp',0,10).duration,10);
for(const options of [['mp4',0,6],['gif',0,10],['mp4',-1,2],['webp',0,NaN],['invalid',0,2]])assert.throws(()=>clipOptions(...options));
const info=gifInfo(animatedGif());assert.equal(info.frames,6);assert.equal(info.durationMs,1200);assert.equal(gifInfo(animatedGif(1)).frames,1);
assert.throws(()=>gifInfo(animatedGif().subarray(0,40)));assert.throws(()=>inspectAnimation('gif',animatedGif(1)));
assert.throws(()=>webpInfo(new Uint8Array([1,2,3])));
const sw=fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8');for(const asset of ['app.js','media.js','config.js'])assert(sw.includes(asset));assert(sw.includes('key.startsWith("loopsticker-shell-")'),'SW must preserve caches owned by other apps.');
console.log('PASS: Module syntax, complete UI wiring, format/duration validation, animated/static/truncated GIF detection and scoped service-worker assets.');
