import {youtubeId} from '../project-catalogue.mjs';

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
// Only files beneath the public project assets folder belong in the site build.
export function bookMedia(project){
  const raw=project.video;
  if(!raw)return null;
  const title=raw.title||project.title+' · project demo';
  if(typeof raw==='object'){
    const {src,poster,width,height,seconds,description,context}=raw;
    if(typeof src!=='string'||!/^\.\/project-assets\/(?:[\w-]+\/)*[\w-]+\.mp4$/.test(src))return null;
    const cover=typeof poster==='string'&&/^\.\/project-assets\/(?:[\w-]+\/)*[\w-]+\.(?:webp|png|jpg)$/.test(poster)?poster:null;
    return {type:'file',src,title,poster:cover,width,height,seconds,description,context};
  }
  const id=youtubeId(raw);
  return id?{type:'youtube',src:'https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&rel=0',title}:null;
}
export function playLabel(project,media){
  const name=media.sample?'sample film':project.title+' demo';
  return 'Play '+name+(media.seconds?', '+media.seconds+' seconds':'');
}
export function readingLeaves(project,{edition='auto',sampleMedia=null}={}){
  const media=edition==='text'?null:(bookMedia(project)||sampleMedia);
  return [
    {kind:'overview',title:project.title,body:project.summary,media,chapter:'Project overview'},
    {kind:'technical',title:'Implementation',features:project.features,stack:project.stack,links:bookLinks(project),note:project.note,chapter:'Technical brief'}
  ];
}
