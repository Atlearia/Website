// Samples authored on the physical handle in Enchanted_Desk_Room.blend.
export function samplePull(motion,frame){
  const f=Math.max(0,Math.min(motion.samples.length-1,frame)),i=Math.floor(f),a=motion.samples[i],b=motion.samples[Math.min(i+1,motion.samples.length-1)],t=f-i;
  return {angle:a.angle+(b.angle-a.angle)*t,depth:a.depth+(b.depth-a.depth)*t};
}
export function bookInvitation(amount,reduced=false){
  const t=Math.max(0,Math.min(1,amount));
  return {depth:reduced?0:.075*t,lift:reduced?0:.008*t,tilt:reduced?0:-.025*t};
}
