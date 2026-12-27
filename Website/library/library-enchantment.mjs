import * as THREE from 'three';
import {smooth,clamp01} from '../project-motion.mjs';

export const COLLECTION_NAMES={all:'The complete library',ml:'Machine learning',software:'Software engineering',mobile:'Mobile'};
export const ENCHANTMENT_DURATION=3.9;
const noise=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};
const mix=THREE.MathUtils.lerp;

// A shared shader program with per-volume uniforms: the stamped bindings break
// into irregular islands of gold instead of becoming transparent rectangles.
export function enchantBook(book){
 if(book.spell)return;
 book.spell={dissolve:{value:0},warmth:{value:0},origin:{value:new THREE.Vector3()}};
 for(const material of book.materials){
  material.onBeforeCompile=shader=>{
   shader.uniforms.uSpellDissolve=book.spell.dissolve;shader.uniforms.uSpellWarmth=book.spell.warmth;shader.uniforms.uSpellOrigin=book.spell.origin;
   shader.vertexShader='varying vec3 vSpellWorld;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvSpellWorld=(modelMatrix*vec4(transformed,1.0)).xyz;');
   shader.fragmentShader=`varying vec3 vSpellWorld;
uniform float uSpellDissolve;uniform float uSpellWarmth;uniform vec3 uSpellOrigin;
float spellHash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float spellNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(mix(spellHash(i),spellHash(i+vec3(1,0,0)),f.x),mix(spellHash(i+vec3(0,1,0)),spellHash(i+vec3(1,1,0)),f.x),f.y),mix(mix(spellHash(i+vec3(0,0,1)),spellHash(i+vec3(1,0,1)),f.x),mix(spellHash(i+vec3(0,1,1)),spellHash(i+vec3(1,1,1)),f.x),f.y),f.z);}
`+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
if(uSpellDissolve>.00001){
float spellHeight=clamp(.5-(vSpellWorld.y-uSpellOrigin.y)/.49,0.0,1.0);
float spellField=spellHeight*.81+(spellNoise(vSpellWorld*34.0)*.72+spellNoise(vSpellWorld*83.0)*.28)*.19;
if(uSpellDissolve>0.0&&spellField<uSpellDissolve)discard;
float spellEdge=(1.0-smoothstep(uSpellDissolve,uSpellDissolve+.045,spellField))*step(.001,uSpellDissolve);
outgoingLight=mix(outgoingLight,vec3(2.2,1.23,.34),spellEdge*.86);
}
outgoingLight+=vec3(.016,.009,.002)*uSpellWarmth;
#include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=> 'living-library-v3';material.needsUpdate=true;
 }
}

