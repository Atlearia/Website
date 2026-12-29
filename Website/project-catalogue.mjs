// Physical capacity stays bounded as the catalogue grows. Additional projects
// use another shelf set; they never shrink into unreadable, overlapping spines.
export const SHELF_CAPACITY = 24;
export const SPINE_PITCH = .142;
export function matchesCategory(project,category){
  if(category==='all'||category==='software')return true;
  return category==='awarded'?Boolean(project.honor):project.categories.includes(category);
}
export function bookDimensions(project){
  const hash=[...project.id].reduce((n,c)=>n+c.charCodeAt(0),0);
  return {width:.34,height:.49+(hash%4)*.012,thickness:.108};
}
export function shelfSlots(count){
  if(!Number.isInteger(count)||count<0||count>SHELF_CAPACITY)throw new RangeError('A shelf set holds 0–24 books.');
  const rows=count>12?[Math.ceil(count/2),Math.floor(count/2)]:[count];
  return rows.flatMap((size,row)=>{
    const gap=size>3&&size<10?.10:0,span=(size-1)*SPINE_PITCH+gap;
    const start=size>=10?-span/2:row===0?-.66:.66-span;
    return Array.from({length:size},(_,i)=>({
      x:start+i*SPINE_PITCH+(i>=3?gap:0),y:(row===0?.9525:.3625)+.27,
      z:.285+[0,.008,-.009,.004,-.005,.01][i%6],row,
    }));
  });
}
export function cataloguePage(items,requested=0,capacity=SHELF_CAPACITY){
  const pages=Math.max(1,Math.ceil(items.length/capacity));
  const page=Math.max(0,Math.min(pages-1,Math.trunc(Number(requested))||0));
  return {page,pages,total:items.length,items:items.slice(page*capacity,(page+1)*capacity)};
}
export function searchProjects(items,query){
  const normalize=s=>s.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
  const words=normalize(query.trim()).split(/\s+/).filter(Boolean);
  return items.filter(p=>{const haystack=normalize([p.title,...(p.aliases||[]),p.event,p.year,p.summary,...p.stack,p.honor?.label||''].join(' '));return words.every(w=>haystack.includes(w));});
}
// Only a YouTube ID or a recognized YouTube URL can become an iframe source.
export function youtubeId(value){
  if(!value)return null;
  if(/^[\w-]{11}$/.test(value))return value;
  try{
    const url=new URL(value);if(url.protocol!=='https:')return null;
    const host=url.hostname.replace(/^www\./,'');let id=null;
    if(host==='youtu.be')id=url.pathname.split('/')[1];
    else if(['youtube.com','m.youtube.com','youtube-nocookie.com'].includes(host))id=url.searchParams.get('v')||(/^\/(embed|shorts)\//.test(url.pathname)?url.pathname.split('/')[2]:null);
    return id&&/^[\w-]{11}$/.test(id)?id:null;
  }catch{return null;}
}
