import {paintReadingLeaf} from './library/reading-ink.js';
import {readingLeaves} from './library/reading-content.mjs';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { consolidate } from './project-geometry.js';
import {bookMedia} from './library/reading-content.mjs';
import { bookDimensions } from './project-catalogue.mjs';
import {createHandcraftedFolio,paperStock} from './library/handcrafted-folio.js';

const serif='Georgia, serif';
const goldDefault='#ddc38a';
function canvas(w=768,h=1024){const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d')];}
function texture(c){const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;}
function text(ctx,value,x,y,size=34,color=goldDefault){ctx.fillStyle=color;ctx.font=`${size}px ${serif}`;ctx.textAlign='center';ctx.fillText(value,x,y);}
function rule(ctx,y,width=390){ctx.beginPath();ctx.moveTo(384-width/2,y);ctx.lineTo(384+width/2,y);ctx.stroke();}
function wrap(ctx,value,x,y,maxWidth,lineHeight){let line='';for(const word of value.split(' ')){const next=line+word+' ';if(ctx.measureText(next).width>maxWidth&&line){ctx.fillText(line.trim(),x,y);y+=lineHeight;line=word+' ';}else line=next;}if(line){ctx.fillText(line.trim(),x,y);y+=lineHeight;}return y;}

export function drawLaurel(ctx,x,y,r,color=goldDefault){
  ctx.save();ctx.translate(x,y);ctx.scale(r/100,r/100);ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=2;
  for(const side of [-1,1]){
    ctx.beginPath();ctx.moveTo(0,72);ctx.bezierCurveTo(side*80,57,side*88,-30,side*39,-76);ctx.stroke();
    for(let i=0;i<7;i++){
      const a=.30+i*.30,px=side*Math.sin(a)*67,py=64-Math.cos(a)*0-i*21;
      ctx.save();ctx.translate(px,py);ctx.rotate(side*(-.7+i*.13));
      ctx.beginPath();ctx.moveTo(0,10);ctx.quadraticCurveTo(-13,-1,0,-20);ctx.quadraticCurveTo(12,-1,0,10);ctx.fill();ctx.restore();
    }
  }
  ctx.beginPath();ctx.moveTo(-17,81);ctx.lineTo(17,66);ctx.moveTo(17,81);ctx.lineTo(-17,66);ctx.stroke();ctx.restore();
}

export function makeVideoPoster(p){
  const [c,ctx]=canvas(1280,720);ctx.fillStyle=p.color;ctx.fillRect(0,0,1280,720);
  const g=ctx.createLinearGradient(0,0,1280,720);g.addColorStop(0,'#08151155');g.addColorStop(1,'#050c09dd');ctx.fillStyle=g;ctx.fillRect(0,0,1280,720);
  ctx.strokeStyle=p.gold;ctx.lineWidth=2;ctx.strokeRect(28,28,1224,664);ctx.globalAlpha=.35;ctx.strokeRect(39,39,1202,642);ctx.globalAlpha=1;
  text(ctx,'PROJECT FILM',640,125,23,p.gold);
  ctx.beginPath();ctx.arc(640,310,69,0,Math.PI*2);ctx.stroke();
  if(bookMedia(p)){ctx.beginPath();ctx.moveTo(623,278);ctx.lineTo(670,310);ctx.lineTo(623,342);ctx.closePath();ctx.fillStyle=p.gold;ctx.fill();}
  else{ctx.strokeRect(614,290,52,40);ctx.beginPath();ctx.moveTo(666,299);ctx.lineTo(684,288);ctx.lineTo(684,332);ctx.lineTo(666,321);ctx.stroke();}
  text(ctx,p.title,640,476,p.title.length>18?43:55,p.gold);
  text(ctx,bookMedia(p)?'WATCH THE WALKTHROUGH':'PROJECT OVERVIEW',640,556,23,p.gold);
  text(ctx,p.event,640,636,22,'#cbbb98');return c;
}

function spineTexture(p){
  const ink=p.quietBinding?'#f4e3ba':p.gold,trim=p.quietBinding?'#777363':p.gold;
  const [c,ctx]=canvas(256,1024);ctx.fillStyle=p.color;ctx.fillRect(0,0,256,1024);
  const g=ctx.createLinearGradient(0,0,256,0);g.addColorStop(0,'#0009');g.addColorStop(.3,'#fff1');g.addColorStop(.7,'#0000');g.addColorStop(1,'#0008');ctx.fillStyle=g;ctx.fillRect(0,0,256,1024);
  ctx.strokeStyle=trim;ctx.lineWidth=p.quietBinding?1.2:3;ctx.strokeRect(21,20,214,984);
  for(const y of [66,99,919,952]){ctx.beginPath();ctx.moveTo(22,y);ctx.lineTo(234,y);ctx.stroke();}
  if(p.honor){if(!p.bindingLaurel)drawLaurel(ctx,128,207,70,ink);}else drawEmblem(ctx,p.motif,128,205,57,p.quietBinding?'#8f8b7b':ink);
  ctx.save();ctx.translate(128,570);ctx.rotate(-Math.PI/2);
  let size=p.quietBinding?78:64;ctx.font=`${size}px ${serif}`;while(ctx.measureText(p.title).width>548&&size>28){size--;ctx.font=`${size}px ${serif}`;}
  ctx.fillStyle=ink;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(p.title,0,0);ctx.restore();
  text(ctx,p.year||'NY',128,886,30,ink);return texture(c);
}

// Engraved emblems share the cabinet's botanical / astronomical visual language.
export function drawEmblem(ctx,motif,x,y,r,color=goldDefault){
  ctx.save();ctx.translate(x,y);ctx.scale(r/100,r/100);ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=1.8;ctx.lineCap='round';ctx.lineJoin='round';
  const path=(points)=>{ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.stroke();};
  const circle=(x,y,r)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.stroke();};
  circle(0,0,96);circle(0,0,89);
  for(let i=0;i<16;i++){const a=i*Math.PI/8;path([[Math.cos(a)*99,Math.sin(a)*99],[Math.cos(a)*103,Math.sin(a)*103]]);}
  if(motif==='wings'){
    path([[-8,42],[0,-45],[8,42]]);circle(0,-55,7);
    for(const s of [-1,1]){ctx.beginPath();ctx.moveTo(0,-15);ctx.bezierCurveTo(s*28,-58,s*45,-20,s*72,-45);ctx.bezierCurveTo(s*58,25,s*22,41,0,20);ctx.stroke();for(let i=0;i<5;i++)path([[s*(10+i*9),-10-i*2],[s*(18+i*9),20-i*6]]);}
  }else if(motif==='crest'){
    path([[-50,-50],[50,-50],[43,20],[0,62],[-43,20],[-50,-50]]);
    for(let i=0;i<3;i++)ctx.strokeRect(-28+i*21,20-i*17,13,17+i*17);
    path([[-27,-24],[-4,-36],[22,-25]]);
  }else if(motif==='road'){
    path([[-56,-53],[56,-53],[48,23],[0,66],[-48,23],[-56,-53]]);
    for(const s of [-1,1]){ctx.beginPath();ctx.moveTo(s*24,42);ctx.bezierCurveTo(s*39,7,s*6,0,s*18,-36);ctx.stroke();}
    for(let i=0;i<6;i++)path([[Math.sin(i)*4,-30+i*12],[Math.sin(i)*4,-24+i*12]]);
  }else if(motif==='exchange'){
    ctx.beginPath();ctx.arc(0,0,46,.25,Math.PI+.15);ctx.stroke();ctx.beginPath();ctx.arc(0,0,46,Math.PI+.4,Math.PI*2);ctx.stroke();
    path([[-55,-16],[-45,-7],[-33,-18]]);path([[34,13],[46,2],[57,11]]);
    ctx.save();ctx.rotate(Math.PI/4);ctx.strokeRect(-16,-16,32,32);ctx.restore();
  }else if(motif==='music'){
    for(let i=0;i<5;i++)path([[-60,-24+i*13],[60,-24+i*13]]);
    path([[-17,27],[-17,-46],[35,-58],[35,14]]);
    ctx.beginPath();ctx.ellipse(-26,29,12,8,-.4,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.ellipse(26,16,12,8,-.4,0,Math.PI*2);ctx.fill();
    path([[-17,-35],[35,-47]]);
  }else if(motif==='compass'){
    path([[0,-67],[18,-18],[67,0],[18,18],[0,67],[-18,18],[-67,0],[-18,-18],[0,-67]]);
    path([[0,-45],[0,45],[-15,19],[0,45],[15,19]]);circle(0,0,7);
  }else if(motif==='eye'){
    ctx.beginPath();ctx.moveTo(-66,0);ctx.quadraticCurveTo(0,-72,66,0);ctx.quadraticCurveTo(0,72,-66,0);ctx.stroke();
    circle(0,0,25);circle(0,0,9);path([[0,-58],[0,-70],[-44,-43],[-52,-53],[44,-43],[52,-53]]);
  }else if(motif==='sword'){
    path([[0,-68],[-12,-42],[-9,25],[9,25],[12,-42],[0,-68],[0,25]]);
    path([[-32,23],[-25,31],[25,31],[32,23],[25,31]]);ctx.strokeRect(-6,32,12,25);circle(0,65,7);
    for(const side of [-1,1])path([[side*34,-24],[side*54,-6],[side*34,12]]);
  }else if(motif==='companion'){
    ctx.beginPath();ctx.moveTo(-48,38);ctx.bezierCurveTo(-65,-62,65,-62,48,38);ctx.quadraticCurveTo(26,18,19,44);ctx.quadraticCurveTo(0,25,-19,44);ctx.quadraticCurveTo(-27,18,-48,38);ctx.stroke();
    circle(-17,-3,5);circle(17,-3,5);ctx.beginPath();ctx.arc(0,4,16,.2,Math.PI-.2);ctx.stroke();circle(0,-64,5);
  }else if(motif==='lenses'){
    ctx.beginPath();ctx.ellipse(-34,0,26,33,-.2,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.ellipse(34,0,26,33,.2,0,Math.PI*2);ctx.stroke();
    ctx.beginPath();ctx.moveTo(-8,-5);ctx.quadraticCurveTo(0,-17,8,-5);ctx.stroke();path([[-61,-11],[-73,-23],[73,-23],[61,-11]]);
    path([[-56,53],[56,53]]);for(let i=-4;i<=4;i++)path([[i*12,53],[i*12,i%2?60:65]]);
  }else if(motif==='harvest'){
    path([[-57,-9],[-37,45],[37,45],[57,-9],[-57,-9]]);
    for(let i=-1;i<=1;i++)path([[i*26,3],[i*21,32]]);
    path([[0,-10],[0,-38]]);
    ctx.beginPath();ctx.moveTo(0,-29);ctx.quadraticCurveTo(-40,-20,-42,-58);ctx.quadraticCurveTo(-9,-60,0,-29);
    ctx.moveTo(0,-38);ctx.quadraticCurveTo(10,-71,45,-62);ctx.quadraticCurveTo(34,-27,0,-38);ctx.stroke();
  }else if(motif==='balance'){
    path([[0,-62],[0,58],[-29,58],[29,58]]);circle(0,-49,7);path([[-59,-30],[59,-30]]);
    for(const s of [-1,1]){path([[s*39,-30],[s*60,15],[s*18,15],[s*39,-30]]);ctx.beginPath();ctx.moveTo(s*60,15);ctx.quadraticCurveTo(s*39,47,s*18,15);ctx.stroke();}
  }else if(motif==='cat'){
    path([[-46,26],[-50,-50],[-23,-26],[23,-26],[50,-50],[46,26]]);
    ctx.beginPath();ctx.moveTo(-46,26);ctx.quadraticCurveTo(0,69,46,26);ctx.stroke();
    path([[-28,-1],[-15,5],[15,5],[28,-1]]);path([[-6,18],[6,18],[0,25],[-6,18]]);
    for(const s of [-1,1]){path([[s*22,21],[s*66,13]]);path([[s*23,30],[s*65,36]]);}
  }else if(motif==='bow'){
    ctx.beginPath();ctx.moveTo(-29,-65);ctx.bezierCurveTo(64,-45,64,45,-29,65);ctx.stroke();
    path([[-29,-65],[-50,0],[-29,65]]);path([[-65,0],[68,0],[50,-13],[68,0],[50,13]]);
    path([[-61,-9],[-50,0],[-61,9]]);
  }else if(motif==='numbers'){
    path([[-57,-28],[-15,-28],[-36,-49],[-36,-7]]);path([[17,-43],[49,-11],[17,-11],[49,-43]]);
    path([[-56,24],[-16,24],[-56,39],[-16,39],[16,30],[56,30]]);circle(36,12,3);circle(36,48,3);
  }else if(motif==='gears'){
    for(let i=0;i<12;i++){const a=i*Math.PI/6;path([[Math.cos(a)*45,Math.sin(a)*45],[Math.cos(a)*61,Math.sin(a)*61]]);}
    circle(0,0,45);circle(0,0,34);path([[-13,-16],[-27,0],[-13,16],[13,-16],[27,0],[13,16]]);path([[6,-21],[-6,21]]);
  }else{
    ctx.beginPath();ctx.moveTo(-37,55);ctx.quadraticCurveTo(-23,-55,44,-64);ctx.quadraticCurveTo(55,4,-37,55);ctx.stroke();path([[-43,64],[35,-48]]);
    for(let i=0;i<5;i++)path([[-25+i*12,40-i*16],[-24+i*14,10-i*12]]);path([[-60,65],[42,65]]);
  }
  ctx.restore();
}

function bindingTexture(p){
  const ink=p.quietBinding?'#f4e3ba':p.gold,trim=p.quietBinding?'#777363':p.gold;
  const [c,ctx]=canvas();ctx.fillStyle=p.color;ctx.fillRect(0,0,768,1024);
  // Deterministic fine leather grain, repeated only at texture creation.
  let seed=23;const rand=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
  for(let i=0;i<24000;i++){ctx.fillStyle=rand()>.5?'#ffffff09':'#00000013';ctx.fillRect(rand()*768,rand()*1024,1+rand()*2,1+rand()*3);}
  const shade=ctx.createLinearGradient(0,0,768,0);shade.addColorStop(0,'#0007');shade.addColorStop(.08,'#0000');shade.addColorStop(.88,'#fff0');shade.addColorStop(1,'#0003');ctx.fillStyle=shade;ctx.fillRect(0,0,768,1024);
  ctx.strokeStyle=trim;ctx.lineWidth=p.quietBinding?1:2;ctx.strokeRect(39,37,690,950);ctx.lineWidth=1;ctx.strokeRect(50,48,668,928);
  for(const [x,y,sx,sy] of [[63,62,1,1],[705,62,-1,1],[63,962,1,-1],[705,962,-1,-1]]){
    ctx.beginPath();ctx.moveTo(x,y+sy*58);ctx.quadraticCurveTo(x+sx*12,y+sy*12,x+sx*58,y);ctx.stroke();
  }
  text(ctx,p.event.toUpperCase(),384,128,22,ink);
  drawEmblem(ctx,p.motif,384,p.bindingLaurel&&p.honor?410:370,148,p.quietBinding?'#98917c':ink);
  if(p.honor&&!p.bindingLaurel)drawLaurel(ctx,384,370,205,ink);
  p.coverTitle.forEach((line,i)=>text(ctx,line,384,640+i*71,p.coverTitle.length>1?60:76,ink));
  if(!p.crownEdition){
    ctx.strokeStyle=trim;rule(ctx,817,280);
    text(ctx,p.categories.includes('ml')?'MACHINE LEARNING':p.categories.includes('ai')?'APPLIED INTELLIGENCE':'DIGITAL EXPERIENCES',384,869,22,ink);
  }
  text(ctx,p.year||'SELECTED WORK',384,925,24,ink);
  return texture(c);
}

function folioTexture(p,left,w,h){
  if(p.handcrafted){const leaves=readingLeaves(p);return paintReadingLeaf(p,leaves[left?0:1],left?0:1).map;}
  const [c,ctx]=canvas();ctx.fillStyle='#eee2c5';ctx.fillRect(0,0,768,1024);
  const g=ctx.createLinearGradient(0,0,768,0);g.addColorStop(0,left?'#9171420a':'#80603835');g.addColorStop(.13,'#fff0');g.addColorStop(.85,'#fff0');g.addColorStop(1,left?'#80603835':'#9171420a');ctx.fillStyle=g;ctx.fillRect(0,0,768,1024);
  ctx.strokeStyle='#aa874f';ctx.lineWidth=1;ctx.strokeRect(38,36,692,952);
  text(ctx,left?'THE PROJECT':'IN THE MAKING',384,108,22,'#73634a');
  if(left){
    const posterHeight=628*9/16*((w-.018)/(h-.022))/(768/1024);
    ctx.drawImage(makeVideoPoster(p),70,245,628,posterHeight);
    text(ctx,'THE STORY, IN MOTION',384,190,23,'#6b5434');
    text(ctx,p.title,384,698,p.title.length>15?45:53,'#342e23');
    ctx.font=`italic 30px ${serif}`;ctx.fillStyle='#665239';wrap(ctx,p.subtitle,384,758,570,40);
    if(p.honor){if(!p.bindingLaurel)drawLaurel(ctx,384,879,47,'#8c6b34');text(ctx,p.honor.label,384,965,21,'#71532a');}
    else text(ctx,p.event,384,918,25,'#796346');
  }else{
    ctx.fillStyle='#392f24';ctx.font=`40px ${serif}`;ctx.textAlign='left';let y=wrap(ctx,p.title,82,204,600,48);
    ctx.strokeStyle='#aa874f';rule(ctx,y+22,600);ctx.font=`32px ${serif}`;ctx.fillStyle='#514433';ctx.textAlign='left';
    y=wrap(ctx,p.summary,82,y+92,596,47);
    ctx.font=`23px ${serif}`;ctx.fillStyle='#7b6139';wrap(ctx,p.award,82,Math.max(y+64,680),596,32);
    ctx.fillStyle=p.color;ctx.fillRect(82,827,604,68);text(ctx,'READ THE FULL STORY',384,872,24,'#f4e5c6');
    text(ctx,p.stack.slice(0,3).join('  ·  '),384,947,22,'#77664e');
  }
  return texture(c);
}

function craftedFolioTexture(p,left,w,h){
  const [c,ctx]=canvas(1536,2048);ctx.scale(2,2);
  const stock=paperStock();
  if(stock)ctx.drawImage(stock,0,0,768,1024);else{ctx.fillStyle='#d8c49d';ctx.fillRect(0,0,768,1024);}
  const shade=ctx.createLinearGradient(0,0,768,0);
  shade.addColorStop(0,left?'#59391d0a':'#422c1b55');shade.addColorStop(.12,'#fff2');shade.addColorStop(.78,'#fff0');shade.addColorStop(1,left?'#422c1b55':'#59391d12');ctx.fillStyle=shade;ctx.fillRect(0,0,768,1024);
  ctx.strokeStyle='#83684566';ctx.lineWidth=1;
  for(const y of [61,966]){ctx.beginPath();ctx.moveTo(72,y);ctx.lineTo(696,y);ctx.stroke();}
  for(const [xx,yy,sx,sy] of [[48,54,1,1],[720,970,-1,-1]]){
    ctx.save();ctx.translate(xx,yy);ctx.scale(sx,sy);ctx.strokeStyle='#80694799';ctx.fillStyle='#80694755';ctx.beginPath();ctx.moveTo(0,93);ctx.quadraticCurveTo(9,31,63,0);ctx.stroke();
    for(let i=0;i<5;i++){ctx.save();ctx.translate(i*i*2.1+3,79-i*16);ctx.rotate(.1+i*.12);ctx.beginPath();ctx.ellipse(i%2?10:-4,-4,4,12,i%2?.8:-.5,0,Math.PI*2);ctx.fill();ctx.restore();}ctx.restore();
  }
  text(ctx,left?'THE PROJECT ARCHIVE':'I.  THE IDEA & THE CRAFT',384,102,21,'#695434');
  if(left){
    text(ctx,p.title,384,184,p.title.length>22?38:p.title.length>14?45:58,'#30271c');
    ctx.font=`italic 28px ${serif}`;ctx.fillStyle='#5a4831';wrap(ctx,p.subtitle,384,234,590,37);
    const ph=614*9/16*((w-.021)/(h-.024))/(768/1024);
    ctx.save();ctx.shadowColor='#35241466';ctx.shadowBlur=12;ctx.shadowOffsetY=5;ctx.fillStyle='#4c3b27';ctx.fillRect(72,294,624,ph+12);ctx.restore();ctx.drawImage(makeVideoPoster(p),77,300,614,ph);
    text(ctx,bookMedia(p)?'PLAY THE PROJECT FILM':'PROJECT OVERVIEW',384,300+ph+47,20,'#685336');
    text(ctx,p.event,384,759,27,'#433420');text(ctx,p.year||'SELECTED WORK',384,799,21,'#705d3e');
    text(ctx,p.honor?p.honor.label:'A volume from the workshop',384,906,23,p.honor?'#765721':'#665239');
  }else{
    ctx.textAlign='left';ctx.fillStyle='#34291c';ctx.font=`43px ${serif}`;
    let y=wrap(ctx,p.subtitle,86,192,588,52);
    ctx.strokeStyle='#80644177';ctx.beginPath();ctx.moveTo(86,y+12);ctx.lineTo(205,y+12);ctx.stroke();ctx.font=`30px ${serif}`;ctx.fillStyle='#443622';
    y=wrap(ctx,p.summary,86,y+77,590,45);y=Math.max(y+30,580);
    ctx.font=`20px ${serif}`;ctx.fillStyle='#78613d';ctx.fillText('TOOLS OF THE CRAFT',86,y);ctx.font=`25px ${serif}`;ctx.fillStyle='#514029';wrap(ctx,p.stack.slice(0,5).join(' / '),86,y+44,590,35);
    ctx.strokeStyle='#7d654177';ctx.beginPath();ctx.moveTo(86,825);ctx.lineTo(682,825);ctx.stroke();text(ctx,'READ THE FULL STORY  →',384,880,26,'#33452d');text(ctx,'Notes, details & original sources',384,923,21,'#766043');
  }
  text(ctx,left?'01':'02',left?92:676,991,18,'#705b39');return texture(c);
}

function mesh(parent,geometry,material,pos){const o=new THREE.Mesh(geometry,material);o.position.set(...pos);o.layers.set(2);parent.add(o);return o;}
export function makeLabel(value,w,h,{color='#d9be81',background='#1b2116',font=38}={}){
  const [c,ctx]=canvas(1024,256);ctx.fillStyle=background;ctx.fillRect(0,0,1024,256);ctx.strokeStyle=color;ctx.lineWidth=2;ctx.strokeRect(12,12,1000,232);text(ctx,value,512,146,font,color);
  const m=new THREE.MeshBasicMaterial({map:texture(c),toneMapped:false});return new THREE.Mesh(new THREE.PlaneGeometry(w,h),m);
}

export function makeBook(project,awardTemplates,{dimensions,quietBinding=false,bindingLaurel=false,handcrafted=false,deferInk=false}={}){
  const group=new THREE.Group();group.name=`Project · ${project.title}`;group.userData.projectId=project.id;
  const hinge=new THREE.Group();hinge.name='FrontCoverHinge';group.add(hinge);
  const {width:w,height:h,thickness}=dimensions||bookDimensions(project);
  const leather=new THREE.MeshStandardMaterial({color:project.color,roughness:.83,metalness:0});
  const printed={...project,quietBinding,bindingLaurel,handcrafted};
  const gold=new THREE.MeshStandardMaterial({color:quietBinding?new THREE.Color(project.color).lerp(new THREE.Color('#847b67'),.32):project.gold,metalness:quietBinding?.08:.62,roughness:quietBinding?.88:.38,emissive:quietBinding?'#000000':project.gold,emissiveIntensity:quietBinding?0:.08});
  let folio;
  if(handcrafted){folio=createHandcraftedFolio({group,hinge,width:w,height:h,leather,leftMap:deferInk?undefined:folioTexture(printed,true,w,h),rightMap:deferInk?undefined:folioTexture(printed,false,w,h)});}
  else{
    const paper=new THREE.MeshStandardMaterial({color:'#ded1b1',roughness:.93});
    const coverGeom=new RoundedBoxGeometry(w,h,.018,2,.009);
    mesh(group,coverGeom,leather,[w/2,0,-.043]);mesh(hinge,coverGeom,leather,[w/2,0,.043]);
    mesh(group,new RoundedBoxGeometry(w-.018,h-.022,.043,2,.004),paper,[w/2,0,-.012]);
    mesh(hinge,new RoundedBoxGeometry(w-.018,h-.022,.025,2,.004),paper,[w/2,0,.021]);
  }
  const surface=(parent,map,z,back=false,readable=false)=>{const material=readable?new THREE.MeshBasicMaterial({map,toneMapped:false}):new THREE.MeshStandardMaterial({map,roughness:.92,metalness:0});const o=mesh(parent,new THREE.PlaneGeometry(w-.018,h-.022),material,[w/2,0,z]);if(back)o.rotation.y=Math.PI;return o;};
  surface(hinge,bindingTexture(printed),.0526);
  if(!handcrafted){surface(hinge,folioTexture(printed,true,w,h),.0075,true,true);surface(group,folioTexture(printed,false,w,h),.0105,false,true);}
  if(!handcrafted)mesh(group,new RoundedBoxGeometry(.022,h,.096,2,.01),leather,[.004,0,0]);
  for(const y of (handcrafted?[]:[-h*.43,-h*.36,h*.36,h*.43]))mesh(group,new RoundedBoxGeometry(.028,.007,.102,1,.003),gold,[.004,y,0]);
  const spine=mesh(group,new THREE.PlaneGeometry(.094,h-.014),new THREE.MeshStandardMaterial({map:spineTexture(printed),roughness:quietBinding?.94:.78}),[-.008,0,0]);spine.rotation.y=-Math.PI/2;
  // Raised leaf tooling catches the same warm light as the carved cabinet.
  if(project.honor&&!awardTemplates&&!bindingLaurel){
    for(const side of [-1,1])for(let i=0;i<7;i++){
      const a=.28+i*.31,leaf=mesh(group,new THREE.SphereGeometry(1,6,4),gold,[-.0105,h*.29+.025-i*.0085,side*Math.sin(a)*.027]);
      leaf.scale.set(.0015,.0058,.0027);leaf.rotation.x=side*(.55-i*.13);
    }
  }
  for(const z of [-.047,.047])mesh(group,new THREE.BoxGeometry(.002,h-.025,.0018),gold,[-.009,0,z]);
  // Tiny visible paper signatures give the closed object a real layered edge.
  const paperEdge=new THREE.MeshStandardMaterial({color:'#b4a47f',roughness:1});
  for(let i=0;i<7;i++)mesh(group,new THREE.BoxGeometry(.002,h-.035,.001),paperEdge,[w-.01,0,-.031+i*.006]);
  const trim=new THREE.Group();hinge.add(trim);
  for(const x of [.012,w-.012])mesh(trim,new RoundedBoxGeometry(.0023,h-.025,.002,1,.001),gold,[x,0,.054]);
  for(const y of [-h/2+.013,h/2-.013])mesh(trim,new RoundedBoxGeometry(w-.026,.0023,.002,1,.001),gold,[w/2,y,.054]);
  const ribbon=new THREE.MeshStandardMaterial({color:project.color,roughness:.8,side:THREE.DoubleSide});
  mesh(group,new THREE.BoxGeometry(.022,.067,.002),ribbon,[w*.76,-h/2-.021,-.013]);
  if(project.honor&&awardTemplates){
    for(const [name,parent,pos] of [['AwardSpine',group,[0,0,0]],['AwardCover',hinge,[w/2,.065,.055]]]){
      const fitting=awardTemplates.getObjectByName(name).clone(true);fitting.position.set(...pos);
      fitting.traverse(o=>{if(o.isMesh){o.geometry=o.geometry.clone();o.material=o.material.clone();o.material.side=THREE.DoubleSide;}});parent.add(fitting);
    }
  }
  // Merge static details separately on either side of the hinge. The moving
  // cover keeps its local pivot, while the books need far fewer draw calls.
  consolidate(group,[{tracks:[{name:'FrontCoverHinge.quaternion'}]}]);
  group.traverse(o=>{o.layers.set(2);if(o.isMesh){o.userData.projectId=project.id;o.castShadow=false;o.receiveShadow=false;}});
  return {group,hinge,gold,project,folio,width:w,height:h,thickness,hover:0,base:new THREE.Vector3(),shown:true};
}

export function disposeBook(book){
  book.laurel?.dispose();
  const geometries=new Set(),materials=new Set(),textures=new Set();
  book.group.traverse(o=>{if(!o.isMesh)return;geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){materials.add(m);for(const key of ['map','emissiveMap','bumpMap','roughnessMap'])if(m[key])textures.add(m[key]);}});
  book.folio?.release(geometries);
  geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());book.group.removeFromParent();
}
