// Small original GIFs for decoding/animation tests; no third-party media assets.
export function animatedGif(frameCount=6){
  const ascii=text=>[...text].map(c=>c.charCodeAt(0)),bytes=[...ascii('GIF89a'),16,0,16,0,0xf1,0,0,0,0,0,255,0,0,0,0,255,255,255,255,
    0x21,0xff,11,...ascii('NETSCAPE2.0'),3,1,0,0,0];
  for(let frame=0;frame<frameCount;frame++){
    bytes.push(0x21,0xf9,4,0,20,0,0,0,0x2c,0,0,0,0,16,0,16,0,0,2);
    const codes=[];for(let pixel=0;pixel<256;pixel++)codes.push(4,frame%2?2:1);codes.push(5);
    const packed=[];let bits=0,count=0;for(const code of codes){bits|=code<<count;count+=3;while(count>=8){packed.push(bits&255);bits>>>=8;count-=8;}}if(count)packed.push(bits&255);
    for(let at=0;at<packed.length;at+=255){const chunk=packed.slice(at,at+255);bytes.push(chunk.length,...chunk);}bytes.push(0);
  }
  bytes.push(0x3b);return Uint8Array.from(bytes);
}
