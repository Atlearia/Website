// Shared, deterministic motion. Distances are in the Blender scene's metres.
export const clamp01 = value => Math.max(0, Math.min(1, value));
export const smooth = value => {
  const t = clamp01(value);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

export function settleHeight(value) {
  const t = clamp01(value);
  if (t < 0.7) return 0.02 * (1 - (t / 0.7) ** 2);
  return 0.0015 * Math.sin((t - 0.7) / 0.3 * Math.PI);
}

// A two-stage dolly: clear the desk first, then travel around to the cabinet.
// Reusing this path in reverse returns to the exact view the visitor left.
export function cameraJourneyPose(start,end,value){
  const t=clamp01(value),first=smooth(t/.38),second=smooth((t-.38)/.62);
  const overview=[.18,2.85,2.95],look=[-.15,.87,.45],arc=[.85,2.45,2.55];
  const mix=(a,b,p)=>a.map((v,i)=>v+(b[i]-v)*p);
  const position=t<=.38?mix(start.position,overview,first):overview.map((v,i)=>(1-second)**2*v+2*(1-second)*second*arc[i]+second**2*end.position[i]);
  return {position,target:t<=.38?mix(start.target,look,first):mix(look,end.target,second),fov:start.fov+(end.fov-start.fov)*smooth(t)};
}

// Extract clear of the shelf before rotating the cover. Reversing the same
// progress value makes an interrupted opening return along the same path.
export function bookPose(base, restRotation, progress, {depth=2.12,scale=1.80,height=1.46,centerX=0,centerAt=1,growAt=.52}={}) {
  const t = clamp01(progress);
  const travel = smooth((t - 0.34) / 0.66);
  const center = smooth((t - .34) / (centerAt - .34));
  const lift = 0.035 * Math.sin(Math.PI * center);
  const reveal = smooth((t - 0.63) / 0.37);
  return {
    x: base.x * (1 - center) + centerX * center,
    y: base.y + (height - base.y) * center + lift,
    z: (base.z + 0.60 * smooth(t / 0.32)) * (1 - travel) + depth * travel,
    rotation: restRotation * (1 - smooth((t - .34) / .3)),
    scale: 1 + (scale-1) * smooth((t - growAt) / (1 - growAt)),
    hinge: -Math.PI * reveal,
    reveal,
  };
}

export function adjacentIndex(index, direction, length) {
  if (!length) return -1;
  if (index < 0) return direction > 0 ? 0 : length - 1;
  return (index + direction + length) % length;
}

export function resolveSelection(projects, categories, requestedCategory, requestedProject) {
  let category = categories.some(c => c.id === requestedCategory) ? requestedCategory : 'all';
  const project = projects.find(p => p.id === requestedProject) || null;
  // A shared project link always opens its book, even with a stale filter.
  if (project && category !== 'all' && !(category==='awarded'?project.honor:project.categories.includes(category))) category = 'all';
  return { category, projectId: project?.id || null };
}
