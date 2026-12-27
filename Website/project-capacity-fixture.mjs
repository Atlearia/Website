// Development fixture only. These numbered volumes are not portfolio claims.
import {projects as originals,categories,shelfSlots,clamp01,smooth,settleHeight} from './project-data.mjs?original';
export {categories,shelfSlots,clamp01,smooth,settleHeight};
export const projects=Array.from({length:73},(_,i)=>({...originals[i%originals.length],id:`sample-${i+1}`,title:`Sample ${String(i+1).padStart(2,'0')}`,coverTitle:['Sample',String(i+1)],honor:null,event:'Capacity preview',year:'',source:'Development fixture'}));
export const filterProjects=category=>projects.filter(p=>category==='all'||(category==='awarded'?p.honor:p.categories.includes(category)));
