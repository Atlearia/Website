import * as THREE from 'three';
import {paperStock} from './handcrafted-folio.js';
import {paintProjectSummary,paintDemoPlate} from './guardian-summary.js';

const W=768,H=1024;
// One print layout for both the moving Blender leaves and the open book.
export function paintReadingLeaf(project,leaf,index){
  const canvas=document.createElement('canvas');
  canvas.width=W*2;canvas.height=H*2;
  const c=canvas.getContext('2d');
  c.scale(2,2);
  c.drawImage(paperStock(),0,0,W,H);
  c.fillStyle='#fff9e342';c.fillRect(0,0,W,H);
  const fold=c.createLinearGradient(index?0:W,0,index?84:W-84,0);
  fold.addColorStop(0,'#49311b35');fold.addColorStop(1,'#49311b00');
  c.fillStyle=fold;c.fillRect(0,0,W,H);
  const actions=paintProjectSummary(c,project,leaf);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=8;
  if(leaf.media?.poster){
    const poster=new Image();
    poster.onload=()=>{
      paintDemoPlate(c,leaf.media,poster);
      map.needsUpdate=true;
    };
    map.addEventListener('dispose',()=>{poster.onload=null;});
    poster.src=leaf.media.poster;
  }
  return {map,actions,canvas,leaf,index};
}
