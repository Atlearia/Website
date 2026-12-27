// The book's content contract. Null media produces a complete text edition.
export function safeBookLink(value){
  try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)?url.href:null;}catch{return null;}
}
export function bookLinks(project){
  return (project.links||[]).flatMap(link=>{
    const href=safeBookLink(link.url);if(!href)return [];
    const host=new URL(href).hostname.replace(/^www\./,'');
    const source=host==='github.com'?'GitHub':host==='devpost.com'?'Devpost':host;
    return [{href,label:link.label||source,source}];
  });
}
export function bookMedia(project){
  const raw=project.video;if(!raw)return null;
  if(typeof raw==='object'){
    const src=raw.src?.startsWith('./project-assets/')?raw.src:safeBookLink(raw.src);
    return src?{type:'file',src,title:raw.title||`${project.title} · project film`}:null;
  }
  let id=/^[\w-]{11}$/.test(raw)?raw:null;
  try{const u=new URL(raw),h=u.hostname.replace(/^www\./,'');if(h==='youtu.be')id=u.pathname.slice(1);else if(['youtube.com','youtube-nocookie.com'].includes(h))id=u.searchParams.get('v')||u.pathname.split('/embed/')[1];}catch{}
  return id&&/^[\w-]{11}$/.test(id)?{type:'youtube',src:`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`,title:`${project.title} · project film`}:null;
}
export function readingLeaves(project,{edition='auto',sampleMedia=null}={}){
  const media=edition==='text'?null:(bookMedia(project)||sampleMedia);
  return [
    {kind:'overview',title:project.title,body:project.summary,media,chapter:'Project overview'},
    {kind:'technical',title:'Implementation',features:project.features,stack:project.stack,links:bookLinks(project),note:project.note,chapter:'Technical brief'}
  ];
}
