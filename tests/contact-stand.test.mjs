import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {correspondencePose} from '../Website/library/contact-camera.mjs';
import {readingFrame,shelfEye,shelfAim} from '../Website/library/reading-frame.mjs';
import {PerspectiveCamera, Vector3} from '../Website/vendor/three/build/three.module.js';

function glb(name){
  const b=readFileSync(new URL('../Website/project-assets/'+name+'.glb',import.meta.url));
  return JSON.parse(b.subarray(20,20+b.readUInt32LE(12)));
}
const stand=glb('correspondence'),shelf=glb('enchanted-cabinet');
const part=(asset,name)=>asset.nodes.find(n=>n.name===name);
const plate=part(stand,'ARM-Letter box');
const frame=part(stand,'ARM-Correspondence');
const cabinet=part(shelf,'ARM-Enchanted installation');
const localPlate=new Vector3(...plate.translation).sub(new Vector3(...cabinet.translation));

test('The sealed letter lives below the pull while the writing stand sits on the desk',()=>{
  const pull=part(shelf,'GEO-Collections engraved plate');
  const bounds=shelf.accessors[shelf.meshes[pull.mesh].primitives[0].attributes.POSITION];
  assert.ok(Math.abs((bounds.min[0]+bounds.max[0])/2-localPlate.x)<.01);
  assert.ok(localPlate.y+.16<bounds.min[1]);
  // Table top and book right edge measured in the shared room.
  assert.ok(Math.abs(frame.translation[1]-.63)<.01);
  assert.ok(frame.translation[0]-.33*frame.scale[0]>.272);
  assert.ok(frame.translation[2]>.3 && frame.translation[2]<1.36);
  assert.ok(stand.nodes.some(n=>n.name==='ACT-Sealed letter'));
  const channels=stand.animations.flatMap(a=>a.channels.map(c=>stand.nodes[c.target.node].name));
  assert.equal(channels.filter(n=>n.includes('Traveling scroll')).length,2);
  assert.ok(channels.includes('GEO-Unfurling engraved parchment'));
  assert.ok(channels.includes('ACT-Pendant seal'));
});

test('Both fittings stay on screen from portrait to landscape',()=>{
  for(const [w,h] of [[320,690],[390,844],[768,1024],[1280,720],[844,390]]){
    const camera=new PerspectiveCamera(readingFrame(w,h,0).fov,w/h,.1,500);
    camera.position.fromArray(shelfEye);camera.lookAt(...shelfAim);camera.updateMatrixWorld();
    for(const dy of [-.155,.155,.71]){
      for(const dx of [-.18,.18]){
        const v=localPlate.clone().add(new Vector3(dx,dy,.05)).project(camera);
        assert.ok(Math.abs(v.x)<1&&Math.abs(v.y)<1,'offscreen control at '+w+'×'+h);
      }
    }
  }
});

test('The camera can reverse along either route without a jump or yaw at the overhead book',()=>{
  const end={position:[.5,1.15,1.69],target:[.58,.89,.73],fov:33};
  for(const fromShelf of [false,true]){
    const start=fromShelf?{position:[0,1.08,1.1],target:[-.06,1.42,-1.8],fov:34}:
      {position:[-.045,2.121,1.003],target:[-.045,.121,1.003],fov:18};
    let prior=new Vector3(...start.position);
    for(let i=0;i<=200;i++){
      const pose=correspondencePose(start,end,i/200,fromShelf);
      const here=new Vector3(...pose.position);
      assert.ok(here.distanceTo(prior)<.035);
      assert.ok(here.y>1 && pose.fov>10 && pose.fov<60);
      prior=here;
      if(!fromShelf&&i===1){
        const dz=here.z-pose.target[2];
        assert.ok(Math.abs(here.x-pose.target[0])/dz<.00001);
      }
    }
    assert.ok(prior.distanceTo(new Vector3(...end.position))<1e-10);
    assert.deepEqual(correspondencePose(start,end,0,fromShelf),start);
  }
});

test('The writing pivot and the visible gold tip share the animated quill',()=>{
  const quill=part(stand,'ACT-Quill'),tip=part(stand,'REF-Nib');
  const nib=part(stand,'GEO-Pen nib');
  for(const item of [tip,nib])assert.ok(quill.children.includes(stand.nodes.indexOf(item)));
  const bounds=stand.accessors[stand.meshes[nib.mesh].primitives[0].attributes.POSITION];
  assert.ok(Math.abs(bounds.min[1]-tip.translation[1])<.00001);
  assert.ok(part(stand,'ARM-Inkwell').children.includes(stand.nodes.indexOf(quill)));
  assert.ok(frame.children.includes(stand.nodes.indexOf(part(stand,'ARM-Return plate'))));
});
