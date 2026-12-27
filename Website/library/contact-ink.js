import * as T from 'three';
import {paperStock} from './handcrafted-folio.js';

// The artwork and the click areas share coordinates on the actual scroll.
export function letterpress(){
  const canvas=document.createElement('canvas');
  const w=canvas.width=1800,h=canvas.height=1200;
  const c=canvas.getContext('2d');
  const ink='#281a0f', green='#0c3025', umber='#8a5225';
  const hits=[];
  c.drawImage(paperStock(),0,0,w,h);
  c.fillStyle='#ffedbd35';
  c.fillRect(0,0,w,h);
  for(const [a,b] of [[w,0],[0,h]]){
    const edge=c.createLinearGradient(0,0,a,b);
    edge.addColorStop(0,'#52240985');
    edge.addColorStop(.12,'#66330b00');
    edge.addColorStop(.88,'#66330b00');
    edge.addColorStop(1,'#52240985');
    c.fillStyle=edge;c.fillRect(0,0,w,h);
  }
  c.lineCap=c.lineJoin='round';
  function stroke(path,color=umber,width=3){
    c.strokeStyle=color;c.lineWidth=width;c.stroke(new Path2D(path));
  }
  function text(label,x,y,size,color){
    c.fillStyle=color;
    c.font=size+'px Georgia, serif';
    c.textAlign='center';c.textBaseline='middle';
    c.fillText(label,x,y);
    return c.measureText(label).width;
  }
  const blank=canvas.cloneNode();
  blank.getContext('2d').drawImage(canvas,0,0);
  function sprig(){
    stroke('M0 0 Q103 -6 166 -94',umber,4);
    for(let i=0;i<5;i++){
      const t=i/5;
      c.save();c.translate(206*t-40*t*t,-12*t-82*t*t);c.rotate(-t*.91);
      for(const s of [-1,1]){
        c.save();c.scale(1,s);c.rotate(.52);
        c.fillStyle=umber;
        c.fill(new Path2D('M0 0 Q17 -17 47 0 Q23 14 0 0'));
        stroke('M0 0L37 0','#ffe3aaab',1.8);
        c.restore();
      }
      c.restore();
    }
  }
  // Narrow gilded rule, engraved corners and a small envelope cartouche.
  for(const s of [-1,1]){
    c.save();c.translate(s<0?w:0,0);c.scale(s,1);
    stroke('M62 0V1200M74 0V1200','#a77137a1',2);
    for(const j of [1,-1]){
      c.save();c.translate(88,j===1?116:h-116);c.scale(1,j);
      stroke('M0 98 Q8 2 126 0 M1 0Q43 1 43 40Q2 40 1 0 L58 55',umber,3);
      c.restore();
    }
    c.restore();
    c.save();c.translate(w/2+142*s,302);c.scale(s*.93,.93);sprig();c.restore();
  }
  c.save();c.translate(900,239);
  stroke('M-100 -61H100V61H-100ZM-99 -60L0 15L99 -60M-100 61L-30 -6M100 61L30 -6',green,7);
  c.restore();
  text('Contact',900,482,192,ink);
  stroke('M438 615H849M951 615H1362','#a9682d99',2.5);
  c.fillStyle=umber;c.fill(new Path2D('M900 586Q904 612 923 615Q903 619 900 644Q896 619 877 615Q897 611 900 586'));
  function action(label,x,y,size,url){
    const length=text(label,x-size*.56,y,size,green);
    c.save();c.translate(x+length/2+size*.1,y);c.scale(size/70,size/70);
    if(url)c.rotate(-Math.PI/4);
    stroke('M-28 0H25M6 -20L26 0L6 20',green,4);
    c.restore();
    hits.push({label,url,x:x/w,y:y/h,w:(length+size*2.35)/w,h:size*1.72/h});
  }
  action('Write to me',900,758,126);
  action('LinkedIn',559,983,101,'https://ca.linkedin.com/in/ningye7');
  action('GitHub',1233,983,101,'https://github.com/Atlearia');
  stroke('M900 944V1024','#975e31ac',3);
  function texture(source){
    const map=new T.CanvasTexture(source);
    map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    return map;
  }
  return {map:texture(canvas),blank:texture(blank),hits};
}
