import {projects,filterProjects} from '../project-data.mjs';

const icons={
 awarded:'<path d="M7 3h10v6a5 5 0 0 1-10 0Zm0 2H3v2a5 5 0 0 0 5 5m9-7h4v2a5 5 0 0 1-5 5m-4 2v4m-4 3h8m-7 0 1-3h4l1 3"/>',
 book:'<path d="M12 6C8 3 4 4 2 5v15c3-2 7-2 10 0 3-2 7-2 10 0V5c-2-1-6-2-10 1Zm0 0v14M5 8l4 1M15 9l4-1M5 12l4 1M15 13l4-1"/>',
 ml:'<path d="m6 6 12 12M6 18 18 6M6 6h12v12H6Z"/><circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="18" r="3"/>',
 software:'<path d="m8 6-6 6 6 6m8-12 6 6-6 6M14 3l-4 18"/>',
 mobile:'<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M10 5h4M10 19h4"/>',
 arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
 close:'<path d="m6 6 12 12M6 18 18 6"/>',
 home:'<path d="m3 11 9-8 9 8M6 9v12h12V9M10 21v-7h4v7"/>',
 back:'<path d="M20 12H4m6-6-6 6 6 6"/>'
};
export const icon=name=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||icons.book}</svg>`;
export const sections=[
 {id:'awarded',title:'Awarded projects',number:'I'},
 {id:'ml',title:'Machine learning',description:'Vision, intelligence & prediction',number:'II'},
 {id:'software',title:'Software engineering',description:'The complete software portfolio',number:'III'},
 {id:'mobile',title:'Mobile',description:'Experiences made for your pocket',number:'IV'}
];
export const collectionProjects=filterProjects;
const el=(tag,className,text)=>{const e=document.createElement(tag);if(className)e.className=className;if(text)e.textContent=text;return e;};

export function createCollectionIndex({scene,onChange=()=>{},onHome=()=>{},onSelect=null}){
 let chosen='all',opener=null,mode='collections';
 const dialog=el('dialog','collection-index');dialog.id='book-index';dialog.setAttribute('aria-labelledby','index-heading');
 dialog.innerHTML=`<div class="index-binding" aria-hidden="true"></div><div class="index-sheet"><header class="index-header"><span>Ning Ye</span></header><div class="index-intro"><p class="index-eyebrow"></p><h2 id="index-heading" tabindex="-1"></h2><p class="index-subtitle"></p></div><div class="index-body"></div><footer class="index-footer"><button class="index-return">${icon('home')}<span>Bookshelf home</span></button><button class="index-close" aria-label="Close collection index">Close</button></footer><div class="index-live" role="status" aria-live="polite"></div></div>`;
 document.body.append(dialog);
 const q=s=>dialog.querySelector(s),body=q('.index-body');
 function position(){
  if(!dialog.open)return;
  const r=scene.getBoundingClientRect(),wide=innerWidth>720;
  const width=wide?Math.min(510,Math.max(390,r.width*.48)):Math.min(innerWidth-24,510);
  const maxHeight=Math.min(innerHeight-32,wide?780:innerHeight-24);
  const left=wide?Math.max(16,Math.min(innerWidth-width-16,r.left+r.width*.72-width-18)):(innerWidth-width)/2;
  const top=wide?Math.max(16,Math.min(innerHeight-maxHeight-16,r.top+r.height*.12)):12;
  dialog.style.setProperty('--index-left',left+'px');dialog.style.setProperty('--index-top',top+'px');dialog.style.setProperty('--index-width',width+'px');dialog.style.setProperty('--index-height',maxHeight+'px');
 }
 function notify(){onChange(chosen);q('.index-live').textContent=chosen==='all'?'All collections':`${sections.find(s=>s.id===chosen)?.title}, ${collectionProjects(chosen).length} projects`;}
 function renderCategories(focus=false){
  mode='collections';dialog.dataset.mode=mode;q('.index-eyebrow').textContent='';q('#index-heading').textContent='Collections';q('.index-subtitle').textContent='';body.replaceChildren();
  for(const s of sections){const button=el('button','index-section');button.dataset.section=s.id;button.innerHTML=`<span class="section-symbol">${icon(s.id)}</span><span class="section-copy"><strong>${s.title}</strong></span><span class="section-end"><small>${collectionProjects(s.id).length} projects</small>${icon('arrow')}</span>`;button.onclick=()=>select(s.id);body.append(button);}
  const all=el('button','index-all');all.innerHTML=`${icon('book')}<span>Browse all ${projects.length} projects</span>${icon('arrow')}`;all.onclick=()=>select('all');body.append(all);position();if(focus)q('#index-heading').focus({preventScroll:true});
 }
 function select(id){
  if(onSelect){chosen=id;notify();close();onSelect(id);return;}
  chosen=id;mode='projects';dialog.dataset.mode=mode;const section=sections.find(s=>s.id===id);const list=collectionProjects(id);
  q('.index-eyebrow').textContent=section?`COLLECTION ${section.number} / ${sections.at(-1).number}`:'THE COMPLETE LIBRARY';q('#index-heading').textContent=section?.title||'All projects';q('.index-subtitle').textContent=`${list.length} projects · choose a volume to explore`;
  body.replaceChildren();const back=el('button','index-back');back.innerHTML=`${icon('back')}<span>All collections</span>`;back.onclick=()=>renderCategories(true);body.append(back);
  const projectList=el('div','index-projects');for(const p of list){const link=el('a','index-project');const params=new URLSearchParams({projects:'bookshelf',project:p.id});if(id!=='all'&&id!=='software')params.set('category',id);link.href='../?'+params;const spine=el('span','index-spine');spine.style.setProperty('--spine',p.color||'#384b3e');spine.innerHTML=icon('book');const copy=el('span','index-project-copy');copy.append(el('strong','',p.title),el('span','',p.subtitle));const arrow=el('span','project-arrow');arrow.innerHTML=icon('arrow');link.append(spine,copy,arrow);projectList.append(link);}body.append(projectList);body.scrollTop=0;notify();position();q('#index-heading').focus({preventScroll:true});
 }
 function close(){if(!dialog.open)return;dialog.close();scene.classList.remove('index-is-open');opener?.setAttribute('aria-expanded','false');if(opener?.isConnected)opener.focus({preventScroll:true});}
 function home(){chosen='all';close();notify();onHome();}
 function open(trigger,section){opener=trigger||document.activeElement;renderCategories();if(!dialog.open)dialog.showModal();scene.classList.add('index-is-open');opener?.setAttribute('aria-expanded','true');position();if(section)select(section);else body.querySelector('button').focus({preventScroll:true});}
 q('.index-close').onclick=close;q('.index-return').onclick=home;dialog.addEventListener('cancel',e=>{e.preventDefault();close();});dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}});
 dialog.addEventListener('keydown',e=>{if(e.key!=='Tab')return;const focusable=[...dialog.querySelectorAll('button:not(:disabled),a[href]')].filter(e=>e.getClientRects().length);const first=focusable[0],last=focusable.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}});
 window.addEventListener('resize',position);window.addEventListener('scroll',position,{passive:true});
 return {open,close,home,dialog,get selection(){return chosen;},get mode(){return mode;}};
}
