import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

// The caption travels with the furniture. Only the keyboard/pointer hit
// area is in screen space, so the lettering still obeys occlusion and focus.
export function engrave({parent,button,camera,at,width,height,bezel=false}){
  const mount=new T.Group();
  mount.name='Engraving '+button.textContent;
  mount.position.fromArray(at);
  parent.add(mount);
  if(bezel){
    const bronze=new T.MeshStandardMaterial({color:0x6a4830,metalness:.56,roughness:.62});
    const rim=new T.Mesh(new RoundedBoxGeometry(width+.028,height+.022,.023,3,.0095),bronze);
    rim.position.z=-.012;mount.add(rim);
    const socket=new T.Mesh(new RoundedBoxGeometry(width+.042,height+.032,.022,2,.009),
      new T.MeshStandardMaterial({color:0x231308,roughness:.78}));
    socket.position.set(0,-.004,-.027);mount.add(socket);
  }
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=Math.round(1024*height/width);
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  const material=new T.MeshBasicMaterial({map:texture,toneMapped:false,transparent:!bezel,depthWrite:bezel});
  const face=new T.Mesh(new T.PlaneGeometry(width,height),material);
  mount.add(face);
  mount.traverse(o=>o.layers.set(2));
  function inscribe(label){
    const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    c.clearRect(0,0,w,h);
    if(bezel){
      const bg=c.createLinearGradient(0,0,0,h);
      bg.addColorStop(0,'#1c120d');bg.addColorStop(.35,'#382616');bg.addColorStop(1,'#231509');
      c.fillStyle=bg;c.fillRect(0,0,w,h);
      // Hairline frame with indented corners, like the brass pull above.
      c.strokeStyle='#9b7342';c.lineWidth=3;c.beginPath();
      c.moveTo(33,9);c.lineTo(w-33,9);c.quadraticCurveTo(w-31,33,w-9,33);
      c.lineTo(w-9,h-33);c.quadraticCurveTo(w-31,h-33,w-33,h-9);
      c.lineTo(33,h-9);c.quadraticCurveTo(31,h-33,9,h-33);
      c.lineTo(9,33);c.quadraticCurveTo(31,33,33,9);c.stroke();
      for(const x of [51,w-51]){
        const pin=c.createRadialGradient(x-3,h/2-5,0,x,h/2,13);
        pin.addColorStop(0,'#ffdc94');pin.addColorStop(.6,'#a5733a');pin.addColorStop(1,'#170d09');
        c.beginPath();c.arc(x,h/2,13,0,Math.PI*2);c.fillStyle=pin;c.fill();
      }
    }
    const compact=1-T.MathUtils.smoothstep(Math.min(innerWidth,innerHeight*1.16),450,800);
    const size=bezel?Math.min(h*.62,96+11*compact):99+32*compact;
    c.font=size+'px Georgia, serif';
    c.textAlign='center';c.textBaseline='middle';
    c.shadowColor='#080401';c.shadowBlur=6;c.shadowOffsetY=5;
    c.fillStyle=bezel?'#f8d59b':'#ffdea2';
    c.fillText(label,w/2,h*.536,w*(bezel ? .81 : .97));
    texture.needsUpdate=true;
    button.textContent=label;
  }
  const a=new T.Vector3(),b=new T.Vector3();
  function fit(){
    // A compact casting on a desktop. Reserve more of the plinth for the
    // lettering when the whole cabinet has to fit a narrow viewport.
    if(bezel){
      const size=T.MathUtils.smoothstep(Math.min(innerWidth,innerHeight*1.52),470,1000);
      mount.scale.set(1.05-.24*size,1.12-.33*size,1);
      mount.position.x=-.155+(at[0]+.155)*(1-.18*size);
    }
  }
  fit();window.addEventListener('resize',()=>{fit();inscribe(button.textContent);});
  function layout(){
    mount.updateWorldMatrix(true,false);
    a.set(-width/2,height/2,0).applyMatrix4(mount.matrixWorld).project(camera);
    b.set(width/2,-height/2,0).applyMatrix4(mount.matrixWorld).project(camera);
    const w=(b.x-a.x)*innerWidth/2,h=(a.y-b.y)*innerHeight/2;
    Object.assign(button.style,{
      left:((a.x+b.x+2)*innerWidth/4)+'px',top:((2-a.y-b.y)*innerHeight/4)+'px',
      width:Math.max(44,w)+'px',height:Math.max(44,h)+'px'
    });
  }
  let warmth=0;
  function update(dt,enabled,visible=true){
    mount.visible=visible;
    const highlight=enabled&&button.matches(':hover,:focus-visible');
    warmth=T.MathUtils.damp(warmth,Number(highlight),16,dt);
    material.color.setRGB(1+warmth*.55,1+warmth*.7,1+warmth*.77);
    mount.position.z=at[2]+(bezel ? .005 : 0)*warmth;
  }
  inscribe(button.textContent);
  return {inscribe,layout,update};
}
