import * as T from 'three';
import {readingLeaves} from './reading-content.mjs';
import {createReadingSpread} from './reading-ink.js';
import {sideNavigation} from './reading-frame.mjs';

// Transparent native links sit on the printed page, following its four corners.
function fitQuad(el,p,w,h){
 const [p0,p1,p2,p3]=p,dx1=p1.x-p2.x,dx2=p3.x-p2.x,dx3=p0.x-p1.x+p2.x-p3.x;
 const dy1=p1.y-p2.y,dy2=p3.y-p2.y,dy3=p0.y-p1.y+p2.y-p3.y,den=dx1*dy2-dx2*dy1;
 const g=(dx3*dy2-dx2*dy3)/den,k=(dx1*dy3-dx3*dy1)/den;
 const a=p1.x-p0.x+g*p1.x,b=p3.x-p0.x+k*p3.x,d=p1.y-p0.y+g*p1.y,e=p3.y-p0.y+k*p3.y;
 el.style.width=w+'px';el.style.height=h+'px';el.style.transform=`matrix3d(${a/w},${d/w},0,${g/w},${b/h},${e/h},0,${k/h},0,0,1,0,${p0.x},${p0.y},0,1)`;
}
export function createImmersiveReader({camera,renderer,onReturn,reduced,player,portrait}){
 const root=document.createElement('section');root.className='immersive-reader';root.hidden=true;root.setAttribute('aria-label','Project overview');
 root.innerHTML='<div class="folio-actions"></div><div class="folio-accessible archive-sr-only"></div><nav class="folio-navigation" aria-label="Project overview controls"><button data-return>← Return book</button><div><button data-prev hidden>← Overview</button><span data-page role="status" aria-live="polite"></span><button data-next hidden>Details →</button></div><button data-edition hidden>Text edition</button><button data-focus>Focus a page</button></nav>';
 document.body.append(root);
 const $=s=>root.querySelector(s),actions=$('.folio-actions');
 const spread=createReadingSpread(renderer);
 let intent=null,intentAge=0,closing=false;
 const lastHinge=new T.Matrix4(),lastBook=new T.Matrix4(),lastProjection=new T.Matrix4(),lastView=new T.Matrix4();
 let layoutDirty=true,lastWidth,lastHeight;
 let currentOptions={};
 let book=null,leaves=[],ink=[],page=0,single=false,focus=0,pan=0,original=[],visibleActions=[],cornerMeshes=[];
 function visiblePages(){return single?[page]:[0,1];}
 function setMap(mesh,map){
  if(mesh.material.map===map&&mesh.material.emissiveMap===map)return;
  mesh.material.map=map;mesh.material.emissiveMap=map;mesh.material.needsUpdate=true;
 }
 function pageMesh(side){return book.folio.pages.find(m=>m.name.includes(side));}
 function positionNavigation(){
  const nav=$('.folio-navigation');
  // Use the outer margin, clear of the facing page as well as the active one.
  if(single&&sideNavigation(innerWidth,innerHeight))nav.dataset.side=page?'right':'left';
  else delete nav.dataset.side;
 }
 window.addEventListener('resize',positionNavigation);
 function predict(project){
  if(book||project===intent)return;
  intent=project;intentAge=0;
 }
 function advance(force=false){
  const pages=spread.step(force);
  if(!pages||!book||ink.length)return;
  ink=pages;
  setMap(pageMesh('left'),ink[0].map);
  setMap(pageMesh('right'),ink[1].map);
 }
 function ensureReady(){if(book)advance(true);}
 function rebuildActions(){
  layoutDirty=true;
  positionNavigation();
  actions.replaceChildren();visibleActions=[];
  for(const i of visiblePages())for(const a of ink[i].actions){
   const el=document.createElement(a.kind==='link'?'a':'button');el.className='folio-paper-action';el.setAttribute('aria-label',a.label);el.title=a.label;el.style.visibility='hidden';
   if(a.kind==='link'){el.href=a.href;el.target='_blank';el.rel='noopener noreferrer';}
   else if(a.kind==='video'){
    el.type='button';el.dataset.demo=book.project.id;
    el.setAttribute('aria-haspopup','dialog');
    el.onclick=()=>player.open(book.project,a.media,el);
   }else{el.type='button';el.onclick=()=>navigate(a.kind==='previous'?-1:1);}
   actions.append(el);visibleActions.push({el,a,i});
  }
  $('[data-prev]').hidden=!single||page===0;$('[data-next]').hidden=!single||page===1;
  $('[data-edition]').hidden=(single&&page===1)||!(book.project.video||currentOptions.sampleMedia);
  $('[data-page]').parentElement.hidden=!single;
  $('[data-page]').textContent=single?(page===0?'Overview':'Technical details'):'';
  $('[data-focus]').textContent=single?'Both pages':'Enlarge text';
  $('.folio-accessible').replaceChildren();
  root.querySelector('.folio-extra-links')?.remove();
  if(leaves[1].links.length>3){const nav=document.createElement('nav');nav.className='folio-extra-links';nav.setAttribute('aria-label','More project links');for(const link of leaves[1].links.slice(3)){const a=document.createElement('a');a.href=link.href;a.target='_blank';a.rel='noopener noreferrer';a.textContent=link.label+' ↗';nav.append(a);}root.append(nav);}
  for(const i of visiblePages()){
   const article=document.createElement('article'),h=document.createElement('h2'),p=document.createElement('p');h.textContent=leaves[i].title;
   const recognition=i===0?[book.project.event,book.project.year,book.project.honor?.label].filter(Boolean).join(' · '):'';
   p.textContent=[recognition,leaves[i].body,leaves[i].features?.join(' '),leaves[i].stack?.join(', '),leaves[i].note].filter(Boolean).join(' ');article.append(h,p);$('.folio-accessible').append(article);
  }
 }
 function navigate(direction){
  if(root.hidden||!single)return;
  const next=page+direction;if(next<0||next>1)return;
  page=next;rebuildActions();
  $(page?'[data-prev]':'[data-next]').focus({preventScroll:true});
 }
 function surface(i,x,y){
  let u=x/768,v=1-y/1024;const left=i%2===0;if(left)u=1-u;
  const bow=.023*Math.pow(Math.sin(Math.PI*u),.8)-.004*Math.exp(-16*u)+.009*Math.pow(Math.max((u-.78)/.22,0),2)*Math.pow(Math.max((.18-v)/.18,0),2)+.0007*Math.sin(u*8+v*5)*Math.sin(Math.PI*u);
  const p=new T.Vector3(.010+.319*u,(v-.5)*.466,left?.012-bow-.001:.0065+bow+.001);
  p.applyMatrix4((left?book.hinge:book.group).matrixWorld).project(camera);return{x:(p.x+1)*innerWidth/2,y:(1-p.y)*innerHeight/2};
 }
 function layout(){
  if(root.hidden)return;
  // The hinge's ancestors include the whole-book transform. Update this
  // chain once, then reuse the two page transforms for every link corner.
  book.hinge.updateWorldMatrix(true,false);
  if(!layoutDirty&&lastWidth===innerWidth&&lastHeight===innerHeight&&
     lastHinge.equals(book.hinge.matrixWorld)&&lastBook.equals(book.group.matrixWorld)&&
     lastProjection.equals(camera.projectionMatrix)&&lastView.equals(camera.matrixWorldInverse))return;
  layoutDirty=false;lastWidth=innerWidth;lastHeight=innerHeight;
  lastHinge.copy(book.hinge.matrixWorld);
  lastBook.copy(book.group.matrixWorld);
  lastProjection.copy(camera.projectionMatrix);
  lastView.copy(camera.matrixWorldInverse);
  for(const {el,a,i} of visibleActions){
   fitQuad(el,[[a.x,a.y],[a.x+a.w,a.y],[a.x+a.w,a.y+a.h],[a.x,a.y+a.h]].map(([x,y])=>surface(i,x,y)),a.w,a.h);
   el.style.visibility='visible';
  }
 }
 // The same maps stay on the physical leaves from extraction through return.
 function hide(){
  closing=true;
  if(!root.hidden)player.close();
  actions.replaceChildren();visibleActions=[];
  root.hidden=true;single=false;document.body.classList.remove('immersive-reading');
 }
 function close(){
  hide();
  if(book){
   original.forEach(({mesh,map})=>setMap(mesh,map));
   cornerMeshes.forEach(m=>m.visible=!!book.project.video);
   book.reading=false;
  }
  intent=null;
  original=[];cornerMeshes=[];book=null;ink=[];leaves=[];focus=pan=0;
 }
 function printEdition(options){
  currentOptions=options;
  leaves=readingLeaves(book.project,options);
  ink=[];
  spread.select(book.project,leaves);
  cornerMeshes.forEach(m=>m.visible=!!leaves[0].media);
  if(reduced.matches||!root.hidden)ensureReady();
  $('[data-edition]').textContent=options.edition==='text'?'Film edition':'Text edition';
 }
 function prepare(value,options={}){
  close();closing=false;book=value;book.reading=true;page=0;single=portrait.matches;
  $('[data-return]').textContent=options.fromIndex?'← Index':'← Return book';
  original=book.folio.pages.map(mesh=>({mesh,map:mesh.material.map}));
  book.group.traverse(m=>{if(m.name.includes('folio ·')&&m.name.includes('corner'))cornerMeshes.push(m);});
  printEdition(options);
 }
 function open(value){
  if(!root.hidden)return;
  if(book!==value)prepare(value);
  closing=false;ensureReady();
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
 portrait.addEventListener('change',()=>{
  if(!book)return;
  single=portrait.matches;
  if(!root.hidden)rebuildActions();
 });
 document.addEventListener('keydown',e=>{if(root.hidden||player.active||e.target instanceof HTMLInputElement)return;if((single&&['ArrowRight','ArrowLeft'].includes(e.key))||e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(e.key==='Escape')onReturn();else navigate(e.key==='ArrowRight'?1:-1);}},true);
 return {
  predict,prepare,ensureReady,open,hide,close,navigate,layout,
  get active(){return !root.hidden;},
  get focus(){return focus;},get pan(){return pan;},get ink(){return ink;},
  update(dt){
   if(!book){
    if(!intent)return;
    // Let a pointer pass across adjacent spines without printing every one.
    const previous=intentAge;
    intentAge+=dt;
    if(intentAge<.1)return;
    if(previous<.1)spread.select(intent,readingLeaves(intent));
    spread.step();
    return;
   }
   if(!closing||ink.length)advance();
   const approach=(v,dest)=>reduced.matches||Math.abs(v-dest)<1e-8?dest:T.MathUtils.damp(v,dest,12,dt);
   focus=approach(focus,single?1:0);
   pan=approach(pan,single?(page?1:-1):0);
  }
 };
}
