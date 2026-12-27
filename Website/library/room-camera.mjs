import {clamp01,smooth} from '../project-motion.mjs';
// Lift the visitor's gaze from the existing desk book while drawing the same
// camera back. The alcove is directly across the desk: no sideways scene switch.
export function roomCameraPose(start,end,value){
 const t=clamp01(value),p=smooth(t),lift=.12*Math.sin(Math.PI*p);
 const mix=(a,b)=>a.map((v,i)=>v+(b[i]-v)*p);
 const position=mix(start.position,end.position);position[1]+=lift;
 const target=mix(start.target,end.target);
 // Ease out of the pole of lookAt as well as translating. Otherwise even a
 // tiny lateral separation causes the full shelf yaw in a single frame.
 if(start.position[0]===start.target[0]&&start.position[2]===start.target[2]){
   target[0]=position[0]+(target[0]-position[0])*p;
 }
 return {position,target,fov:start.fov+(end.fov-start.fov)*p};
}
