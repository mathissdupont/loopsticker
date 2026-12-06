export const FORMATS={
  mp4:{extension:'mp4',mime:'video/mp4',maxDuration:5,label:'WhatsApp için video',action:'Videoyu hazırla →',download:'Videoyu indir'},
  gif:{extension:'gif',mime:'image/gif',maxDuration:5,label:'Hareketli GIF',action:'GIF’i hazırla →',download:'GIF’i indir'},
  webp:{extension:'webp',mime:'image/webp',maxDuration:10,label:'Animasyonlu WebP',action:'WebP’yi hazırla →',download:'WebP’yi indir'},
};
export function clipOptions(format,start,duration){
  if(!FORMATS[format])throw Error('Çıkış yöntemi geçersiz.');
  start=Number(start);duration=Number(duration);
  if(!Number.isFinite(start)||start<0||!Number.isFinite(duration)||duration<.5||duration>FORMATS[format].maxDuration)throw Error(`Başlangıç sıfır veya üstü; süre 0,5–${FORMATS[format].maxDuration} saniye olmalı.`);
  return {start,duration};
}
export function conversionArgs(format,input,start,duration,quality=62){
  ({start,duration}=clipOptions(format,start,duration));
  const common=['-y','-ss',String(start),'-t',String(duration),'-i',input,'-an','-sn','-dn'];
  const square='fps=12,scale=512:512:force_original_aspect_ratio=decrease:flags=lanczos,pad=512:512:(ow-iw)/2:(oh-ih)/2';
  if(format==='mp4')return [...common,'-vf',square+':color=black','-c:v','libx264','-preset','ultrafast','-crf','23','-pix_fmt','yuv420p','-profile:v','baseline','-movflags','+faststart','-threads','1','output.mp4'];
  if(format==='gif')return [...common,'-vf',square+':color=0x00000000,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3','-loop','0','-threads','1','output.gif'];
  return [...common,'-vf',square+':color=0x00000000','-loop','0','-c:v','libwebp_anim','-lossless','0','-compression_level','3','-q:v',String(quality),'-threads','1','output.webp'];
}
const ascii=(bytes,at,length)=>String.fromCharCode(...bytes.subarray(at,at+length));
const uint24=(bytes,at)=>bytes[at]+bytes[at+1]*256+bytes[at+2]*65536;
export function gifInfo(bytes){
  if(!(bytes instanceof Uint8Array)||bytes.length<14||!['GIF87a','GIF89a'].includes(ascii(bytes,0,6)))throw Error('GIF dosyası okunamadı.');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),width=view.getUint16(6,true),height=view.getUint16(8,true);
  let at=13+((bytes[10]&128)?3*2**((bytes[10]&7)+1):0),frames=0,durationMs=0,delay=0,ended=false;
  function subblocks(){while(at<bytes.length){const size=bytes[at++];if(!size)return;if(at+size>bytes.length)throw Error('GIF dosyası eksik.');at+=size}throw Error('GIF dosyası eksik.');}
  while(at<bytes.length){
    const tag=bytes[at++];
    if(tag===0x3b){ended=true;break;}
    if(tag===0x21){const label=bytes[at++];if(label===0xf9){if(at+6>bytes.length||bytes[at]!==4||bytes[at+5]!==0)throw Error('GIF kare bilgisi geçersiz.');delay=view.getUint16(at+2,true)*10;at+=6;}else subblocks();}
    else if(tag===0x2c){if(at+9>bytes.length)throw Error('GIF dosyası eksik.');const packed=bytes[at+8];at+=9+((packed&128)?3*2**((packed&7)+1):0);if(at>=bytes.length)throw Error('GIF dosyası eksik.');at++;subblocks();frames++;durationMs+=delay;delay=0;}
    else throw Error('GIF yapısı geçersiz.');
  }
  if(!ended||!frames)throw Error('GIF kareleri bulunamadı.');
  return {width,height,frames,durationMs};
}
export function webpInfo(bytes){
  if(!(bytes instanceof Uint8Array)||bytes.length<20||ascii(bytes,0,4)!=='RIFF'||ascii(bytes,8,4)!=='WEBP')throw Error('WebP dosyası okunamadı.');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);if(view.getUint32(4,true)+8!==bytes.length)throw Error('WebP dosyası eksik.');
  let at=12,width=0,height=0,frames=0,durationMs=0,animated=false,control=false;
  while(at+8<=bytes.length){const tag=ascii(bytes,at,4),size=view.getUint32(at+4,true),body=at+8,end=body+size;if(end>bytes.length)throw Error('WebP kare bilgisi eksik.');
    if(tag==='VP8X'&&size>=10){animated=!!(bytes[body]&2);width=uint24(bytes,body+4)+1;height=uint24(bytes,body+7)+1;}
    if(tag==='ANIM'&&size>=6)control=true;
    if(tag==='ANMF'){if(size<16)throw Error('WebP kare bilgisi geçersiz.');const delay=uint24(bytes,body+12);if(delay<8)throw Error('WebP kare süresi 8 ms altında.');frames++;durationMs+=delay;}
    at=end+(size&1);
  }
  if(!animated||!control||frames<2)throw Error('Çıktıda hareketli kareler bulunamadı. Daha uzun, hareketli bir bölüm seç.');
  return {width,height,frames,durationMs};
}
export function inspectAnimation(format,bytes){
  const info=format==='gif'?gifInfo(bytes):webpInfo(bytes);
  if(info.frames<2)throw Error('Çıktıda en az iki animasyon karesi gerekli.');
  if(info.width!==512||info.height!==512)throw Error('Çıktı 512×512 boyutunda değil.');
  if(info.durationMs<=0||info.durationMs>FORMATS[format].maxDuration*1000+(format==='webp'?0:100))throw Error('Çıktının animasyon süresi geçersiz.');
  if(format==='webp'&&bytes.byteLength>500*1024)throw Error('Animasyon 500 KB sınırına sığmadı. Süreyi kısaltıp tekrar dene.');
  return info;
}
