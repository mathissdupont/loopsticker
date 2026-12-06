const CACHE='loopsticker-engine-v1';
const BASE='https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm/';
let enginePromise;

async function coreBlob(name,mime,onStatus){
  const url=BASE+name,controller=new AbortController(),timer=setTimeout(()=>controller.abort(),150000);
  let cache;
  try{
    try{cache=await caches.open(CACHE);const stored=await cache.match(url);if(stored?.ok)return URL.createObjectURL(await stored.blob());}catch{cache=null;}
    const response=await fetch(url,{signal:controller.signal,cache:'force-cache'});
    if(!response.ok)throw Error('Dönüştürücü indirilemedi (HTTP '+response.status+').');
    let blob;
    if(!response.body?.getReader)blob=new Blob([await response.arrayBuffer()],{type:mime});
    else{
      const reader=response.body.getReader(),chunks=[];let loaded=0,lastUpdate=0;
      while(true){const part=await reader.read();if(part.done)break;chunks.push(part.value);loaded+=part.value.byteLength;
        if(name.endsWith('.wasm')&&performance.now()-lastUpdate>150){lastUpdate=performance.now();onStatus('İlk kullanım: dönüştürücü indiriliyor · '+(loaded/1048576).toFixed(1)+' / 30,7 MB');}
      }
      blob=new Blob(chunks,{type:mime});
    }
    // Cache only versioned engine files, never the user's media. Storage failure is nonfatal.
    if(cache)await cache.put(url,new Response(blob,{headers:{'content-type':mime}})).catch(()=>{});
    return URL.createObjectURL(blob);
  }catch(error){if(error.name==='AbortError')throw Error('Dönüştürücü zamanında yüklenemedi. Bağlantını kontrol edip tekrar dene.');throw error;}
  finally{clearTimeout(timer);}
}

export function getEngine(onStatus,onLog){
  if(enginePromise)return enginePromise;
  enginePromise=(async()=>{
    let ffmpeg,timer;const urls=[];
    try{
      onStatus('Dönüştürücü hazırlanıyor… İlk kullanım bağlantına göre sürebilir.');
      const {FFmpeg}=await import('./vendor/ffmpeg/index.js');
      const files=await Promise.allSettled([
        coreBlob('ffmpeg-core.js','text/javascript',onStatus),
        coreBlob('ffmpeg-core.wasm','application/wasm',onStatus),
      ]);
      for(const file of files)if(file.status==='fulfilled')urls.push(file.value);
      const failure=files.find(file=>file.status==='rejected');if(failure)throw failure.reason;
      ffmpeg=new FFmpeg();
      ffmpeg.on('log',event=>onLog(event.message||''));
      let lastProgress=0;
      ffmpeg.on('progress',event=>{if(Number.isFinite(event.progress)&&performance.now()-lastProgress>150){lastProgress=performance.now();onStatus('Hareketli çıktı hazırlanıyor… '+Math.max(0,Math.min(100,Math.round(event.progress*100)))+'%');}});
      onStatus('Dönüştürücü başlatılıyor…');
      await Promise.race([ffmpeg.load({classWorkerURL:new URL('./vendor/ffmpeg/worker.js',import.meta.url).href,coreURL:files[0].value,wasmURL:files[1].value}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Dönüştürücü başlatılamadı. Sayfayı yenileyip tekrar dene.')),90000);})]);
      return ffmpeg;
    }catch(error){try{ffmpeg?.terminate();}catch{}enginePromise=null;throw error;}
    finally{clearTimeout(timer);urls.forEach(url=>URL.revokeObjectURL(url));}
  })();
  return enginePromise;
}
