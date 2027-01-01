import * as T from 'three';
import {smooth,clamp01} from '../project-motion.mjs';

const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const {clamp,damp,lerp}=T.MathUtils;

// An input's native selection doesn't expose a client rect. Typeset the same
// text in an off-screen line box, including the text AFTER the selection so a
// partially edited word still wraps exactly where it does in the field.
function letterCaret(modal){
  const copy=document.createElement('div'),text=document.createTextNode('');
  copy.setAttribute('aria-hidden','true');
  copy.style.cssText='position:fixed;top:0;left:-10000px;visibility:hidden;pointer-events:none;box-sizing:border-box;border:0;margin:0;height:auto;contain:layout style paint';
  copy.append(text);document.body.append(copy);
  const range=new Range();
  const metrics=['font','lineHeight','fontKerning','fontFeatureSettings','letterSpacing','wordSpacing',
    'textIndent','textTransform','textAlign','direction','tabSize','padding','wordBreak','overflowWrap'];
  const fields=[...modal.querySelectorAll('input,textarea')];
  let field=null,dirty=true,restyle=true,point=null;
  const invalidate=()=>{dirty=true;};
  const resize=()=>{dirty=restyle=true;};
  const observer=new ResizeObserver(resize);
  observer.observe(modal.querySelector('.gb-modal-inner'));
  for(const el of fields){
    observer.observe(el);
    el.addEventListener('focus',()=>{field=el;resize();});
    for(const event of ['input','select','selectionchange','keyup','pointerup'])el.addEventListener(event,invalidate);
  }
  modal.addEventListener('scroll',invalidate,true);
  document.addEventListener('selectionchange',()=>{if(field)invalidate();});
  window.addEventListener('resize',resize);
  window.visualViewport?.addEventListener('resize',resize);
  window.visualViewport?.addEventListener('scroll',invalidate);
  document.fonts.ready.then(resize);
  function read(){
    if(!field&&fields.includes(document.activeElement)){field=document.activeElement;resize();}
    if(!field||(!dirty&&field.value.length===point?.length))return point;
    dirty=false;
    const rect=field.getBoundingClientRect(),multiline=field instanceof HTMLTextAreaElement;
    // Chromium counts single-line text-control padding in clientLeft. Use
    // the actual border widths, then let the mirror apply padding once.
    const css=getComputedStyle(field);
    const left=parseFloat(css.borderLeftWidth),top=parseFloat(css.borderTopWidth);
    const width=multiline?field.clientWidth:rect.width-left-parseFloat(css.borderRightWidth);
    if(restyle||copy.style.width!==width+'px'){
      for(const key of metrics)copy.style[key]=css[key];
      copy.style.width=width+'px';
      copy.style.whiteSpace=multiline?'pre-wrap':'pre';
      restyle=false;
    }
    const value=field.value;
    const index=field.selectionDirection==='backward'?field.selectionStart:field.selectionEnd;
    text.data=value+(!value||value.endsWith('\n')?'\u200b':'');
    range.setStart(text,index??value.length);
    range.collapse(true);
    const line=range.getBoundingClientRect(),box=copy.getBoundingClientRect();
    const ox=rect.left+left-box.left-field.scrollLeft,oy=rect.top+top-box.top-field.scrollTop;
    const x=ox+line.left,y=oy+line.bottom;
    // Retain visible lines to soften the feather when its barbs cross ink.
    range.selectNodeContents(text);
    const lines=multiline?[...range.getClientRects()]
      .filter(r=>r.width>0&&r.top+oy>=rect.top-r.height&&r.top<line.top-1)
      .map(r=>({left:r.left+ox,right:r.right+ox,y:(r.top+r.bottom)/2+oy})):[];

    point={
      x:clamp(x+3,rect.left+2,rect.right-2),
      y:clamp(y-line.height*.19,rect.top+6,rect.bottom-4),
      line:line.height,inset:x-rect.left,length:value.length,field,lines
    };
    return point;
  }
  return {read,clear(){text.data='';field=point=null;}};
}

// A warm reflection along the split nib, clear of the insertion cursor.
function nibLight(parent){
  const c=document.createElement('canvas');c.width=c.height=128;
  const ctx=c.getContext('2d');
  const g=ctx.createRadialGradient(64,64,0,64,64,64);
  g.addColorStop(0,'#fffce6');g.addColorStop(.12,'#ffd375b8');
  g.addColorStop(.44,'#ffb32c37');g.addColorStop(1,'#ff9b0a00');
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  const light=new T.Sprite(new T.SpriteMaterial({map,blending:T.AdditiveBlending,depthWrite:false,transparent:true}));
  light.visible=false;light.layers.set(2);parent.add(light);
  return light;
}

