import * as THREE from 'three';
import {paperStock} from './handcrafted-folio.js';
import {paintProjectSummary,paintDemoPlate} from './guardian-summary.js';

const W=768,H=1024;
function makePage(index){
  const canvas=document.createElement('canvas');
  canvas.width=W*2;canvas.height=H*2;
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=8;
  const context=canvas.getContext('2d');
  context.save();
  return {map,canvas,index,context};
}

// Keep the full-size backing store and reset the drawing state, including
// the transform, before printing another book on this page.
function print(page,project,leaf){
  const {context:c,index}=page;
  c.restore();c.save();c.beginPath();
  c.clearRect(0,0,W*2,H*2);
  c.scale(2,2);
  c.drawImage(paperStock(),0,0,W,H);
  c.fillStyle='#fff9e342';c.fillRect(0,0,W,H);
  const fold=c.createLinearGradient(index?0:W,0,index?84:W-84,0);
  fold.addColorStop(0,'#49311b35');fold.addColorStop(1,'#49311b00');
  c.fillStyle=fold;c.fillRect(0,0,W,H);
  page.actions=paintProjectSummary(c,project,leaf);
  page.project=project;
  page.leaf=leaf;
  page.hasPoster=false;
}

// Standalone bindings still own their own texture. The live reader instead
// shares one spread and drives all of its drawing from the room's frame loop.
export function paintReadingLeaf(project,leaf,index){
  const page=makePage(index);
  print(page,project,leaf);
  if(leaf.media?.poster){
    const poster=new Image();
    poster.onload=()=>{
      paintDemoPlate(page.context,leaf.media,poster);
      page.map.needsUpdate=true;
    };
    page.map.addEventListener('dispose',()=>{poster.onload=null;});
    poster.src=leaf.media.poster;
  }
  return page;
}

export function createReadingSpread(renderer){
  const pages=[];
  let pending=null,poster=null;
  function select(project,leaves){
    // A text/film switch changes only the overview. The printed technical
    // page (and its links) remains valid for the same project.
    const media=leaves[0].media,mediaKey=JSON.stringify(media);
    const overviewPrinted=pages[0]?.project===project&&pages[0].mediaKey===mediaKey;
    const url=overviewPrinted&&pages[0].hasPoster?null:media?.poster;
    if(poster&&pending.url!==url){
      if(!poster.complete)poster.removeAttribute('src');
      poster=null;
    }
    if(url&&!poster){
      poster=new Image();
      poster.src=url;
    }
    pending={project,leaves,overviewPrinted,mediaKey,url};
  }
  function upload(page){
    page.map.needsUpdate=true;
    renderer.initTexture(page.map);
  }
  function step(force=false){
    if(!pending)return pages;
    const {project,leaves}=pending;
    // Print the details while the poster downloads. Leave at most one
    // upload per frame unless the hinge is already about to reveal the ink.
    if(pages[1]?.project!==project){
      const right=pages[1]??=makePage(1);
      print(right,project,leaves[1]);
      upload(right);
      if(!force)return null;
    }
    if(!pending.overviewPrinted&&poster&&!poster.complete&&!force)return null;
    const left=pages[0]??=makePage(0);
    let changed=!pending.overviewPrinted;
    if(changed){
      print(left,project,leaves[0]);
      left.mediaKey=pending.mediaKey;
      pending.overviewPrinted=true;
    }
    // Only the current request can paint. Late images have no onload
    // callbacks that could overwrite the pages of a newer selection.
    if(poster?.complete){
      if(poster.naturalWidth){
        paintDemoPlate(left.context,leaves[0].media,poster);
        left.hasPoster=true;
        changed=true;
      }
      poster=null;
    }
    if(changed)upload(left);
    if(!poster)pending=null;
    return pages;
  }
  return {select,step};
}
