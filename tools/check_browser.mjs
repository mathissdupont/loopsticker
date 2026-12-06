import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {animatedGif} from './fixtures.mjs';
import {gifInfo,webpInfo} from '../media.js';
import {readMp4Info} from '../mp4.js';

const root=path.resolve(fileURLToPath(new URL('../',import.meta.url)));
const browserPath=process.env.LOOP_CHROME||['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe','C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe','/usr/bin/chromium','/usr/bin/google-chrome','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(file=>fs.existsSync(file));
assert(browserPath,'Set LOOP_CHROME to Chrome/Chromium.');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'loop-browser-'));
const sourceFile=path.join(temp,'motion.gif');fs.writeFileSync(sourceFile,animatedGif());
const staticFile=path.join(temp,'still.gif');fs.writeFileSync(staticFile,animatedGif(1));
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png'};
const server=http.createServer((request,response)=>{
 const url=new URL(request.url,'http://localhost'),relative=decodeURIComponent(url.pathname).replace(/^\/loopsticker\//,'')||'index.html',file=path.resolve(root,relative);
 if(!file.startsWith(root+path.sep)&&file!==root){response.writeHead(403).end();return;}
 fs.readFile(file,(error,data)=>{if(error){response.writeHead(404).end();return;}response.writeHead(200,{'content-type':mime[path.extname(file)]||'application/octet-stream','cache-control':'no-store'});response.end(data);});
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const browser=spawn(browserPath,['--headless=new','--remote-debugging-port=0',`--user-data-dir=${path.join(temp,'profile')}`,'--no-first-run','--no-default-browser-check','--window-size=1440,1100','about:blank'],{windowsHide:true,stdio:'ignore'});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));let socket;
try{
 const active=path.join(temp,'profile','DevToolsActivePort');for(let i=0;i<100&&!fs.existsSync(active);i++)await sleep(100);assert(fs.existsSync(active));
 const port=fs.readFileSync(active,'utf8').split('\n')[0],tabs=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
 socket=new WebSocket(tabs.find(tab=>tab.type==='page').webSocketDebuggerUrl);await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject});
 let serial=0;const pending=new Map(),errors=[],requests=[];
 const rpc=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
 socket.onmessage=event=>{const message=JSON.parse(event.data);if(message.method==='Network.requestWillBeSent')requests.push(message.params.request.url);if(message.method==='Runtime.exceptionThrown')errors.push(message.params);if(message.id){const call=pending.get(message.id);pending.delete(message.id);if(message.error)call.reject(message.error);else call.resolve(message.result);}};
 const evaluate=async expression=>{const result=await rpc('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});assert(!result.exceptionDetails,JSON.stringify(result.exceptionDetails));return result.result.value;};
 const wait=async(expression,seconds=20)=>{for(let i=0;i<seconds*10;i++){if(await evaluate(expression))return;await sleep(100);}throw Error('Timed out: '+expression+'; status: '+await evaluate("document.getElementById('status')?.textContent"));};
 const upload=async file=>{const {root:doc}=await rpc('DOM.getDocument'),{nodeId}=await rpc('DOM.querySelector',{nodeId:doc.nodeId,selector:'#file-input'});await rpc('DOM.setFileInputFiles',{nodeId,files:[file]});};
 const setFormat=async format=>evaluate(`document.getElementById('output-format').value=${JSON.stringify(format)};document.getElementById('output-format').dispatchEvent(new Event('change'))`);
 const animatedColors=async()=>evaluate("(async()=>{const response=await fetch(document.getElementById('download').href),decoder=new ImageDecoder({data:await response.arrayBuffer(),type:response.headers.get('content-type')});await decoder.tracks.ready;const count=decoder.tracks.selectedTrack.frameCount,canvas=document.createElement('canvas');canvas.width=canvas.height=1;const ctx=canvas.getContext('2d'),colors=[];for(const index of [0,count-1]){const frame=await decoder.decode({frameIndex:index});ctx.drawImage(frame.image,256,256,1,1,0,0,1,1);colors.push([...ctx.getImageData(0,0,1,1).data]);frame.image.close()}decoder.close();return colors})()");
 const convert=async()=>{await evaluate("document.getElementById('convert').click()");await wait("!document.getElementById('convert').disabled&&(document.getElementById('result').classList.contains('show')||document.getElementById('status').classList.contains('error'))",240);assert(await evaluate("document.getElementById('result').classList.contains('show')"),await evaluate("document.getElementById('status').textContent"));};
 await rpc('Network.enable');await rpc('Runtime.enable');await rpc('Page.enable');await rpc('Page.navigate',{url:origin+'/loopsticker/'});await wait("document.getElementById('route-explainer')?.textContent.includes('WhatsApp')");
 assert.equal(await evaluate("document.getElementById('output-format').value"),'mp4');
 await evaluate("navigator.canShare=()=>true;navigator.share=async data=>{window.testSharedFile=data.files[0]}");
 await upload(sourceFile);console.log('Testing actual FFmpeg/WASM MP4 encoding…');await convert();
 const video=await evaluate("(()=>{const v=document.getElementById('result-video');return {width:v.videoWidth,height:v.videoHeight,duration:v.duration,name:document.getElementById('download').download}})()");
 await wait("document.getElementById('result-video').readyState>=2");assert.equal(video.name,'loopsticker.mp4');assert.equal(await evaluate("document.getElementById('result-video').videoWidth"),512);
 const pixels=await evaluate("(async()=>{const video=document.getElementById('result-video');video.pause();const canvas=document.createElement('canvas');canvas.width=canvas.height=1;const ctx=canvas.getContext('2d');async function pixel(time){await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('seek timeout')),5000);video.onseeked=()=>{clearTimeout(timer);resolve()};video.currentTime=time});ctx.drawImage(video,256,256,1,1,0,0,1,1);return [...ctx.getImageData(0,0,1,1).data]}return [await pixel(.1),await pixel(.7)]})()");
 assert(pixels[0][0]>150&&pixels[0][2]<100,'First frame should be red.');assert(pixels[1][2]>150&&pixels[1][0]<100,'Later frame should be blue; the output must preserve animation.');
 const mp4Bytes=Uint8Array.from(await evaluate("(async()=>[...new Uint8Array(await(await fetch(document.getElementById('download').href)).arrayBuffer())])()"));
 const mp4File=path.join(temp,'native.mp4');fs.writeFileSync(mp4File,mp4Bytes);
 const originalInfo=await readMp4Info(new Blob([mp4Bytes]));assert(originalInfo);assert.equal(originalInfo.hasAudio,false);assert.equal(originalInfo.width,512);
 await evaluate("document.getElementById('share-output').click()");assert.equal(await evaluate('window.testSharedFile.type'),'video/mp4');
 await evaluate("document.querySelector('[data-platform=iphone]').click()");assert((await evaluate("document.getElementById('handoff-steps').textContent")).includes('Fotoğraflar'));
 await setFormat('gif');assert.equal(await evaluate("document.getElementById('result').classList.contains('show')"),false,'Format changes invalidate stale output.');await convert();
 const gifBytes=Uint8Array.from(await evaluate("(async()=>[...new Uint8Array(await(await fetch(document.getElementById('download').href)).arrayBuffer())])()")),gif=gifInfo(gifBytes);assert.equal(gif.width,512);assert(gif.frames>=2);assert(gif.durationMs>=1000);assert.equal(await evaluate("document.getElementById('download').download"),'loopsticker.gif');
 await convert();assert((await evaluate("document.getElementById('status').textContent")).includes('anında'));
 const gifColors=await animatedColors();assert(gifColors[0][0]>150&&gifColors[1][2]>150,'GIF frames retain the source colors and movement.');
 assert((await evaluate("document.getElementById('handoff-steps').textContent")).includes('Kopyala'));await evaluate("document.getElementById('share-output').click()");assert.equal(await evaluate('window.testSharedFile.type'),'image/gif');
 await setFormat('webp');await convert();const webpBytes=Uint8Array.from(await evaluate("(async()=>[...new Uint8Array(await(await fetch(document.getElementById('download').href)).arrayBuffer())])()")),webp=webpInfo(webpBytes);assert.equal(webp.width,512);assert(webp.frames>=2);assert(webpBytes.length<=500*1024);
 const webpColors=await animatedColors();assert(webpColors[0][0]>150&&webpColors[1][2]>150,'WebP frames retain the source colors and movement.');
 await evaluate("document.querySelector('[data-platform=desktop]').click()");assert((await evaluate("document.getElementById('handoff-note').textContent")).includes('paketi kurulduğu anlamına gelmez'));
 await upload(staticFile);await evaluate("document.getElementById('convert').click()");await wait("document.getElementById('status').classList.contains('error')");assert((await evaluate("document.getElementById('status').textContent")).includes('tek kare'));assert.equal(await evaluate("document.getElementById('result').classList.contains('show')"),false);
 await upload(sourceFile);await setFormat('mp4');await convert();await evaluate("document.querySelector('[data-platform=desktop]').click()");assert((await evaluate("document.getElementById('handoff-steps').textContent")).includes('telefonuna aktar'));
 if(process.env.LOOP_SCREENSHOT){const capture=await rpc('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});fs.writeFileSync(process.env.LOOP_SCREENSHOT,Buffer.from(capture.data,'base64'));}
 await rpc('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});assert(await evaluate('document.documentElement.scrollWidth<=window.innerWidth'));
 if(process.env.LOOP_MOBILE_SCREENSHOT){const capture=await rpc('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});fs.writeFileSync(process.env.LOOP_MOBILE_SCREENSHOT,Buffer.from(capture.data,'base64'));}
 // A fresh page must use a ready MP4 without loading the converter, even with the CDN blocked.
 await rpc('Network.setBlockedURLs',{urls:['*cdn.jsdelivr.net*']});await rpc('Page.reload',{ignoreCache:true});
 await wait("document.getElementById('route-explainer')?.textContent.includes('WhatsApp')");
 const requestStart=requests.length;await upload(mp4File);await wait("!document.getElementById('quick-video').hidden");assert(await evaluate('document.documentElement.scrollWidth<=window.innerWidth'));
 const fastStarted=performance.now();await convert();const fastMs=Math.round(performance.now()-fastStarted);
 assert((await evaluate("document.getElementById('status').textContent")).includes('dönüştürülmeden'));
 const directBytes=Uint8Array.from(await evaluate("(async()=>[...new Uint8Array(await(await fetch(document.getElementById('download').href)).arrayBuffer())])()"));assert.deepEqual(directBytes,mp4Bytes);
 const wrongCodec=Buffer.from(mp4Bytes);wrongCodec.write('hvc1',wrongCodec.lastIndexOf('avc1'));assert.equal(await readMp4Info(new Blob([wrongCodec])),null);
 assert.equal(await readMp4Info(new Blob([mp4Bytes.subarray(0,20)])),null);
 assert(!requests.slice(requestStart).some(url=>url.includes('ffmpeg')||url.includes('cdn.jsdelivr.net')),'The original MP4 path must not fetch/initialize FFmpeg.');
 // Explicit fast mode uses the full source, with the same bytes, independently of trim fields.
 await evaluate("document.getElementById('start-time').value='0.2';document.getElementById('use-original').click()");
 await wait("!document.getElementById('use-original').disabled");assert((await evaluate("document.getElementById('status').textContent")).includes('Tam kaynak'));
 // Trimming still encodes, but a reload must reuse the persistent core cache with the CDN unavailable.
 const cachedStarted=performance.now();await convert();const cachedMs=Math.round(performance.now()-cachedStarted);
 assert((await evaluate("document.getElementById('status').textContent")).includes('Hareketli çıktı hazır'));
 assert(!requests.slice(requestStart).some(url=>url.includes('cdn.jsdelivr.net')),'A warm engine must work without another CDN request.');
 console.log(`PERFORMANCE: Original MP4 ${fastMs} ms without FFmpeg; trimmed MP4 after reload ${cachedMs} ms with CDN blocked and cached core.`);
 if(process.env.LOOP_BENCH)console.log('WEBP_BENCH',await evaluate(`(async()=>{const {getEngine}=await import('./engine.js'),{conversionArgs,webpInfo}=await import('./media.js');const f=await getEngine(()=>{},()=>{});let code=await f.exec(['-y','-f','lavfi','-i','testsrc2=size=512x512:rate=12:duration=5','-an','-c:v','libx264','-preset','ultrafast','-threads','1','bench.mp4']);if(code)throw Error('testsrc2 failed');const result=[];for(const level of [6,3,1]){const args=conversionArgs('webp','bench.mp4',0,5,62);args[args.indexOf('-compression_level')+1]=String(level);const start=performance.now();code=await f.exec(args);if(code)throw Error('encode failed');const bytes=await f.readFile('output.webp');result.push({level,ms:Math.round(performance.now()-start),bytes:bytes.length,frames:webpInfo(bytes).frames});await f.deleteFile('output.webp');}await f.deleteFile('bench.mp4');return result})()`));

 assert.deepEqual(errors,[]);console.log(`PASS: Real animated GIF → H.264 MP4 with changing decoded frames, GIF (${gif.frames} frames), WebP (${webp.frames} frames); correct share MIME, device guides, stale-output resets, static-source rejection, mobile layout, MP4 bypass, result reuse and persistent offline core cache.`);
}finally{if(socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify({id:999999,method:'Browser.close'}));socket?.close();browser.kill();server.closeAllConnections();server.close();}