// A soft shadow opens up along the shaft as it lifts off the page.
function penShadow(parent){
  const c=document.createElement('canvas');c.width=128;c.height=256;
  const g=c.getContext('2d');
  for(const [x,y,w,h,blur,alpha] of [[64,57,4,50,5,.54],[64,153,19,66,21,.58]]){
    g.beginPath();g.ellipse(x,y,w,h,0,0,2*Math.PI);
    g.filter='blur('+blur+'px)';g.fillStyle='rgba(36,15,4,'+alpha+')';g.fill();
  }
  const shade=new T.Sprite(new T.SpriteMaterial({
    map:new T.CanvasTexture(c),color:0x41200f,transparent:true,depthWrite:false
  }));
  shade.center.set(.5,.96);shade.visible=false;
  shade.layers.set(2);parent.add(shade);
  return shade;
}

// A handful of flecks shed by the moving nib, in the same space as the
// inkwell. They float for a third of a second and never mark the paper.
function goldDust(parent){
  const count=16,points=new Float32Array(count*3),life=new Float32Array(count);
  const position=new T.BufferAttribute(points,3),glow=new T.BufferAttribute(life,1);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',position);geo.setAttribute('glow',glow);
  const mat=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`
      attribute float glow;varying float g;
      void main(){
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=(3.+glow*8.)/max(.72,gl_Position.w);g=glow;
      }`,
    fragmentShader:`
      varying float g;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float core=exp(-dot(p,p)*115.);
        float halo=exp(-dot(p,p)*14.);
        gl_FragColor=vec4(vec3(1.,.55,.14)*(core*2.+.24*halo),g);
      }`
  });
  const dust=new T.Points(geo,mat);dust.layers.set(2);dust.visible=false;dust.frustumCulled=false;
  parent.add(dust);
  let next=0,carry=0;
  function reset(){life.fill(0);carry=0;dust.visible=false;}
  function step(dt,tip,arch,pulse,pixel){
    carry+=dt*(34*arch+12*pulse);
    while(carry>=1){
      carry--;
      const i=next++%count;
      position.setXYZ(i,tip.x+pixel*(4+Math.cos(next*2.7)*7),tip.y+pixel*7,tip.z+.007);
      life[i]=1;
    }
    dust.visible=false;
    for(let i=0;i<count;i++){
      if(!life[i])continue;
      life[i]=Math.max(0,life[i]-dt*(2.5+.5*Math.sin(i)));
      points[3*i]+=Math.cos(i*13.9)*dt*pixel*26;
      points[3*i+1]+=dt*pixel*(30+i*3);
      dust.visible=true;
    }
    glow.needsUpdate=position.needsUpdate=dust.visible;
  }
  return {reset,step};
}

