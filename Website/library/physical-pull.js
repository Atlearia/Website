import * as THREE from 'three';
import {samplePull} from './object-feedback.mjs';

export function createPhysicalPull(pull,installation,motion){
  const hinge=new THREE.Group();hinge.name='Collection handle interaction hinge';
  hinge.position.fromArray(motion.pivot);installation.add(hinge);
  installation.updateWorldMatrix(true,true);hinge.attach(pull);
  const rest=hinge.position.clone();let hover=0,wanted=false,held=false,elapsed=null,callback=null,from=null;
  function apply(pose){hinge.position.copy(rest);hinge.position.z+=pose.depth;hinge.rotation.x=pose.angle;}
  return {
    group:pull,targets:new Map([['toggle',{object:installation,center:[.91,1.29,.24],width:.39,height:.52}]]),progress:0,
    setOpen(){},select(){},setHover(value){wanted=value==='toggle';},setPressed(value){held=value;},
    activate(done,reduced){
      if(elapsed!==null)return;
      held=false;
      if(reduced){done();return;}
      from={angle:hinge.rotation.x,depth:hinge.position.z-rest.z};elapsed=0;callback=done;
    },
    cancel(){elapsed=null;callback=null;held=false;wanted=false;hover=0;apply(samplePull(motion,0));},
    update(dt,reduced){
      if(reduced&&elapsed!==null){const done=callback;callback=null;elapsed=null;apply(samplePull(motion,0));done?.();return false;}
      if(elapsed!==null){
        elapsed+=dt;
        const frame=motion.hoverFrame+elapsed*motion.fps;
        const pose=samplePull(motion,frame),start=samplePull(motion,motion.hoverFrame),blend=Math.max(0,1-elapsed/.2);
        pose.angle+=(from.angle-start.angle)*blend;pose.depth+=(from.depth-start.depth)*blend;apply(pose);
        if(callback&&elapsed>=.18){const done=callback;callback=null;done();}
        if(frame>=motion.samples.length-1){elapsed=null;hover=1;}
      }else{
        hover=THREE.MathUtils.damp(hover,wanted?1:0,14,dt);
        const pose=samplePull(motion,reduced?0:hover*motion.hoverFrame);
        if(held&&!reduced){pose.angle-=.06;pose.depth+=.004;}
        apply(pose);
      }
      return false;
    }
  };
}
