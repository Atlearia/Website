import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {roomCameraPose} from '../Website/library/room-camera.mjs';
import {uniformSlots,DIMENSIONS} from '../Website/library/project-shelf-layout.mjs';
const start={position:[-.037,2.121,1.028],target:[-.037,.121,1.028],fov:45};
const end={position:[0,1.08,2.6],target:[0,1.26,-1.8],fov:32.45};
test('room camera stays above the real desk and returns to its exact pose',()=>{
 assert.deepEqual(roomCameraPose(start,end,0),start);
 for(let i=0;i<=100;i++){
  const p=roomCameraPose(start,end,i/100);assert.ok(p.position[1]>=1.07999);assert.ok(p.position[0]>=-.037&&p.position[0]<=0);
  assert.ok(p.position.every(Number.isFinite));
 }
 const last=roomCameraPose(start,end,1);last.position.forEach((v,i)=>assert.ok(Math.abs(v-end.position[i])<1e-12));
});
test('every uniform volume has clearance on both modeled shelf levels',()=>{
 for(let count=1;count<=24;count++)for(const s of uniformSlots(count)){
  assert.ok(s.x-DIMENSIONS.thickness/2>-.98&&s.x+DIMENSIONS.thickness/2<.67);
  const shelf=s.row===0?1.18:.55;assert.ok(Math.abs(s.y-DIMENSIONS.height/2-shelf)<1e-8);
 }
});
test('Blender export has a solid carved surround, physical pull, and two sconces',()=>{
 const b=fs.readFileSync(new URL('../Website/project-assets/enchanted-cabinet.glb',import.meta.url));
 const j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)));
 for(const name of ['ARM-Enchanted installation','ENV-Continuous carved root alcove','ACT-Collections brass pull'])assert.ok(j.nodes.some(n=>n.name===name),name);
 assert.equal(j.extensions.KHR_lights_punctual.lights.length,2);
 const backing=j.nodes.find(n=>n.name==='GEO-Olive recessed backing'),p=j.meshes[backing.mesh].primitives[0],a=j.accessors[p.attributes.POSITION];
 assert.ok(a.max[2]-a.min[2]>.04,'Backing has physical depth');
 assert.ok(j.nodes.some(n=>n.name==='ENV-Library hanging ivy'),'Original room ivy is incorporated');
 assert.equal(j.nodes.filter(n=>n.name?.startsWith('BOOK_')).length,0,'Runtime bindings are not duplicated in the static cabinet asset');
});

test('Overhead book heading settles continuously even when the shelf is off axis',()=>{
 const shelf={...end,target:[-.08,1.14,-1.8]};
 let previous=0;
 for(let i=1;i<=200;i++){
  const {position,target}=roomCameraPose(start,shelf,i/200);
  const yaw=Math.atan2(position[0]-target[0],position[2]-target[2]);
  assert.ok(Math.abs(previous-yaw)<.00025,'no first or last frame twist');
  previous=yaw;
 }
 assert.ok(Math.abs(previous-Math.atan2(.08,4.4))<1e-8);
});
