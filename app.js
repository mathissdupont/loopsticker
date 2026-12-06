import {FORMATS,clipOptions,conversionArgs,gifInfo,inspectAnimation} from './media.js';

const $=id=>document.getElementById(id);
const proxyEndpoint=window.LOOPSTICKER_PROXY_URL||'';
const maxUpload=100*1024*1024;
let ffmpeg=null,engineReady=false,selectedFile=null,sourceUrl=null,resultUrl=null,resultBlob=null,resultFormat='mp4',busy=false,lastFfmpegLog='';
let platform=/iPad|iPhone|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1?'iphone':/Android/.test(navigator.userAgent)?'android':'desktop';
function status(message,kind=''){const e=$('status');e.textContent=message;e.className='status show '+kind;}
const errorMessage=error=>typeof error==='string'?error:error?.message||'Bilinmeyen hata';
function currentFormat(){return $('output-format').value;}
function setBusy(value){busy=value;for(const id of ['convert','load-url','file-input','start-time','clip-length','output-format'])$(id).disabled=value;}
function clearResult(){
  $('result-video').pause();$('result-video').removeAttribute('src');$('result-video').load();$('result-image').removeAttribute('src');
  if(resultUrl)URL.revokeObjectURL(resultUrl);resultUrl=null;resultBlob=null;$('download').removeAttribute('href');$('open-output').removeAttribute('href');$('result').classList.remove('show');$('handoff').hidden=true;
}
function preview(url,format){
  $('preview').querySelectorAll('img,video').forEach(e=>{if(e.tagName==='VIDEO')e.pause();e.remove();});
  const item=document.createElement(format==='mp4'?'video':'img');item.src=url;
  if(item.tagName==='VIDEO'){item.muted=true;item.loop=true;item.autoplay=true;item.playsInline=true;item.controls=true;}
  else item.alt='Hareketli çıktı önizlemesi';
  $('preview').append(item);$('preview-empty').hidden=true;
}
function setFile(file){
  if(!file||busy)return;
  if(file.size>maxUpload){status('Dosya 100 MB sınırını aşıyor. Daha küçük bir dosya seç.','error');return;}
  if(!file.type.startsWith('video/')&&file.type!=='image/gif'&&!/\.(mp4|mov|webm|gif|m4v)$/i.test(file.name)){status('GIF veya video dosyası seç.','error');return;}
  clearResult();if(sourceUrl)URL.revokeObjectURL(sourceUrl);selectedFile=file;sourceUrl=URL.createObjectURL(file);
  $('media-fallback').hidden=true;$('file-name').textContent='Seçildi: '+file.name+' · '+(file.size/1048576).toFixed(1)+' MB';
  preview(sourceUrl,file.type==='image/gif'||/\.gif$/i.test(file.name)?'gif':'mp4');
}
function statusId(raw){
  let url;try{url=new URL(raw);}catch{throw Error('Geçerli bir bağlantı gir.');}
  if(url.protocol!=='https:'||!['x.com','www.x.com','twitter.com','www.twitter.com','mobile.twitter.com'].includes(url.hostname.toLowerCase()))throw Error('HTTPS X veya Twitter gönderi bağlantısı olmalı.');
  const id=url.pathname.match(/\/status\/(\d+)/)?.[1];if(!id)throw Error('Gönderi bağlantısında /status/… numarası bulunamadı.');return id;
}
async function loadPost(raw){
  if(busy)return;$('media-fallback').hidden=true;
  try{
    const id=statusId(raw);$('post-url').value=raw;setBusy(true);$('load-url').textContent='Alınıyor…';status('X gönderisindeki hareketli medya alınıyor…');
    if(!proxyEndpoint)throw Error('Aktarım servisi henüz bağlanmadı. GIF/video dosyası seçerek devam edebilirsin.');
    let response;try{response=await fetch(proxyEndpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url:raw})});}catch{throw Error('Aktarım servisine ulaşılamadı. Biraz sonra tekrar dene.');}
    if(!response.ok){let message='X medyası alınamadı. Gönderi herkese açık mı?';const text=await response.text();try{message=JSON.parse(text).error||message;}catch{}
      if(response.status===429||response.status===1027||/1027|daily request limit|quota exceeded/i.test(text))message='Bugünkü ücretsiz kullanım sınırına ulaşıldı. Yarın tekrar deneyebilirsin.';throw Error(message);}
    const blob=await response.blob();if(!blob.size)throw Error('X boş medya döndürdü.');if(blob.size>maxUpload)throw Error('Video 100 MB sınırını aşıyor.');
    const gif=blob.type==='image/gif';setBusy(false);setFile(new File([blob],'x-media-'+id+(gif?'.gif':'.mp4'),{type:blob.type||(gif?'image/gif':'video/mp4')}));
    status('Hareketli medya hazır. Bölümü ve aktarım yöntemini seç.','success');
  }catch(error){status(errorMessage(error),'error');}finally{setBusy(false);$('load-url').textContent='Bağlantıyı al ↗';}
}
async function fetchCdnBlobURL(url,mime,label){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),150000);
  try{
    const response=await fetch(url,{signal:controller.signal,cache:'force-cache'});if(!response.ok)throw Error(label+' indirilemedi (HTTP '+response.status+').');
    if(!response.body?.getReader)return URL.createObjectURL(new Blob([await response.arrayBuffer()],{type:mime}));
    const reader=response.body.getReader(),chunks=[];let loaded=0;
    while(true){const part=await reader.read();if(part.done)break;chunks.push(part.value);loaded+=part.value.byteLength;status('Dönüştürücü indiriliyor: '+label+' · '+(loaded/1048576).toFixed(1)+' MB');}
    return URL.createObjectURL(new Blob(chunks,{type:mime}));
  }catch(error){if(error.name==='AbortError')throw Error(label+' zamanında yüklenemedi. Bağlantını kontrol edip tekrar dene.');throw error;}finally{clearTimeout(timer);}
}
async function loadEngine(){
  if(engineReady)return;const urls=[];let timer;
  try{
    status('Dönüştürücü hazırlanıyor…');const {FFmpeg}=await import('https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.10/dist/esm/index.js');
    ffmpeg=new FFmpeg();ffmpeg.on('log',event=>{lastFfmpegLog=event.message||'';});ffmpeg.on('progress',event=>{if(Number.isFinite(event.progress))status('Hareketli çıktı hazırlanıyor… '+Math.max(0,Math.min(100,Math.round(event.progress*100)))+'%');});
    const base='https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm';
    const coreURL=await fetchCdnBlobURL(base+'/ffmpeg-core.js','text/javascript','JavaScript');urls.push(coreURL);
    const wasmURL=await fetchCdnBlobURL(base+'/ffmpeg-core.wasm','application/wasm','WASM');urls.push(wasmURL);
    const classWorkerURL=URL.createObjectURL(new Blob(["import 'https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.10/dist/esm/worker.js';"],{type:'text/javascript'}));urls.push(classWorkerURL);
    status('Dönüştürücü başlatılıyor…');await Promise.race([ffmpeg.load({classWorkerURL,coreURL,wasmURL}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Dönüştürücü başlatılamadı. Sayfayı yenileyip tekrar dene.')),90000);})]);engineReady=true;
  }catch(error){try{ffmpeg?.terminate();}catch{}ffmpeg=null;engineReady=false;throw error;}finally{clearTimeout(timer);urls.forEach(url=>URL.revokeObjectURL(url));}
}
async function mp4Info(blob){
  const url=URL.createObjectURL(blob),video=document.createElement('video');video.muted=true;video.preload='metadata';
  try{return await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{video.removeAttribute('src');video.load();reject(Error('Video önizlemesi zamanında açılamadı.'));},15000);video.onloadedmetadata=()=>{clearTimeout(timer);if(video.videoWidth!==512||video.videoHeight!==512||!Number.isFinite(video.duration)||video.duration<.08||video.duration>5.1)reject(Error('Çıktının video boyutu veya süresi geçersiz.'));else resolve({width:video.videoWidth,height:video.videoHeight,durationMs:video.duration*1000});};video.onerror=()=>{clearTimeout(timer);reject(Error('Tarayıcı MP4 çıktısını açamadı. GIF yöntemini deneyebilirsin.'));};video.src=url;});}
  finally{video.onloadedmetadata=null;video.onerror=null;video.removeAttribute('src');video.load();URL.revokeObjectURL(url);}
}
function updateFormat(){
  const format=currentFormat(),option=FORMATS[format];clearResult();$('clip-length').max=String(option.maxDuration);if(Number($('clip-length').value)>option.maxDuration)$('clip-length').value=String(option.maxDuration);
  $('duration-label').textContent='Bölüm süresi (en fazla '+option.maxDuration+' sn)';$('convert').textContent=option.action;
  $('route-explainer').textContent=format==='mp4'?'Videoyu kaydet; WhatsApp’ın Çıkartmalar → Oluştur bölümünde seç. Ek bir sticker uygulaması gerektirmez.':format==='gif'?'Hareketli GIF üretir. iPhone’da WhatsApp içindeki kopyala/yapıştır yöntemi denenebilir; her cihazda aynı sonucu garanti etmez.':'Paket içe aktarma uygulamaları için animasyonlu WebP üretir. Dosyayı paylaşmak tek başına WhatsApp’a sticker paketi kurmaz.';
  $('spec-size').textContent=format==='webp'?'≤500 KB':format==='gif'?'GIF':'MP4';$('spec-size-label').textContent=format==='webp'?'dosya boyutu':'hareketli çıktı';$('spec-duration').textContent='≤'+option.maxDuration+' sn';
  if(sourceUrl)preview(sourceUrl,selectedFile.type==='image/gif'||/\.gif$/i.test(selectedFile.name)?'gif':'mp4');
}
function renderGuide(){
  $('use-video').hidden=resultFormat==='mp4';
  document.querySelectorAll('[data-platform]').forEach(button=>{const active=button.dataset.platform===platform;button.setAttribute('aria-pressed',String(active));button.classList.toggle('active',active);});
  let steps,note='';
  if(resultFormat==='mp4'){
    $('handoff-title').textContent='Son adım WhatsApp’ın içinde';
    if(platform==='android')steps=['Videoyu indir ve telefonunun Galeri/Fotoğraflar bölümünde göründüğünü kontrol et.','WhatsApp’ta bir sohbet aç → Çıkartmalar → Oluştur.','Hazırladığın videoyu seç, önizlemede hareket ettiğini kontrol et ve gönder.'];
    else if(platform==='iphone')steps=['Videoyu indir veya Dosyayı paylaş → Videoyu Kaydet ile Fotoğraflar’a al.','WhatsApp’ta bir sohbet aç → Çıkartmalar → Oluştur.','Hazırladığın videoyu seç; hareketli önizlemeyi kontrol edip gönder. Video seçeneği görünmüyorsa GIF yöntemini dene.'];
    else steps=['Videoyu bilgisayarına indir.','Videoyu telefonuna aktar ve Galeri/Fotoğraflar’a kaydet.','Telefonda WhatsApp → Çıkartmalar → Oluştur bölümünden videoyu seç. WhatsApp Web’e dosya eklemek animasyonlu sticker aktarımıyla aynı işlem değildir.'];
    note='WhatsApp’ın video seçeneği sürüme ve cihaza göre değişebilir. Bu sayfa sticker paketini otomatik kurmaz; videoyu WhatsApp’ın kendi oluşturucusunda kullanırsın.';
  }else if(resultFormat==='gif'){
    $('handoff-title').textContent='GIF’i hareketini koruyarak kullan';
    if(platform==='iphone'){steps=['GIF’i indir veya Dosyayı paylaş ile WhatsApp’ta kendine GIF olarak gönder.','WhatsApp’ta gönderdiğin GIF’e basılı tut → Kopyala.','Mesaj alanına yapıştır ve gönder. Sticker olarak geldiyse favorilerine ekle.'];note='Bu yöntem bir iPhone testinde çalıştı; her WhatsApp sürümünde doğrulanmış değildir. GIF olarak kalırsa MP4 yöntemiyle devam et.';}
    else{steps=['GIF’i indir; animasyonun hareket ettiğini önizlemede kontrol et.','WhatsApp’a GIF göndermek tek başına onu sticker yapmaz.','Hareketli sticker oluşturmak için yukarıdaki “WhatsApp’ta oluştur (video)” yöntemine geç.'];note='Görseli PNG olarak panoya kopyalamak animasyonu tek kareye düşürür. Bu nedenle sabit kare kopyalayan bir düğme sunmuyoruz.';}
  }else{
    $('handoff-title').textContent='Animasyonlu WebP dosyası';steps=['WebP’yi indir.','Paket kurmak istiyorsan animasyonlu WebP kabul eden bir sticker içe aktarma uygulamasında aç.','Ek uygulama kullanmadan ilerlemek için MP4 yöntemini seç ve WhatsApp’ın kendi oluşturucusunu kullan.'];note='Tarayıcının Dosyayı paylaş menüsü, sticker paketi kurulduğu anlamına gelmez.';
  }
  $('handoff-steps').replaceChildren();for(const text of steps){const li=document.createElement('li');li.textContent=text;$('handoff-steps').append(li);}$('handoff-note').textContent=note;
  $('method-source').href=resultFormat==='gif'?'https://www.techbook-magazine.com/mobile-lifestyle/whatsapp-trick-turns-gifs-into-animated-stickers-heres-how-it-works':resultFormat==='webp'?'https://github.com/WhatsApp/stickers/blob/main/Android/README.md':'https://blog.whatsapp.com/new-feature-roundup-updates-to-stickers-calls-channels-status-and-more';
  $('method-source').textContent=resultFormat==='gif'?'iPhone yönteminin bağımsız testi ↗':resultFormat==='webp'?'WhatsApp’ın paket gereksinimleri ↗':'WhatsApp’ın video sticker duyurusu ↗';
}
function showResult(blob,format,info){
  resultBlob=blob;resultFormat=format;resultUrl=URL.createObjectURL(blob);const option=FORMATS[format];
  $('result-video').hidden=format!=='mp4';$('result-image').hidden=format==='mp4';if(format==='mp4'){$('result-video').src=resultUrl;}else $('result-image').src=resultUrl;
  $('result-title').textContent=format==='mp4'?'WhatsApp için videon hazır':format==='gif'?'Hareketli GIF’in hazır':'Animasyonlu WebP hazır';
  $('result-meta').textContent='512 × 512 · '+(blob.size/1024).toFixed(0)+' KB · '+(info.durationMs/1000).toFixed(2)+' sn'+(info.frames?' · '+info.frames+' kare':'')+' · '+format.toUpperCase();
  $('download').href=resultUrl;$('download').download='loopsticker.'+option.extension;$('download').textContent=option.download;$('open-output').href=resultUrl;
  const file=new File([blob],'loopsticker.'+option.extension,{type:option.mime});$('share-output').hidden=!navigator.canShare?.({files:[file]});
  $('result').classList.add('show');$('handoff').hidden=false;preview(resultUrl,format);renderGuide();status('Hareketli çıktı hazır. Aşağıdaki cihaz adımlarını izleyerek WhatsApp’ta devam et.','success');
}
async function convert(){
  if(busy)return;if(!selectedFile){status('Önce X bağlantısı ekle veya GIF/video dosyası seç.','error');return;}
  const format=currentFormat();let options;try{options=clipOptions(format,$('start-time').value,$('clip-length').value);}catch(error){status(error.message,'error');return;}
  const file=selectedFile,input='input-'+Date.now()+(/\.gif$/i.test(file.name)||file.type==='image/gif'?'.gif':'.mp4'),name='output.'+FORMATS[format].extension;
  clearResult();setBusy(true);status('Seçilen bölüm hazırlanıyor…');
  try{
    const source=new Uint8Array(await file.arrayBuffer());if(file.type==='image/gif'||/\.gif$/i.test(file.name)){const info=gifInfo(source);if(info.frames<2)throw Error('Kaynak GIF tek kare içeriyor. Hareketli bir GIF seç.');if(info.durationMs&&options.start*1000>=info.durationMs)throw Error('Başlangıç zamanı GIF’in süresini aşıyor. Daha erken bir bölüm seç.');}
    await loadEngine();await ffmpeg.writeFile(input,source);let bytes;
    for(const [i,quality]of (format==='webp'?[62,52,42,32,22]:[62]).entries()){
      status(i?'Animasyon 500 KB sınırına sığdırılıyor…':'Hareket korunarak '+format.toUpperCase()+' hazırlanıyor…');
      const exitCode=await ffmpeg.exec(conversionArgs(format,input,options.start,options.duration,quality));if(exitCode!==0)throw Error(lastFfmpegLog||'Dönüştürücü çıktı oluşturamadı.');
      bytes=await ffmpeg.readFile(name);await ffmpeg.deleteFile(name);if(format!=='webp'||bytes.byteLength<=500*1024)break;
    }
    if(!bytes?.byteLength)throw Error('Seçilen bölümde kare bulunamadı. Başlangıç ve süreyi kontrol et.');
    const blob=new Blob([bytes],{type:FORMATS[format].mime}),info=format==='mp4'?await mp4Info(blob):inspectAnimation(format,bytes);showResult(blob,format,info);
  }catch(error){status('Dönüştürme hatası: '+errorMessage(error),'error');}
  finally{if(ffmpeg){try{await ffmpeg.deleteFile(input);}catch{}try{await ffmpeg.deleteFile(name);}catch{}}setBusy(false);}
}
$('file-input').addEventListener('change',event=>setFile(event.target.files[0]));
const dz=$('dropzone');for(const type of ['dragenter','dragover'])dz.addEventListener(type,event=>{event.preventDefault();dz.classList.add('drag');});for(const type of ['dragleave','drop'])dz.addEventListener(type,event=>{event.preventDefault();dz.classList.remove('drag');});dz.addEventListener('drop',event=>setFile(event.dataTransfer.files[0]));
$('url-form').addEventListener('submit',event=>{event.preventDefault();loadPost($('post-url').value.trim());});$('convert').addEventListener('click',convert);$('output-format').addEventListener('change',updateFormat);
$('share-output').addEventListener('click',async()=>{
  if(!resultBlob)return;const option=FORMATS[resultFormat],file=new File([resultBlob],'loopsticker.'+option.extension,{type:option.mime});
  if(!navigator.canShare?.({files:[file]})){status('Bu tarayıcı dosya paylaşamıyor. İndir düğmesini kullan.');return;}
  try{await navigator.share({files:[file],title:'LoopSticker hareketli çıktı'});}catch(error){if(error.name!=='AbortError')status('Paylaşım açılamadı. İndir düğmesini kullan.','error');}
});
document.querySelectorAll('[data-platform]').forEach(button=>button.addEventListener('click',()=>{platform=button.dataset.platform;renderGuide();}));
$('use-video').addEventListener('click',()=>{$('output-format').value='mp4';updateFormat();if(selectedFile)convert();});
updateFormat();
const params=new URLSearchParams(location.search),sharedText=params.get('url')||params.get('text')||'',match=sharedText.match(/https:\/\/(?:www\.)?(?:x|twitter)\.com\/[^\s]+/i);
if(match){const url=match[0].replace(/[),.!?]+$/,'');$('post-url').value=url;setTimeout(()=>loadPost(url),150);}
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