export function createLibraryEnchantment({stage,host}){
 const root=new THREE.Group();root.visible=false;stage.add(root);
 const resources=[];const keep=x=>(resources.push(x),x);
 const light=new THREE.PointLight(0xffd394,0,3,2);light.layers.set(2);root.add(light);
 // Hand-shaped vellum wings, raised veins and a slender gilded body.
 const wing=new THREE.Shape();wing.moveTo(0,0);wing.bezierCurveTo(.022,.045,.086,.056,.071,.009);wing.bezierCurveTo(.065,-.012,.028,-.017,0,0);
 const lower=new THREE.Shape();lower.moveTo(0,-.005);lower.bezierCurveTo(.027,-.013,.061,-.02,.038,-.045);lower.bezierCurveTo(.02,-.059,.008,-.022,0,-.005);
 const upperGeo=keep(new THREE.ShapeGeometry(wing,12)),lowerGeo=keep(new THREE.ShapeGeometry(lower,10));
 const wingMat=keep(new THREE.MeshStandardMaterial({color:'#d2b476',metalness:.48,roughness:.55,emissive:'#b57a2f',emissiveIntensity:.6,side:THREE.DoubleSide}));
 const veinMat=keep(new THREE.LineBasicMaterial({color:'#fff0bd',transparent:true,opacity:.65}));
 const bodyGeo=keep(new THREE.SphereGeometry(1,8,6)),bodyMat=keep(new THREE.MeshStandardMaterial({color:'#aa7e37',metalness:.65,roughness:.45,emissive:'#cc923c',emissiveIntensity:.45}));
 const moths=Array.from({length:3},(_,j)=>{
  const group=new THREE.Group(),wings=[];
  for(const side of [-1,1]){const pivot=new THREE.Group();pivot.scale.x=side;group.add(pivot);wings.push(pivot);pivot.add(new THREE.Mesh(upperGeo,wingMat),new THREE.Mesh(lowerGeo,wingMat));
   const g=keep(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0,0,.001),new THREE.Vector3(.061,.027,.001),new THREE.Vector3(0,0,.001),new THREE.Vector3(.042,.007,.001),new THREE.Vector3(0,-.006,.001),new THREE.Vector3(.031,-.033,.001)]));pivot.add(new THREE.LineSegments(g,veinMat));}
  const body=new THREE.Mesh(bodyGeo,bodyMat);body.scale.set(.004,.024,.004);group.add(body);group.scale.setScalar(j? .65:.9);root.add(group);return {group,wings};
 });
 const COUNT=1300,pos=new Float32Array(COUNT*3),colors=new Float32Array(COUNT*3),sizes=new Float32Array(COUNT),alpha=new Float32Array(COUNT);
 const geo=keep(new THREE.BufferGeometry());for(const [name,array,size] of [['position',pos,3],['aColor',colors,3],['aSize',sizes,1],['aAlpha',alpha,1]])geo.setAttribute(name,new THREE.BufferAttribute(array,size).setUsage(THREE.DynamicDrawUsage));
 const mat=keep(new THREE.ShaderMaterial({transparent:true,depthWrite:false,depthTest:true,blending:THREE.AdditiveBlending,uniforms:{uPixelScale:{value:1}},vertexShader:`attribute vec3 aColor;attribute float aSize;attribute float aAlpha;varying vec3 vColor;varying float vAlpha;uniform float uPixelScale;void main(){vColor=aColor;vAlpha=aAlpha;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(aSize*uPixelScale*7./-p.z,1.,22.);}`,fragmentShader:`varying vec3 vColor;varying float vAlpha;void main(){vec2 uv=gl_PointCoord-.5;float r=length(uv);float glow=exp(-r*r*23.)*.22;float core=exp(-r*r*180.);float a=(glow+core)*vAlpha;if(a<.008)discard;gl_FragColor=vec4(vColor,a);}`}));
 const dust=new THREE.Points(geo,mat);dust.frustumCulled=false;root.add(dust);
 // Actual curled leaf silhouettes catch the lamplight among the finer motes.
 const leafShape=new THREE.Shape();leafShape.moveTo(0,-.018);leafShape.bezierCurveTo(-.016,-.004,-.013,.015,.004,.025);leafShape.bezierCurveTo(.014,.005,.015,-.010,0,-.018);
 const leafGeo=keep(new THREE.ShapeGeometry(leafShape,6));const leafVertices=leafGeo.attributes.position;
 for(let i=0;i<leafVertices.count;i++)leafVertices.setZ(i,Math.sin(leafVertices.getY(i)*65)*.004+Math.abs(leafVertices.getX(i))*.25);leafGeo.computeVertexNormals();
 const leafMat=keep(new THREE.MeshStandardMaterial({color:'#c3a569',metalness:.58,roughness:.48,emissive:'#c18f3b',emissiveIntensity:.24,side:THREE.DoubleSide}));
 const leaves=new THREE.InstancedMesh(leafGeo,leafMat,400);leaves.instanceMatrix.setUsage(THREE.DynamicDrawUsage);leaves.frustumCulled=false;root.add(leaves);const leafPose=new THREE.Object3D();
 // A few thin interrupted traces follow the moths; never a circular HUD.
 const trails=moths.map(()=>{const g=keep(new THREE.BufferGeometry());g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(60*3),3));const m=keep(new THREE.LineBasicMaterial({color:'#e5bb72',transparent:true,opacity:0,depthWrite:false}));const line=new THREE.Line(g,m);root.add(line);return line;});
 root.traverse(o=>o.layers.set(2));
 const aura=document.createElement('div');aura.className='library-enchantment-aura';aura.setAttribute('aria-hidden','true');host.append(aura);
 const veins=document.createElementNS('http://www.w3.org/2000/svg','svg');veins.setAttribute('viewBox','0 0 1536 1024');veins.setAttribute('aria-hidden','true');veins.classList.add('library-awakened-carving');
 veins.innerHTML='<defs><filter id="carving-light"><feGaussianBlur stdDeviation="1.1"/></filter></defs><g fill="none" stroke="#e1bd77" stroke-linecap="round"><path pathLength="1" d="M1102 398 C1081 328 1070 261 1034 219 C1001 172 945 127 880 106 C780 67 677 83 586 116 C477 155 419 222 392 290"/><path pathLength="1" d="M1085 352 C1125 296 1137 246 1108 183 M1099 315 Q1140 305 1151 276 M1118 266 Q1089 237 1086 214"/><path pathLength="1" d="M880 106 Q907 77 900 45 M907 119 Q948 106 953 80 M705 89 Q675 57 645 65 M587 116 Q556 96 549 74"/></g>';
 host.append(veins);
 let entries=[],time=0,active=false,arrivalIds=[],departureIds=[];
 const source=new THREE.Vector3(.90,1.33,.12);
 function mothPosition(t,j){
  const p=clamp01((t-.05-j*.19)/2.9),x=mix(.9,-.92,p)+Math.sin(p*Math.PI*2+j*.4)*.22,y=1.34+Math.sin(p*Math.PI*2.1+j*.2)*.42+Math.sin(p*Math.PI)*.13;
  return new THREE.Vector3(x,y,.38+Math.sin(p*Math.PI)*.25);
 }
 function restore(b){b.spell.dissolve.value=0;b.spell.warmth.value=0;b.group.visible=true;b.group.rotation.set(0,Math.PI/2,0);b.group.scale.setScalar(1);b.hinge.rotation.y=0;b.gold.emissiveIntensity=.06;if(b.shadow){b.shadow.style.opacity='';b.shadow.style.filter='';}}
 function start(from,dest){
  const old=new Map(from.map(b=>[b.project.id,b])),next=new Map(dest.map(d=>[d.book.project.id,d]));entries=[];time=0;active=true;arrivalIds=[];departureIds=[];
  for(const b of from){const d=next.get(b.project.id);entries.push({book:b,from:b.base.clone(),to:d?.position.clone()||b.base.clone(),kind:d?'keep':'leave',seed:entries.length});if(!d)departureIds.push(b.project.id);}
  for(const d of dest)if(!old.has(d.book.project.id)){const b=d.book;restore(b);b.group.position.copy(d.position);stage.add(b.group);entries.push({book:b,from:d.position.clone(),to:d.position.clone(),kind:'arrive',seed:entries.length});arrivalIds.push(b.project.id);b.spell.dissolve.value=1;b.group.visible=false;}
  for(const e of entries)if(e.kind!=='arrive')restore(e.book);
  root.visible=true;host.classList.add('library-is-enchanted');update(0);
 }
 function update(t){
  if(!active)return;time=t;const envelope=smooth(t/.55)*(1-smooth((t-3.15)/.75));let n=0,leafCount=0;
  const emit=(x,y,z,size,a,seed)=>{if(n>=COUNT)return;pos[n*3]=x;pos[n*3+1]=y;pos[n*3+2]=z;sizes[n]=size;alpha[n]=a;colors[n*3]=1;colors[n*3+1]=.58+noise(seed)*.25;colors[n*3+2]=.19+noise(seed+2)*.23;n++;};
  for(const e of entries){
   const b=e.book,s=e.seed,delay=noise(s+1)*.18,t0=t-delay;
   const lift=smooth((t0-.22)/.60),land=smooth((t0-2.65)/.80),flight=lift*(1-land),travel=smooth((t0-1.48)/1.32);
   b.group.position.lerpVectors(e.from,e.to,travel);
   b.group.position.x+=(b.group.position.x+.155)*.14*flight;
   b.group.position.y+=flight*(.105+noise(s+5)*.055)+Math.sin(t*2.7+s)*.012*flight;
   b.group.position.z+=flight*(.33+(e.to.y>e.from.y+.2?.30:0)+noise(s+8)*.035);
   // Covers face slightly toward the visitor; tilt begins only after extraction.
   b.group.rotation.set(Math.sin(s*1.8)*.025*flight,Math.PI/2+Math.sin(s*2.1)*.025*flight,Math.sin(s*2.9)*.025*flight);
   b.hinge.rotation.y=-.015*flight;
   b.spell.warmth.value=flight*.8;b.gold.emissiveIntensity=.06+flight*.14;
   let dissolve=0;
   if(e.kind==='leave'){dissolve=smooth((t0-.68)/.83);b.group.position.y+=dissolve*.07;b.group.visible=dissolve<.999;}
   if(e.kind==='arrive'){dissolve=1-smooth((t0-1.75)/.95);b.group.visible=dissolve<.999;}
   b.spell.dissolve.value=dissolve;b.group.getWorldPosition(b.spell.origin.value);
   if(b.shadow){b.shadow.style.opacity=String((1-flight*.86)*(1-dissolve));b.shadow.style.filter=`blur(${flight*3}px)`;b.shadow.style.left=`${(mix(e.from.x,e.to.x,travel)*400+768)/1536*100}%`;b.shadow.style.top=`${(1000-(mix(e.from.y,e.to.y,travel)-.245)*400)/1024*100}%`;}
   for(let k=0;k<36;k++){
    const r=s*87+k,age=e.kind==='arrive'?clamp01((2.68-t0+noise(r)*.2)/1.35):clamp01((t0-.72-noise(r)*.28)/1.75);
    const activeDust=e.kind==='keep'?flight*.24:Math.sin(age*Math.PI)*.85;
    if(activeDust<.001)continue;
    const spiral=age*4.2+noise(r)*6.28,spread=age*(.08+noise(r+8)*.18);
    const edgeY=e.kind==='keep'?(noise(r+3)-.5)*.46:.245-dissolve*.49+(noise(r+3)-.5)*.05;
    const px=b.group.position.x+(noise(r)-.5)*.10+Math.cos(spiral)*spread,py=b.group.position.y+edgeY+age*(.18+noise(r+4)*.30),pz=b.group.position.z+.05+noise(r+5)*.18+Math.sin(spiral)*spread*.35;
    emit(px,py,pz,2+noise(r+2)*5,activeDust*envelope,r);
    if(e.kind!=='keep'&&k%4===0&&leafCount<400){leafPose.position.set(px,py,pz);leafPose.rotation.set(t*2.1+noise(r)*6,Math.sin(t*3+r)*.9,spiral);leafPose.scale.setScalar((.45+noise(r+8)*.6)*Math.sin(age*Math.PI)*envelope);leafPose.updateMatrix();leaves.setMatrixAt(leafCount++,leafPose.matrix);}
   }
  }
  moths.forEach((m,j)=>{
   const p=mothPosition(t,j),fade=smooth((t-j*.12)/.4)*(1-smooth((t-2.9-j*.12)/.65));m.group.visible=fade>.01;m.group.position.copy(p);m.group.rotation.z=Math.sin(t*3+j)*.16;m.group.rotation.y=Math.sin(t*2+j)*.26;
   for(let side=0;side<2;side++)m.wings[side].rotation.y=(side?1:-1)*(.25+Math.sin(t*19+j*2)*.72);
   m.group.scale.setScalar((j?.55:.8)*Math.min(1,fade*2));
   const line=trails[j],v=line.geometry.attributes.position.array;
   for(let k=0;k<60;k++){const back=k/59*.22,q=mothPosition(Math.max(0,t-back),j);v[k*3]=q.x;v[k*3+1]=q.y;v[k*3+2]=q.z;}line.geometry.attributes.position.needsUpdate=true;line.material.opacity=fade*.25;
   for(let k=0;k<70;k++){const age=noise(k+j*71),q=mothPosition(Math.max(0,t-age*.55),j);emit(q.x+(noise(k+32)-.5)*.035,q.y+(noise(k+16)-.5)*.035-age*.04,q.z+(noise(k+4)-.5)*.04,1.2+noise(k+12)*4,fade*(1-age)*.55,k);}
  });
  // Floating flecks make the light breathe around the actual carved arch.
  for(let k=0;k<90;k++){const a=noise(k+200)*Math.PI*2;emit(-.15+Math.cos(a)*(.58+noise(k+54)*.35),1.56+Math.sin(a)*.55+t*.014,.12+noise(k+33)*.25,1+noise(k)*3.5,envelope*.25*(.4+.6*Math.sin(t*1.8+k)**2),k);}
  leaves.count=leafCount;leaves.instanceMatrix.needsUpdate=true;alpha.fill(0,n);geo.setDrawRange(0,n);for(const a of Object.values(geo.attributes))a.needsUpdate=true;
  mat.uniforms.uPixelScale.value=Math.min(devicePixelRatio,2)*host.clientWidth/1536;
  const lead=mothPosition(t,0);light.position.copy(lead);light.intensity=envelope*.025;
  aura.style.opacity=String(envelope*.42);aura.style.setProperty('--spell-x',`${((lead.x*400+768)/1536)*100}%`);aura.style.setProperty('--spell-y',`${((1000-lead.y*400)/1024)*100}%`);
  veins.style.opacity=String(envelope*.36);veins.style.setProperty('--carving-trace',String(1-smooth(t/2.2)));
 }
 function finish(){for(const e of entries){restore(e.book);e.book.group.position.copy(e.to);if(e.kind==='leave')stage.remove(e.book.group);}entries=[];active=false;root.visible=false;host.classList.remove('library-is-enchanted');aura.style.opacity='0';veins.style.opacity='0';}
 return {start,update,finish,prepare(renderer,camera){root.visible=true;renderer.compile(stage,camera);root.visible=false;},get state(){return {time,active,arrivals:arrivalIds,departures:departureIds,levitating:entries.filter(e=>e.book.group.visible&&Math.abs(e.book.group.position.z-e.from.z)>.1).length,leaves:leaves.count,dissolving:entries.filter(e=>e.book.spell.dissolve.value>0&&e.book.spell.dissolve.value<1).length};},dispose(){finish();leaves.dispose();root.removeFromParent();resources.forEach(r=>r.dispose());aura.remove();veins.remove();}};
}
