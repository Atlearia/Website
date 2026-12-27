import {clamp01,smooth} from '../project-motion.mjs';

// The lens first widens to show the book and desk together, then settles
// square to the paper. Running the same path backwards also handles Esc mid-pan.
export function correspondencePose(start,end,progress,fromShelf){
  const u=clamp01(progress/.76);
  const t=smooth(u);
  const arc=Math.sin(t*Math.PI);
  const mix=(a,b)=>a.map((v,i)=>v+(b[i]-v)*t);
  const position=mix(start.position,end.position);
  const target=mix(start.target,end.target);
  position[1]+=arc*(fromShelf ? .235 : .057);
  position[2]+=arc*(fromShelf ? .37 : .041);
  // Looking straight down has no defined yaw. Ease the heading out of
  // overhead explicitly so the first centimetre of travel cannot roll the book.
  if(!fromShelf){
    const slope=(end.position[0]-end.target[0])/(end.position[2]-end.target[2]);
    position[0]=target[0]+slope*(position[2]-target[2])*t;
  }
  const widen=fromShelf?9:13;
  return {position,target,fov:start.fov+(end.fov-start.fov)*t+arc*widen};
}
