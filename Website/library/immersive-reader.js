import * as T from 'three';
import {readingLeaves} from './reading-content.mjs';
import {paintReadingLeaf} from './reading-ink.js';

// Transparent native links sit on the printed page, following its four corners.
function fitQuad(el,p,w,h){
 const [p0,p1,p2,p3]=p,dx1=p1.x-p2.x,dx2=p3.x-p2.x,dx3=p0.x-p1.x+p2.x-p3.x;
 const dy1=p1.y-p2.y,dy2=p3.y-p2.y,dy3=p0.y-p1.y+p2.y-p3.y,den=dx1*dy2-dx2*dy1;
 const g=(dx3*dy2-dx2*dy3)/den,k=(dx1*dy3-dx3*dy1)/den;
 const a=p1.x-p0.x+g*p1.x,b=p3.x-p0.x+k*p3.x,d=p1.y-p0.y+g*p1.y,e=p3.y-p0.y+k*p3.y;
 el.style.width=w+'px';el.style.height=h+'px';el.style.transform=`matrix3d(${a/w},${d/w},0,${g/w},${b/h},${e/h},0,${k/h},0,0,1,0,${p0.x},${p0.y},0,1)`;
}
export function createImmersiveReader({camera,onReturn,reduced}){
 const root=document.createElement('section');root.className='immersive-reader';root.hidden=true;root.setAttribute('aria-label','Project overview');
 root.innerHTML='<div class="folio-actions"></div><div class="folio-accessible archive-sr-only"></div><nav class="folio-navigation" aria-label="Project overview controls"><button data-return>← Return book</button><div><button data-prev hidden aria-label="Focus overview">Title</button><span data-page role="status" aria-live="polite"></span><button data-next hidden aria-label="Focus implementation">Details</button></div><button data-edition hidden>Text edition</button><button data-focus>Focus a page</button></nav>';
 document.body.append(root);
 const $=s=>root.querySelector(s),actions=$('.folio-actions');
 let currentOptions={};
 let book=null,leaves=[],ink=[],page=0,single=false,focus=0,pan=0,original=[],mediaNode=null,visibleActions=[],cornerMeshes=[];
 function visiblePages(){return single?[page]:[0,1];}
 function setMap(mesh,map){mesh.material.map=map;mesh.material.emissiveMap=map;mesh.material.needsUpdate=true;}
 function pageMesh(side){return book.folio.pages.find(m=>m.name.includes(side));}
 function clearMedia(){if(mediaNode){visibleActions=visibleActions.filter(a=>a.el!==mediaNode);mediaNode.pause?.();mediaNode.remove();mediaNode=null;}}
 function bindPages(){setMap(pageMesh('left'),ink[0].map);setMap(pageMesh('right'),ink[1].map);cornerMeshes.forEach(m=>m.visible=!!leaves[0].media);}
 function rebuildActions(){
  clearMedia();actions.replaceChildren();visibleActions=[];
  for(const i of visiblePages())for(const a of ink[i].actions){
   const el=document.createElement(a.kind==='link'?'a':'button');el.className='folio-paper-action';el.setAttribute('aria-label',a.label);el.title=a.label;el.style.visibility='hidden';
   if(a.kind==='link'){el.href=a.href;el.target='_blank';el.rel='noopener noreferrer';}
   else{el.type='button';el.onclick=()=>a.kind==='video'?play(a,i):navigate(a.kind==='previous'?-1:1);}
   actions.append(el);visibleActions.push({el,a,i});
  }
  $('[data-prev]').hidden=!single;$('[data-next]').hidden=!single;$('[data-prev]').disabled=single&&page===0;$('[data-next]').disabled=single&&page===1;
  $('[data-page]').parentElement.hidden=!single;
  $('[data-page]').textContent=single?(page===0?'Overview':'Technical details'):'';
  $('[data-focus]').textContent=single?'Both pages':'Enlarge text';
  $('.folio-accessible').replaceChildren();
  root.querySelector('.folio-extra-links')?.remove();
  if(leaves[1].links.length>3){const nav=document.createElement('nav');nav.className='folio-extra-links';nav.setAttribute('aria-label','More project links');for(const link of leaves[1].links.slice(3)){const a=document.createElement('a');a.href=link.href;a.target='_blank';a.rel='noopener noreferrer';a.textContent=link.label+' ↗';nav.append(a);}root.append(nav);}
  for(const i of visiblePages()){
   const article=document.createElement('article'),h=document.createElement('h2'),p=document.createElement('p');h.textContent=leaves[i].title;
   p.textContent=[leaves[i].body,leaves[i].features?.join(' '),leaves[i].stack?.join(', '),leaves[i].note].filter(Boolean).join(' ');article.append(h,p);$('.folio-accessible').append(article);
  }
 }
 function play(a,i){
  clearMedia();const m=a.media;mediaNode=document.createElement(m.type==='file'?'video':'iframe');mediaNode.className='folio-film';
  mediaNode.setAttribute('aria-label',m.title);mediaNode.title=m.title;mediaNode.src=m.src;
  if(m.type==='file'){mediaNode.controls=true;mediaNode.playsInline=true;mediaNode.play().catch(()=>{});}else{mediaNode.allow='autoplay; fullscreen; picture-in-picture';mediaNode.allowFullscreen=true;mediaNode.referrerPolicy='strict-origin-when-cross-origin';}
  actions.append(mediaNode);visibleActions.push({el:mediaNode,a,i});layout();
 }
 function navigate(direction){
  if(root.hidden||!single)return;
  const next=page+direction;if(next<0||next>1)return;
  page=next;rebuildActions();
 }
 function surface(i,x,y){
  let u=x/768,v=1-y/1024;const left=i%2===0;if(left)u=1-u;
  const bow=.023*Math.pow(Math.sin(Math.PI*u),.8)-.004*Math.exp(-16*u)+.009*Math.pow(Math.max((u-.78)/.22,0),2)*Math.pow(Math.max((.18-v)/.18,0),2)+.0007*Math.sin(u*8+v*5)*Math.sin(Math.PI*u);
  const p=new T.Vector3(.010+.319*u,(v-.5)*.466,left?.012-bow-.001:.0065+bow+.001);
  (left?book.hinge:book.group).localToWorld(p);p.project(camera);return{x:(p.x+1)*innerWidth/2,y:(1-p.y)*innerHeight/2};
 }
 function layout(){if(root.hidden)return;book.group.updateWorldMatrix(true,true);for(const {el,a,i}of visibleActions){fitQuad(el,[[a.x,a.y],[a.x+a.w,a.y],[a.x+a.w,a.y+a.h],[a.x,a.y+a.h]].map(([x,y])=>surface(i,x,y)),a.w,a.h);el.style.visibility='visible';}}
 // The same maps stay on the physical leaves from extraction through return.
 function hide(){
  clearMedia();actions.replaceChildren();visibleActions=[];
  root.hidden=true;single=false;document.body.classList.remove('immersive-reading');
 }
 function close(){
  hide();
  if(book){
   original.forEach(({mesh,map})=>setMap(mesh,map));
   cornerMeshes.forEach(m=>m.visible=!!book.project.video);
   book.reading=false;
  }
  ink.forEach(p=>p.map.dispose());
  original=[];cornerMeshes=[];book=null;ink=[];leaves=[];focus=pan=0;
 }
 function printEdition(options){
  currentOptions=options;
  leaves=readingLeaves(book.project,options);
  const old=ink;
  ink=leaves.map((leaf,i)=>paintReadingLeaf(book.project,leaf,i));
  bindPages();
  old.forEach(p=>p.map.dispose());
  $('[data-edition]').hidden=!(book.project.video||options.sampleMedia);
  $('[data-edition]').textContent=options.edition==='text'?'Film edition':'Text edition';
 }
 function prepare(value,options={}){
  close();book=value;book.reading=true;page=0;
  original=book.folio.pages.map(mesh=>({mesh,map:mesh.material.map}));
  book.group.traverse(m=>{if(m.name.includes('folio ·')&&m.name.includes('corner'))cornerMeshes.push(m);});
  printEdition(options);
 }
 function open(value){
  if(!root.hidden)return;
  if(book!==value)prepare(value);
  root.hidden=false;document.body.classList.add('immersive-reading');
  rebuildActions();$('[data-return]').focus({preventScroll:true});
 }
 $('[data-return]').onclick=onReturn;
 $('[data-next]').onclick=()=>navigate(1);
 $('[data-prev]').onclick=()=>navigate(-1);
 $('[data-edition]').onclick=()=>{
  printEdition({...currentOptions,edition:currentOptions.edition==='text'?'auto':'text'});
  rebuildActions();
 };
 $('[data-focus]').onclick=()=>{single=!single;page=single?1:0;rebuildActions();};
 document.addEventListener('keydown',e=>{if(root.hidden||e.target instanceof HTMLInputElement||e.target.closest?.('video,iframe'))return;if((single&&['ArrowRight','ArrowLeft'].includes(e.key))||e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(e.key==='Escape')onReturn();else navigate(e.key==='ArrowRight'?1:-1);}},true);
 return {
  prepare,open,hide,close,navigate,layout,
  get active(){return !root.hidden;},
  get focus(){return focus;},get pan(){return pan;},get ink(){return ink;},
  update(dt){
   const approach=(v,dest)=>reduced.matches?dest:T.MathUtils.damp(v,dest,12,dt);
   focus=approach(focus,single?1:0);
   pan=approach(pan,single?(page?1:-1):0);
  }
 };
}
