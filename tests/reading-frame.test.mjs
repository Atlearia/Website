import test from 'node:test';
import assert from 'node:assert/strict';
import {projects} from '../Website/project-data.mjs';
import {engravings} from '../Website/library/engravings.mjs';
import {readingFrame,readingPose,shelfEye,shelfAim,sideNavigation} from '../Website/library/reading-frame.mjs';
import {DIMENSIONS,uniformSlots} from '../Website/library/project-shelf-layout.mjs';
import {PerspectiveCamera,Vector3} from '../Website/vendor/three/build/three.module.js';

test('each project supplies its own engraving sequence',()=>{
  for(const p of projects){
    assert.ok(p.diagram?.length,p.title);
    for(const symbol of p.diagram)assert.ok(engravings[symbol],p.title+' / '+symbol);
  }
});

test('portrait readers keep either complete page above the controls',()=>{
  for(const [width,height] of [[320,568],[390,844],[768,1024],[800,1000]]){
    for(const direction of [-1,1]){
      const frame=readingFrame(width,height,1,1,direction);
      const camera=new PerspectiveCamera(frame.fov,width/height,.01,100);
      camera.position.fromArray(shelfEye);
      camera.lookAt(...shelfAim);
      camera.updateMatrixWorld();
      for(const edge of [0,1])for(const side of [-1,1]){
        const corner=new Vector3(
          frame.offsetX+direction*edge*DIMENSIONS.width*frame.scale,
          frame.offsetY+side*DIMENSIONS.height*frame.scale/2,0
        ).applyQuaternion(camera.quaternion).add(new Vector3(...frame.center)).project(camera);
        assert.ok(Math.abs(corner.x)<1);
        const y=(1-corner.y)*height/2;
        assert.ok(y>0 && y<height-62, 'paper touches controls at '+width+'×'+height);
      }
    }
  }
});

test('a focused landscape phone page fits at full height, clear of the side controls',()=>{
  for(const [width,height] of [[568,320],[640,360],[740,320],[844,390],[932,430]]){
    assert.ok(sideNavigation(width,height));
    for(const direction of [-1,1]){
      const frame=readingFrame(width,height,1,1,direction);
      assert.ok(frame.fov<readingFrame(width,height,1).fov,'the focus action still enlarges text');
      const camera=new PerspectiveCamera(frame.fov,width/height,.01,100);
      camera.position.fromArray(shelfEye);
      camera.lookAt(...shelfAim);
      camera.updateMatrixWorld();
      for(const edge of [0,1])for(const side of [-1,1]){
        const corner=new Vector3(
          frame.offsetX+direction*edge*DIMENSIONS.width*frame.scale,
          frame.offsetY+side*DIMENSIONS.height*frame.scale/2,0
        ).applyQuaternion(camera.quaternion).add(new Vector3(...frame.center)).project(camera);
        assert.ok(Math.abs(corner.y)<1,'page clipped vertically');
        assert.ok((1-Math.abs(corner.x))*width/2>=160,'controls cover the active page');
      }
    }
  }
  for(const [width,height] of [[320,568],[390,844],[480,375],[1024,768]]){
    assert.equal(sideNavigation(width,height),false);
  }
});

for(const [width,height] of [[1440,900],[1200,800],[820,620],[390,844],[844,390]]){
  test('fixed sightline and continuous zoom with clear cover at '+width+'×'+height,()=>{
    const camera=new PerspectiveCamera(34,width/height,.01,100);
    camera.position.fromArray(shelfEye);
    camera.lookAt(...shelfAim);
    camera.updateMatrixWorld();
    let previous=Infinity;
    for(let i=0;i<=200;i++){
      const progress=i/200, frame=readingFrame(width,height,progress);
      assert.ok(frame.fov<=previous+1e-8);
      previous=frame.fov;
      if(progress<.73)continue;
      camera.fov=frame.fov;camera.updateProjectionMatrix();
      // Both rows must meet on the same axis before the cover crosses the lens.
      const slots=uniformSlots(24);
      const pose=readingPose(slots[0],Math.PI/2,progress,frame);
      assert.deepEqual(pose,readingPose(slots.at(-1),Math.PI/2,progress,frame));
      const origin=new Vector3(pose.x,pose.y,pose.z);
      const offset=new Vector3(pose.offsetX,pose.offsetY,0);
      if(i===200){
        assert.ok(Math.abs(origin.clone().project(camera).x)<1e-8);
        assert.ok(Math.abs(pose.offsetX)<1e-8);
        assert.equal(pose.hinge,-Math.PI);
      }
      for(const angle of [0,pose.hinge])for(const side of [-1,1])for(const z of [-1,1]){
        const corner=new Vector3(DIMENSIONS.width,side*DIMENSIONS.height/2,z*DIMENSIONS.thickness/2);
        corner.applyAxisAngle(new Vector3(0,1,0),angle).multiplyScalar(pose.scale);
        corner.add(offset).applyQuaternion(camera.quaternion).add(origin).project(camera);
        assert.ok(Math.abs(corner.x)<1 && Math.abs(corner.y)<1,'cover clipped at '+progress+' '+corner.toArray());
      }
    }
  });
}
