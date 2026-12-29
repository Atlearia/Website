import {drawDiagram} from './engravings.mjs';
import {playLabel} from './reading-content.mjs';

const ink='#201811', secondary='#3c2e1d', green='#113d2c';
const W=768, margin=80, column=W-2*margin;
const plate={x:77,y:325,w:614,h:315};

function line(c,x,y,x2,y2,color='#86663688',width=1.6){
  c.strokeStyle=color;
  c.lineWidth=width;
  c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke();
}

// Balance short lines, keeping multi-word technology names together.
function typeset(c,words,size,width,maxRows,separator=' '){
  function wrap(limit){
    const rows=[];
    let row='';
    for(const word of words){
      const next=row?row+separator+word:word;
      if(row && c.measureText(next).width>limit){rows.push(row);row=word;}
      else row=next;
    }
    if(row)rows.push(row);
    return rows;
  }
  for(;;size--){
    c.font=size+'px Georgia, serif';
    const rows=wrap(width);
    if(size>28 && (rows.length>maxRows || rows.some(row=>c.measureText(row).width>width)))continue;
    let low=0,high=width;
    while(high-low>2){
      const mid=(low+high)/2;
      if(wrap(mid).length<=rows.length)high=mid;
      else low=mid;
    }
    return {rows:wrap(high),size};
  }
}
function print(c,block,x,center,width,color=ink,align='left',leading=1.28){
  c.font=block.size+'px Georgia, serif';
  c.textAlign=align;
  c.textBaseline='middle';
  c.fillStyle=color;
  block.rows.forEach((row,i)=>{
    const y=center+(i-(block.rows.length-1)/2)*block.size*leading;
    c.fillText(row,x,y,width);
    // Fine overprint keeps the thin serifs intact after texture minification.
    c.strokeStyle=color;c.lineWidth=.72;c.strokeText(row,x,y,width);
  });
}
function laurel(c,y){
  c.save();
  c.translate(W/2,y);
  for(const side of [-1,1]){
    c.save();c.scale(side,1);
    c.strokeStyle='#896027';c.lineWidth=2.5;
    c.beginPath();c.moveTo(12,21);c.quadraticCurveTo(95,21,139,-29);c.stroke();
    for(let i=0;i<8;i++){
      const t=i/8;
      c.save();c.translate(24+113*t,21-42*t*t);c.rotate(-.8*t);
      for(const s of [-1,1]){
        c.save();c.scale(1,s);c.rotate(.48);
        c.fillStyle=s===1?'#8a5c1f':'#a0732a';
        c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(10,-10,24,0);c.quadraticCurveTo(11,8,0,0);c.fill();
        c.restore();
      }
      c.restore();
    }
    c.restore();
  }
  c.restore();
}

// Print the preview on the same curved page as the lettering. The brass
// corners and the play target stay aligned through the opening animation.
export function paintDemoPlate(c,media,poster){
  const {x,y,w,h}=plate;
  c.save();
  if(poster){
    const scale=Math.max(w/poster.width,h/poster.height);
    c.drawImage(poster,(poster.width-w/scale)/2,(poster.height-h/scale)/2,w/scale,h/scale,x,y,w,h);
  }
  c.translate(x+w/2,y+h/2);
  c.beginPath();c.arc(0,0,57,0,Math.PI*2);
  c.shadowColor='#080c09a6';c.shadowBlur=15;
  c.fillStyle='#101912e8';c.fill();
  c.shadowBlur=0;c.lineWidth=3;c.strokeStyle='#f6d79e';c.stroke();
  c.fillStyle='#ffedc5';c.fill(new Path2D('M-13 -24L24 0L-13 24Z'));
  c.restore();
  if(media.seconds){
    const duration=media.seconds+'s';
    c.fillStyle='#101912eb';c.fillRect(x+w-103,y+h-72,78,50);
    print(c,{rows:[duration],size:32},x+w-64,y+h-46,68,'#fff4d8','center');
  }
  if(media.sample)print(c,{rows:['Sample film'],size:36},384,577,w,'#ffe8b6','center');
}

function illustration(c,project,media,actions){
  const {x,y,w,h}=plate;
  c.save();
  c.shadowColor='#39250d65';c.shadowBlur=12;c.shadowOffsetY=6;
  c.fillStyle='#775128';c.fillRect(x-4,y-4,w+8,h+8);
  c.restore();
  c.fillStyle=project.color||'#234334';c.fillRect(x,y,w,h);
  const shade=c.createLinearGradient(x,y,x+w,y+h);
  shade.addColorStop(0,'#0c180e66');shade.addColorStop(1,'#090d0adc');
  c.fillStyle=shade;c.fillRect(x,y,w,h);
  c.strokeStyle='#d3b075';c.lineWidth=2;c.strokeRect(x+10,y+10,w-20,h-20);
  if(media){
    paintDemoPlate(c,media);
    actions.push({...plate,kind:'video',media,label:playLabel(project,media)});
  }else if(!drawDiagram(c,project.diagram,y+h/2)){
    const initials=project.title.split(/\s+/).slice(0,2).map(s=>s[0]).join('');
    print(c,{rows:[initials],size:110},384,484,w,'#ffe8b6','center');
  }
}

function overview(c,project,leaf,actions){
  const centered=(text,y,size,rows=1)=>{
    if(text)print(c,typeset(c,text.split(' '),size,column,rows),384,y,column,ink,'center',1.12);
  };
  centered(project.title,200,70,2);
  illustration(c,project,leaf.media,actions);
  const occasion=[project.event,project.year].filter(Boolean).join(' · ');
  if(project.honor){
    centered(occasion,715,37,2);
    laurel(c,792);
    centered(project.honor.label,878,40,2);
  }else centered(occasion,790,42,2);
}

function details(c,project,leaf,actions){
  const links=leaf.links.slice(0,3);
  const summary=typeset(c,project.summary.split(/\s+/),52,column,5);
  const tools=typeset(c,leaf.stack,38,column,3,'  ·  ');
  const ruleY=links.length?523:579;
  print(c,summary,margin,ruleY-207,column);
  line(c,margin,ruleY,margin+105,ruleY,'#875d26',3);
  print(c,tools,margin,ruleY+125,column,secondary,'left',1.42);
  if(!links.length)return;
  line(c,margin,774,W-margin,774);
  const gap=24, w=(column-(links.length-1)*gap)/links.length;
  links.forEach(({source,label,href},i)=>{
    const x=margin+i*(w+gap);
    const name=['GitHub','Devpost'].includes(source)?source:label;
    const caption=links.length===1 && name===source?'View on '+source:name;
    const block=typeset(c,caption.split(' '),41,w-58,2);
    print(c,block,x,853,w-58,green);
    const dx=Math.min(w-31,Math.max(...block.rows.map(row=>c.measureText(row).width))+22);
    c.save();c.translate(x+dx,852);c.strokeStyle=green;c.lineWidth=3.5;
    c.stroke(new Path2D('M0 12L24 -12M3 -12H24V9'));c.restore();
    actions.push({kind:'link',label:source+': '+label,href,x,y:782,w,h:142});
  });
}

// GuardianAngel's layout is shared across the full catalogue.
export function paintProjectSummary(c,project,leaf){
  const actions=[];
  for(const y of [76,948])line(c,margin,y,W-margin,y,'#97744858');
  if(leaf.kind==='overview')overview(c,project,leaf,actions);
  else details(c,project,leaf,actions);
  return actions;
}
