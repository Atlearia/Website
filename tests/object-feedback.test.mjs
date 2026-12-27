import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {samplePull,bookInvitation} from '../Website/library/object-feedback.mjs';
const site=fileURLToPath(new URL('../Website/',import.meta.url));
const motion=JSON.parse(fs.readFileSync(path.join(site,'project-assets/collection-pull-motion.json')));
test('authored handle moves outward, has bounded travel, and settles at its hover pose',()=>{
  assert.deepEqual(samplePull(motion,0),{angle:0,depth:0});
  assert.ok(samplePull(motion,13).depth>samplePull(motion,8).depth);
  for(let f=0;f<27;f+=.1){const p=samplePull(motion,f);assert.ok(p.depth>=0&&p.depth<.035);assert.ok(p.angle<=0&&p.angle>-.45);}
  const hover=samplePull(motion,8),end=samplePull(motion,26);
  assert.ok(Math.abs(hover.angle-end.angle)<1e-6&&Math.abs(hover.depth-end.depth)<1e-6);
  assert.deepEqual(bookInvitation(1,true),{depth:0,lift:0,tilt:0});
});
test('physical handle retains world placement, opens once, cancels safely, and supports reduced motion',async()=>{
  const context=vm.createContext({console}),modules=new Map();
  function load(file){if(modules.has(file))return modules.get(file);const m=new vm.SourceTextModule(fs.readFileSync(file,'utf8'),{context,identifier:file});modules.set(file,m);return m;}
  const module=load(path.join(site,'library/physical-pull.js'));
  await module.link((s,r)=>load(s==='three'?path.join(site,'vendor/three/build/three.module.js'):path.resolve(path.dirname(r.identifier),s)));
  await module.evaluate();const T=modules.get(path.join(site,'vendor/three/build/three.module.js')).namespace;
  const installation=new T.Group();installation.position.set(0,.04,-1.8);
  const pull=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial());installation.add(pull);
  const before=pull.getWorldPosition(new T.Vector3());const c=module.namespace.createPhysicalPull(pull,installation,motion);
  assert.ok(pull.getWorldPosition(new T.Vector3()).distanceTo(before)<1e-8);
  c.setHover('toggle');for(let i=0;i<80;i++)c.update(1/60,false);
  assert.ok(pull.parent.rotation.x<-.16);
  let opened=0;c.activate(()=>opened++,false);c.activate(()=>opened++,false);
  for(let i=0;i<90;i++)c.update(1/60,false);assert.equal(opened,1);
  c.activate(()=>opened++,false);c.cancel();for(let i=0;i<90;i++)c.update(1/60,false);assert.equal(opened,1);
  assert.ok(pull.getWorldPosition(new T.Vector3()).distanceTo(before)<1e-8);
  c.activate(()=>opened++,true);assert.equal(opened,2);
});
