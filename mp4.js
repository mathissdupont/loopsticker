// Read MP4 metadata without reading/copying the video payload or loading FFmpeg.
const text=(bytes,at,length)=>String.fromCharCode(...bytes.subarray(at,at+length));
function boxes(bytes,start=0,end=bytes.length){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),items=[];
  for(let at=start;at<end;){
    if(at+8>end)throw Error('Truncated MP4 box');
    let size=view.getUint32(at),header=8;
    if(size===1){if(at+16>end)throw Error('Truncated MP4 box');size=Number(view.getBigUint64(at+8));header=16;}
    if(size===0)size=end-at;
    if(!Number.isSafeInteger(size)||size<header||at+size>end)throw Error('Invalid MP4 box');
    items.push({type:text(bytes,at+4,4),start:at+header,end:at+size});at+=size;
  }
  return items;
}
export async function readMp4Info(file){
  try{
    let moov,brand=false;
    for(let at=0,count=0;at+8<=file.size&&count++<1000;){
      const head=new Uint8Array(await file.slice(at,at+16).arrayBuffer()),view=new DataView(head.buffer);
      let size=view.getUint32(0),header=8;
      if(size===1){size=Number(view.getBigUint64(8));header=16;}
      if(size===0)size=file.size-at;
      if(!Number.isSafeInteger(size)||size<header||at+size>file.size)return null;
      const type=text(head,4,4);
      if(type==='ftyp')brand=true;
      if(type==='moov'){
        if(size>2*1024*1024)return null;
        moov=new Uint8Array(await file.slice(at+header,at+size).arrayBuffer());
      }
      at+=size;
    }
    if(!brand||!moov)return null;
    const children=boxes(moov),view=new DataView(moov.buffer),videos=[];let hasAudio=false;
    if(children.some(box=>box.type==='mvex'))return null; // Fragmented streams require the normal converter.
    const child=(parent,type)=>boxes(moov,parent.start,parent.end).find(box=>box.type===type);
    for(const track of children.filter(box=>box.type==='trak')){
      const mdia=child(track,'mdia'),tkhd=child(track,'tkhd');if(!mdia||!tkhd)return null;
      const hdlr=child(mdia,'hdlr'),mdhd=child(mdia,'mdhd');if(!hdlr||!mdhd)return null;
      const handler=text(moov,hdlr.start+8,4);
      if(handler==='soun')hasAudio=true;
      if(handler!=='vide')continue;
      const minf=child(mdia,'minf'),stbl=minf&&child(minf,'stbl'),stsd=stbl&&child(stbl,'stsd');if(!stsd)return null;
      const codec=text(moov,stsd.start+12,4),version=moov[mdhd.start];
      if(version!==0&&version!==1)return null;
      const timescale=view.getUint32(mdhd.start+(version?20:12));
      const ticks=version?Number(view.getBigUint64(mdhd.start+24)):view.getUint32(mdhd.start+16);
      const width=view.getUint32(tkhd.end-8)/65536,height=view.getUint32(tkhd.end-4)/65536;
      videos.push({width,height,durationMs:ticks/timescale*1000,codec});
    }
    if(videos.length!==1)return null;
    const info=videos[0];if(info.codec!=='avc1'||!Number.isFinite(info.durationMs)||info.durationMs<80||info.width<1||info.height<1)return null;
    return {...info,hasAudio};
  }catch{return null;} // Unrecognized media still goes through the normal converter.
}