export function createWritingQuill({quill,sheet,camera,modal,reduced}){
  const parent=quill.parent, nib=quill.getObjectByName('REF-Nib').position.clone();
  const rest=quill.position.clone(),restScale=quill.scale.clone(),upright=quill.quaternion.clone();
  const caret=letterCaret(modal),light=nibLight(parent),dust=goldDust(parent);
  const shade=penShadow(parent),feathers=new Map();
  quill.traverse(part=>{
    if(!part.isMesh||!['Letter-barb','Letter-nib','Letter-quartz','Letter-fold'].includes(part.material.name))return;
    if(!feathers.has(part.material)){
      const mat=part.material.clone();
      // The room's focus pass reads depth to distinguish the writing
      // instrument from the shelf behind it, including on the flight out.
      mat.transparent=true;mat.depthWrite=true;
      feathers.set(part.material,mat);
    }
    part.material=feathers.get(part.material);
  });
  let veil=0;
  const dipped=new T.Color('#67402b');
  const ray=new T.Raycaster(),plane=new T.Plane(),normal=vec(),ink=vec(),tip=vec(),offset=vec();
  const screen=new T.Vector2(),orientation=new T.Quaternion(),tilt=new T.Euler(0,0,0,'ZXY');
  const idle=new T.Quaternion(),localCamera=new T.Quaternion(),scale=vec();
  let active=false,point=null,x=0,y=0,hover=0,pulse=0,beat=0,angle=.59,penScale=.2;
  let jump=null,resting=0,typed=false;
  modal.addEventListener('input',()=>{pulse=1;typed=true;});
  function follow(dt){
    const dest=caret.read();
    if(!dest)return;
    if(!point){x=dest.x;y=dest.y;}
    else if(point!==dest){
      const travel=Math.hypot(point.x-dest.x,point.y-dest.y);
      // A line return or click can cross the whole sheet. Lift off the
      // page briefly, but never queue past keystrokes or replay an old line.
      if(dest.field!==point.field||(!typed&&travel>dest.line*2.7)||Math.abs(dest.y-point.y)>dest.line*.65){
        jump={x,y,t:0,duration:clamp(.065+travel*.00018,.09,.19)};
      }
    }
    point=dest;
    if(jump){
      jump.t=clamp01(jump.t+dt/jump.duration);
      const t=smooth(jump.t);
      x=lerp(jump.x,dest.x,t);y=lerp(jump.y,dest.y,t)-Math.sin(Math.PI*t)*14;
      if(jump.t===1)jump=null;
    }else{
      // Several key events can arrive in one frame. Keep the error below
      // one pixel in that frame without slowing down the next stroke.
      const lag=Math.min(Math.exp(-dt*99),typed ? 1/Math.max(1,Math.hypot(x-dest.x,y-dest.y)) : 1);
      x=lerp(dest.x,x,lag);y=lerp(dest.y,y,lag);
    }
    typed=false;
  }
  function update(dt,flight,composing,invited){
    if(reduced.matches)flight=0;
    hover=damp(hover,invited&&!reduced.matches?1:0,10,dt);
    if(hover<.0001)hover=0;
    const lean=.432*smooth((1.46-camera.aspect)/.44)-.087*hover;
    if(flight<.71)veil=0;
    for(const [original,mat] of feathers){
      if(mat.name==='Letter-barb')mat.color.copy(original.color).lerp(dipped,smooth(flight));
      mat.opacity=1-veil*(mat.name==='Letter-nib' ? .42 : .61);
    }
    if(flight===0){
      if(active){caret.clear();dust.reset();point=jump=null;active=false;resting=pulse=0;typed=false;}
      light.visible=shade.visible=false;
      quill.position.copy(rest);quill.scale.copy(restScale);
      quill.quaternion.copy(upright).multiply(idle.setFromEuler(tilt.set(0,0,lean)));
      return;
    }
    if(composing)follow(dt);
    if(!point)return;
    active=true;
    const lift=smooth(flight/.29),cross=smooth((flight-.115)/.885),arch=Math.sin(Math.PI*cross);
    const down=smooth((flight-.73)/.27);
    pulse*=Math.exp(-dt*9);
    beat+=dt*(2+pulse*20);
    resting=damp(resting,document.activeElement===point.field?0:1,10,dt);
    const float=resting*9+(1-pulse)*(1.7+.85*Math.sin(beat));
    screen.set(2*x/innerWidth-1,1-2*(y-float*down)/innerHeight);
    normal.set(0,0,1).transformDirection(sheet.matrixWorld);
    plane.setFromNormalAndCoplanarPoint(normal,sheet.localToWorld(offset.set(0,0,.194)));
    ray.setFromCamera(screen,camera);
    if(!ray.ray.intersectPlane(plane,ink))return;
    const metresPerPixel=ink.distanceTo(camera.position)*2*Math.tan(camera.fov*Math.PI/360)
      /innerHeight/parent.getWorldScale(scale).x;
    parent.worldToLocal(ink);
    // Keep the feather on the free side of the writing. It stands taller
    // near the right edge, so its body doesn't cover the current word.
    // On the first few characters use a flatter stroke, clear of the label.
    const slant=.66+.45*(1-smooth((point.inset-10)/64));
    angle=damp(angle,lerp(-.18,slant,smooth((innerWidth-x-15)/144)),15,dt);
    const length=clamp(innerWidth*.145,82,146);
    const overInk=point.lines.some(line=>{
      const rise=y-line.y,ax=x+Math.tan(angle+.19)*rise;
      return rise>0&&rise<length*Math.cos(angle+.19)&&ax>line.left-12&&ax<line.right+12;
    });
    veil=damp(veil,overInk?down:0,18,dt);
    penScale=clamp(metresPerPixel*length/.34,.075,.39);
    parent.getWorldQuaternion(localCamera).invert().multiply(camera.quaternion);
    orientation.setFromEuler(tilt.set(.53+.08*arch,.08*Math.sin(beat),
      -angle-.025*Math.sin(beat)-pulse*.07-.12*arch)).premultiply(localCamera);
    quill.quaternion.copy(upright).multiply(idle.setFromEuler(tilt.set(0,0,lean)))
      .slerp(orientation,smooth((flight-.14)/.79));
    quill.scale.copy(restScale).multiplyScalar(lerp(1,penScale,smooth((flight-.07)/.83)));
    tip.copy(nib).multiply(restScale).applyQuaternion(upright).add(rest);
    tip.y+=lift*.077;
    tip.lerp(ink,cross);
    tip.y+=arch*.084;
    tip.z+=arch*.115;
    quill.position.copy(tip).sub(offset.copy(nib).multiply(quill.scale).applyQuaternion(quill.quaternion));
    shade.visible=down>0;
    shade.position.copy(ink);
    shade.position.x+=metresPerPixel*(3+float*.32);
    shade.position.y-=metresPerPixel*(3+float*.26);
    shade.position.z+=.004;
    shade.material.rotation=Math.PI-angle-.35;
    shade.material.opacity=down*.33*(1-veil*.78);
    shade.scale.set(.21,.42,1).multiplyScalar(penScale);
    light.visible=flight>.1;
    light.position.copy(tip).addScaledVector(offset,-.27);
    light.scale.setScalar(metresPerPixel*(21+20*pulse+20*arch));
    light.material.opacity=(.28+.58*pulse+.65*arch)*smooth(flight/.3);
    dust.step(dt,tip,arch,pulse*down,metresPerPixel);
  }
  return {update};
}
