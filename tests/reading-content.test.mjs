import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projects} from '../Website/project-data.mjs';
import {readingLeaves,bookLinks,bookMedia} from '../Website/library/reading-content.mjs';
test('every current project has a complete text edition without a film placeholder',()=>{
 for(const p of projects){const leaves=readingLeaves(p,{edition:'text'});assert.equal(leaves.length%2,0);assert.equal(leaves[0].media,null);assert.equal(leaves.length,2);assert.equal(leaves[0].body,p.summary);assert.deepEqual(leaves[1].features,p.features);assert.deepEqual(leaves.filter(l=>l.links).flatMap(l=>l.links).map(l=>l.href),bookLinks(p).map(l=>l.href));}
});
test('each current book has its own playable, fast-start clip, poster and accessible description',()=>{
 const website=new URL('../Website/',import.meta.url);
 for(const project of projects){
   const {media}=readingLeaves(project)[0];
   assert.equal(media.type,'file');
   assert.equal(media.src,'./project-assets/demos/'+project.id+'.mp4');
   assert.equal(media.poster,'./project-assets/demos/'+project.id+'.webp');
   assert.ok(media.width>0&&media.height>0&&media.seconds>0&&media.description);
   const mp4=readFileSync(new URL(media.src,website));
   assert.equal(mp4.toString('ascii',4,8),'ftyp');
   assert.ok(mp4.indexOf('moov')>0&&mp4.indexOf('moov')<mp4.indexOf('mdat'));
   assert.equal(readFileSync(new URL(media.poster,website)).toString('ascii',8,12),'WEBP');
 }
});
test('unavailable or invalid local media leaves the text intact',()=>{
 const p={title:'New project',summary:'A plain book'};
 for(const src of [null,12,'./project-assets/../private.mp4','./project-assets/demos/x.html','./project-assets/%2e%2e/movie.mp4']){
   const [overview]=readingLeaves({...p,video:{src}});
   assert.equal(overview.media,null);
   assert.equal(overview.body,p.summary);
 }
 assert.equal(readingLeaves(p)[0].media,null);
 assert.equal(bookMedia({...p,video:{src:'./project-assets/demo.mp4',poster:'./project-assets/../private.jpg'}}).poster,null);
});
test('links support arbitrary websites but reject executable URL schemes',()=>{
 const p={links:[{url:'https://github.com/ningye/demo'},{url:'https://devpost.com/software/demo'},{url:'https://example.com/demo',label:'Live demo'},{url:'javascript:alert(1)'},{url:'data:text/html,unsafe'}]};
 assert.deepEqual(bookLinks(p).map(l=>l.source),['GitHub','Devpost','example.com']);
});
test('all project links stay on the same overview without adding pages',()=>{
 const p={...projects[0],links:Array.from({length:11},(_,i)=>({url:`https://example.com/${i}`}))};const pages=readingLeaves(p);
 assert.equal(pages.length,2);assert.equal(pages.flatMap(p=>p.links||[]).length,11);
});
test('video is optional and the explicit text edition always suppresses it',()=>{
 const p={...projects[0],video:'https://youtu.be/abcdefghijk'};assert.equal(bookMedia(p).type,'youtube');assert.equal(readingLeaves(p)[0].media.type,'youtube');assert.equal(readingLeaves(p,{edition:'text'})[0].media,null);
 assert.equal(bookMedia({...p,video:{src:'./project-assets/film.mp4'}}).type,'file');assert.equal(bookMedia({...p,video:'javascript:alert(1)'}),null);
});
