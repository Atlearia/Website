import * as T from 'three';

// Artwork and hit regions share the same page coordinates, including when
// the desk is viewed on a narrow device. Only the ink turns with the paper.
export const pages=[
  {title:'Hello, I’m Ning Ye',left:'tree',right:'hello'},
  {title:'Contents',left:'compass',right:'contents'}
];
export const entries=[
  {id:'projects',name:'Projects',path:'M6 9H16V53H6ZM20 5H30V53H20ZM33 12L43 9L55 50L45 53ZM7 18H15M21 43H29'},
  {id:'contact',name:'Contact',path:'M4 13H56V49H4ZM4 13L30 34L56 13M4 49L22 28M56 49L38 28'},
  {id:'resume',name:'Résumé',href:'./Resume.pdf',path:'M13 4H36L48 16V56H13ZM36 4V17H48M22 26H39M22 35H39M22 44H32'},
  {id:'github',name:'GitHub',href:'https://github.com/Atlearia',path:'M19 14L3 30L19 46M41 14L57 30L41 46M35 6L25 54'}
].map((item,i)=>({...item,page:1,side:'right',x:84,y:228+185*i,w:640,h:185}));
export const actions=[
  {id:'next',name:'Next page',page:0,side:'right',x:130,y:841,w:542,h:160},
  ...entries,
  {id:'back',name:'Back',page:1,side:'left',x:146,y:841,w:477,h:160}
];
const ink='#281a0e',rust='#875328',green='#102f26';
const serif='Georgia, "Times New Roman", serif';
export function printDesk(maps,anisotropy){
  for(const name of pages.flatMap(p=>[p.left,p.right])){
    const canvas=document.createElement('canvas');
    canvas.width=1600;canvas.height=2400;
    const c=canvas.getContext('2d');c.scale(2,2);
    c.lineCap=c.lineJoin='round';
    function line(path,color=rust,w=2){
      c.strokeStyle=color;c.lineWidth=w;c.stroke(new Path2D(path));
    }
    function text(str,x,y,size,style='',color=ink,align='center'){
      c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';
      c.font=style+' '+size+'px '+serif;c.fillText(str,x,y);
    }
    function star(x,y,r){
      c.save();c.translate(x,y);c.scale(r/32,r/32);
      c.fillStyle=rust;c.fill(new Path2D('M0 -37Q2 -3 26 0Q2 3 0 37Q-2 3 -26 0Q-2 -3 0 -37'));
      c.restore();
    }
    function trim(y){
      line('M118 '+y+'h231m102 0h231','#865327b8',1.8);
      star(400,y,26);
    }
    trim(109);trim(1091);
    for(const sign of [-1,1]){
      c.save();c.translate(sign<0?735:65,54);c.scale(sign,1);
      line('M0 126Q0 0 106 0M0 0Q12 49 55 56Q49 12 0 0M0 0L55 56','#885222c0',2.5);
      c.restore();
    }
    if(name==='tree'){
      c.drawImage(maps.ash.image,87,208,665,709,42,207,716,791);

    }
    if(name==='hello'){
      c.save();c.translate(400,310);
      line('M-100 33Q-7 -10 100 33M0 9Q-53 -43 -83 -33Q-57 8 0 9M0 9Q53 -43 83 -33Q57 8 0 9M0 8Q-29 -29 0 -70Q29 -29 0 8',rust,4);
      c.restore();
      text('Hello, I’m',400,493,91,'italic');
      text('Ning Ye',400,644,143);
      line('M160 982H622M547 919H619M595 897L619 919L595 941',green,5);
      text('Next page',331,917,71,'',green);
    }
    if(name==='compass'){
      text('Contents',400,297,103,'italic');
      c.drawImage(maps.bearing.image,178,268,485,488,165,387,470,469);
      line('M196 919H271M218 897L196 919L218 941',green,5);
      text('Back',426,917,72,'',green);
    }
    if(name==='contents'){

      for(const entry of entries){
        const y=entry.y+entry.h/2;
        c.save();c.translate(104,y-34);c.scale(1.12,1.12);line(entry.path,rust,3.8);c.restore();
        text(entry.name,217,y,77,'',green,'left');
        c.save();c.translate(656,y);if(entry.href)c.rotate(-Math.PI/4);
        line('M-32 0H30M10 -20L30 0L10 20',green,4.7);c.restore();
        if(entry!==entries.at(-1))line('M106 '+(y+92)+'H693','#92603d88',2);
      }
    }

    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=anisotropy;
    maps[name]=map;
  }
}
