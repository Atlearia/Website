import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {projects} from '../Website/project-data.mjs';
import {readingLeaves} from '../Website/library/reading-content.mjs';

// Use the site's CanvasTexture implementation. Record painting and uploads
// separately so a stale poster or duplicate upload cannot pass unnoticed.
async function setup(){
  const canvases=[],uploads=[],requests=[],drawn=[];
  class Image{
    constructor(){this.complete=false;requests.push(this);}
    removeAttribute(){this.cancelled=true;}
    finish(width=640){this.complete=true;this.naturalWidth=this.width=width;this.height=360;}
  }
  const document={createElement(tag){
    assert.equal(tag,'canvas');
    const ctx=new Proxy({
      measureText:text=>({width:text.length*16}),
      createLinearGradient:()=>({addColorStop(){}}),
      drawImage(image){if(image instanceof Image)drawn.push(image);}
    },{get:(object,key)=>object[key]??(()=>{})});
    const canvas={getContext:()=>ctx};
    canvases.push(canvas);
    return canvas;
  }};
  const context=vm.createContext({document,Image,Path2D:class{},URL,console});
  const site=new URL('../Website/',import.meta.url);
  const modules=new Map();
  function load(url){
    if(!modules.has(url.href))modules.set(url.href,new vm.SourceTextModule(
      readFileSync(url,'utf8'),{context,identifier:url.href}));
    return modules.get(url.href);
  }
  const module=load(new URL('library/reading-ink.js',site));
  await module.link((name,ref)=>{
    if(name==='three')return load(new URL('vendor/three/build/three.module.js',site));
    if(name.startsWith('three/addons/'))return load(new URL('vendor/three/examples/jsm/'+name.slice(13),site));
    return load(new URL(name,ref.identifier));
  });
  await module.evaluate();
  const spread=module.namespace.createReadingSpread({initTexture:map=>uploads.push(map)});
  const select=(project,edition)=>spread.select(project,readingLeaves(project,{edition}));
  return {select,step:spread.step,canvases,uploads,requests,drawn};
}

test('one full-resolution texture per frame, reused across reopen, editions and books',async()=>{
  const {select,step,canvases,uploads,requests,drawn}=await setup();
  select(projects[0]);
  assert.equal(uploads.length,0);
  assert.equal(step(),null);
  assert.equal(uploads.length,1);
  assert.equal(step(),null,'a pending poster can share the first overview upload');
  requests[0].finish();
  const [left,right]=step();
  assert.deepEqual(uploads,[right.map,left.map]);
  assert.deepEqual(drawn,[requests[0]]);
  for(const page of [left,right]){
    assert.equal(page.canvas.width,1536);
    assert.equal(page.canvas.height,2048);
    assert.equal(page.map.anisotropy,8);
    assert.equal(page.map.colorSpace,'srgb');
  }
  select(projects[0]);step(true);
  assert.equal(requests.length,1);
  assert.equal(uploads.length,2);
  const links=right.actions;
  select(projects[0],'text');step(true);
  assert.equal(uploads.length,3);
  assert.equal(uploads[2],left.map);
  assert.equal(right.actions,links);
  assert.ok(!left.actions.some(a=>a.kind==='video'));
  for(const project of projects){
    select(project);
    requests.at(-1).finish();
    const pages=step(true);
    assert.equal(pages[0].actions.find(a=>a.kind==='video').media.src,project.video.src);
    assert.equal(pages[1].project,project);
  }
  assert.equal(canvases.length,2);
  assert.equal(new Set(uploads).size,2);
});

test('a cancelled prediction can restore just the displaced leaf',async()=>{
  const {select,step,uploads,requests,drawn}=await setup();
  select(projects[0]);
  requests[0].finish();
  const [left,right]=step(true);
  const links=left.actions;
  select(projects[1]);
  assert.equal(step(),null);
  assert.equal(right.project,projects[1]);
  select(projects[0]);
  requests[1].finish();
  step(true);
  assert.equal(left.actions,links);
  assert.equal(right.project,projects[0]);
  assert.deepEqual(uploads.slice(2),[right.map,right.map]);
  assert.deepEqual(drawn,[requests[0]]);
  assert.equal(requests.length,2);
});

test('immediate open, interrupted preparations and late or failed posters stay on the correct book',async()=>{
  const {select,step,uploads,requests,drawn}=await setup();
  select(projects[0]);step();
  select(projects[1]);
  const [left,right]=step(true);
  assert.ok(requests[0].cancelled);
  assert.equal(left.project,projects[1]);
  assert.equal(right.project,projects[1]);
  assert.ok(left.actions.some(a=>a.kind==='video'));
  const initial=uploads.length;
  requests[0].finish();step();
  assert.equal(uploads.length,initial);
  requests[1].finish();step();step();
  assert.deepEqual(drawn,[requests[1]]);
  assert.equal(uploads.length,initial+1);
  select(projects[2]);requests[2].finish(0);
  step(true);
  assert.equal(left.project,projects[2]);
  assert.ok(left.actions.some(a=>a.kind==='video'));
  assert.deepEqual(drawn,[requests[1]]);
  select(projects[2]);requests[3].finish();step();
  assert.deepEqual(drawn,[requests[1],requests[3]],'reopening retries a failed image');
});
