import test from 'node:test';
import assert from 'node:assert/strict';
import {projects} from '../Website/project-data.mjs';
import {readingLeaves,bookLinks,bookMedia} from '../Website/library/reading-content.mjs';
test('every current project has a complete text edition without a film placeholder',()=>{
 for(const p of projects){const leaves=readingLeaves(p);assert.equal(leaves.length%2,0);assert.equal(leaves[0].media,null);assert.equal(leaves.length,2);assert.equal(leaves[0].body,p.summary);assert.deepEqual(leaves[1].features,p.features);assert.deepEqual(leaves.filter(l=>l.links).flatMap(l=>l.links).map(l=>l.href),bookLinks(p).map(l=>l.href));}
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
