import * as THREE from 'three';
import {constrainTip,curlPositions,liftedHeight,makeFold} from './desk-page-curl.js';

import {pages as faces,actions,printDesk} from './desk-ink.js';
const base = new URL('./assets/desk-book/', import.meta.url);

export async function preloadDeskBook() {
  const names = ['left-vellum','right-vellum','ash','bearing'];
  const [surface, images] = await Promise.all([
    fetch(new URL('surface.json',base)).then(response => {
      if (!response.ok) throw new Error('Desk book surface unavailable');
      return response.json();
    }),
    Promise.all(names.map(name => new THREE.TextureLoader().loadAsync(new URL(name+'.webp',base).href)))
  ]);
  return {surface, images, names};
}

export function installDeskBook(gltf, camera, renderer, navigate, {surface, images, names}) {
  // GLTFLoader sanitizes punctuation in object names. Resolve the original node.
  let binding;
  gltf.scene.traverse(object => {
    const index = gltf.parser.associations.get(object)?.nodes;
    if (object.isMesh && gltf.parser.json.nodes[index]?.name === 'Mesh_0.001') binding = object;
  });
  if (!binding) throw new Error('Desk book geometry unavailable');
  // The original paper/cover atlas also carries a metallic material. Isolate
  // this mesh so the desk can be matte without changing the room's brass.
  const originalMaterials=Array.isArray(binding.material)?binding.material:[binding.material];
  const deskMaterials=originalMaterials.map(original=>{
    const material=original.clone();material.roughness=1;material.roughnessMap=null;
    material.metalness=0;material.metalnessMap=null;material.envMapIntensity=0;
    if('clearcoat' in material)material.clearcoat=0;
    return material;
  });
  binding.material=Array.isArray(binding.material)?deskMaterials:deskMaterials[0];
  const maps = Object.fromEntries(names.map((name,i) => [name,images[i]]));
  for (const map of images) {
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = Math.min(8,renderer.capabilities.getMaxAnisotropy());
  }

  printDesk(maps,images[0].anisotropy);
  // The full-resolution illustrations are now painted into the ink canvases.
  delete maps.ash;
  delete maps.bearing;
  const rest = {left:new Float32Array(surface.left),right:new Float32Array(surface.right)};
  const {columns,rows} = surface;
  const group = new THREE.Group();
  binding.add(group);
  const clearInk=new THREE.DataTexture(new Uint8Array([0,0,0,0]),1,1);
  clearInk.needsUpdate=true;
  function makeLeaf(side, moving) {
    const geometry = new THREE.BufferGeometry();
    const indices = [], coords = [];
    for (let j=0;j<rows;j++) {
      for (let i=0;i<columns;i++) {
        const u=i/(columns-1);
        coords.push(side==='right'?u:1-u,j/(rows-1));
        if (i===columns-1 || j===rows-1) continue;
        const a=j*columns+i,b=a+1,c=a+columns,d=c+1;
        if (side==='right') indices.push(a,b,d,a,d,c);
        else indices.push(a,d,b,a,c,d);
      }
    }
    const positions = new THREE.BufferAttribute(rest[side].slice(),3);
    if (moving) positions.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position',positions);
    geometry.setAttribute('contactBlend',new THREE.BufferAttribute(new Float32Array(columns*rows),1).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(coords,2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({
      roughness:.94, metalness:0, transparent:true, depthWrite:moving,
      map:clearInk,
      polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1
    });
    const nextInk={value:clearInk};
    material.onBeforeCompile=shader=>{
      shader.vertexShader='attribute float contactBlend; varying float vContactBlend;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvContactBlend=contactBlend;');
      shader.fragmentShader='varying float vContactBlend;\n'+shader.fragmentShader;
      if (moving) {
        // Fully flat fragments must not write depth over the original page or its shadow.
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
          if(vContactBlend<=0.0001) discard;
          diffuseColor.a*=vContactBlend;`);
      } else {
        shader.uniforms.nextInk=nextInk;
        shader.fragmentShader='uniform sampler2D nextInk;\n'+shader.fragmentShader;
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
          vec4 firstInk=texture2D(map,vMapUv), secondInk=texture2D(nextInk,vMapUv);
          float coverage=mix(firstInk.a,secondInk.a,vContactBlend);
          vec3 pigment=mix(firstInk.rgb*firstInk.a,secondInk.rgb*secondInk.a,vContactBlend);
          diffuseColor*=vec4(pigment/max(coverage,0.00001),coverage);`);
      }
    };
    material.customProgramCacheKey=()=>moving?'desk-lifted-surface':'desk-resting-ink';
    const mesh = new THREE.Mesh(geometry,material);
    mesh.userData.nextInk=nextInk;
    mesh.renderOrder=moving?3:1;
    mesh.frustumCulled=false;
    mesh.receiveShadow=true;
    mesh.visible=false;
    group.add(mesh);
    return mesh;
  }
  const still = {left:makeLeaf('left',false),right:makeLeaf('right',false)};
  // Each side has its own winding and UV orientation. Only the visible face
  // draws as it travels across the binding, so back-page text reads correctly.
  const moving = {left:makeLeaf('left',true),right:makeLeaf('right',true)};
  // Project a soft contact shadow onto the same curved page beds. The shadow
  // contracts at the gutter and widens again as the leaf approaches the paper.
  const shadowUniforms={direction:{value:1},foldLine:{value:new THREE.Vector4()}};
  const shade=new THREE.ShaderMaterial({
    uniforms:shadowUniforms,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
    vertexShader:`varying vec2 paperXY;
      void main(){paperXY=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`varying vec2 paperXY;
      uniform float direction; uniform vec4 foldLine;
      void main(){
        float radius=foldLine.w;
        vec2 normal=foldLine.xy;
        float distanceToFold=dot(paperXY,normal)-foldLine.z;
        vec2 unfolded=paperXY+normal*(3.14159*radius-2.*distanceToFold);
        float edge=min(min(unfolded.x*direction,.1148-unfolded.x*direction),min(unfolded.y-.012,.188-unfolded.y));
        float softness=.0007+.36*radius;
        float opacity=.25*smoothstep(-softness,softness,edge)*(1.-smoothstep(.4*radius,1.3*radius+.0001,distanceToFold))*smoothstep(0.,.009,radius);
        gl_FragColor=vec4(.082,.043,.015,opacity);
        #include <colorspace_fragment>
      }`
  });
  const shadows=Object.values(still).map(leaf=>{
    leaf.material.depthWrite=false;
    const shadow=new THREE.Mesh(leaf.geometry,shade);
    shadow.renderOrder=2;shadow.visible=false;group.add(shadow);return shadow;
  });
  const composites = new Map();
  function printedPaper(side,ink) {
    const paper=maps[side+'-vellum'];
    if (!ink) return paper;
    const key=side+ink;
    if (!composites.has(key)) {
      const canvas=document.createElement('canvas');
      canvas.width=768; canvas.height=1152;
      const ctx=canvas.getContext('2d');
      ctx.drawImage(paper.image,0,0,canvas.width,canvas.height);
      ctx.drawImage(maps[ink].image,0,0,canvas.width,canvas.height);
      const map=new THREE.CanvasTexture(canvas);
      map.colorSpace=THREE.SRGBColorSpace;
      map.anisotropy=paper.anisotropy;
      composites.set(key,map);
    }
    return composites.get(key);
  }
  function setInk(side,ink,revealed=ink) {
    const leaf=still[side];
    leaf.visible=Boolean(ink || revealed);
    leaf.material.map=maps[ink] || clearInk;
    leaf.userData.nextInk.value=maps[revealed] || clearInk;
  }

  // Keep the room's native parchment and gutter lighting at both contact
  // surfaces. Only lifted vertices transition to the opaque printed sheet.
  function updateContact(positions,progress) {
    const {source,destination}=turn;
    const first=rest[source], last=rest[destination];
    const sender=still[source].geometry.attributes.contactBlend;
    const receiver=still[destination].geometry.attributes.contactBlend;
    const front=moving[source].geometry.attributes.contactBlend;
    const back=moving[destination].geometry.attributes.contactBlend;
    const smooth=THREE.MathUtils.smoothstep;
    // At the hinge the two resting surfaces coincide. Turn direction decides
    // which ink is visible there as the leaf finishes crossing the binding.
    const departing=smooth(progress,.89,1), arriving=1-smooth(progress,0,.11);
    for (let i=0;i<front.count;i++) {
      const k=i*3, x=positions[k],y=positions[k+1],z=positions[k+2];
      const from=Math.hypot(x-first[k],y-first[k+1],z-first[k+2]);
      const to=Math.hypot(x-last[k],y-last[k+1],z-last[k+2]);
      // The small depth offsets used to avoid z-fighting are still contact.
      const fromWeight=Math.max(departing,smooth(from,.0004,.004));
      const toWeight=Math.max(arriving,smooth(to,.0004,.004));
      sender.array[i]=smooth(fromWeight,.42,.95);
      receiver.array[i]=1-smooth(toWeight,.42,.95);
      front.array[i]=back.array[i]=smooth(Math.min(fromWeight,toWeight),0,.42);
    }
    for (const attribute of [sender,receiver,front,back]) attribute.needsUpdate=true;
  }

  const overlay=document.getElementById('desk-navigation');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const touchLayout=matchMedia('(hover: none)');
  const gripLayer=document.createElement('div');
  gripLayer.className='desk-grips';
  gripLayer.hidden=true;
  gripLayer.innerHTML='<span class="desk-spread-status" role="status" aria-atomic="true"></span>';
  const status=gripLayer.querySelector('.desk-spread-status');

  document.body.append(gripLayer);

  const grips=[];
  const route=new URLSearchParams(location.search);
  let page=route.has('projects')||route.has('contact')?1:0, turn=null, hovered=null, focused=null;
  let learned=false, previewDelay=.25;
  const targets=actions.map(action=>{
    const el=document.createElement(action.href?'a':'button');
    if(action.href){el.href=action.href;el.target='_blank';el.rel='noopener noreferrer';}
    else {
      el.type='button';
      el.onclick=()=>{
        if(dialogOpen() || (turn && turn.mode!=='preview'))return;
        if(action.id==='next'||action.id==='back')flip(action.id==='next'?1:-1);
        else navigate(action.id);
      };
    }
    el.dataset.desk=action.id;el.setAttribute('aria-label',action.name);
    overlay.append(el);
    return {...action,el};
  });
  function flip(direction){
    if(gripLayer.hidden || dialogOpen())return;
    const grip=grips.find(g=>!g.topCorner && g.direction===direction);
    const hold=begin(grip,'held');
    if(hold){hold.keyboard=true;releaseGrip(true);}
  }
  document.addEventListener('keydown',e=>{
    if(gripLayer.hidden || dialogOpen() || e.defaultPrevented || e.repeat || e.altKey || e.ctrlKey || e.metaKey)return;
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'||(e.key==='Escape' && page)){
      e.preventDefault();flip(e.key==='ArrowRight'?1:-1);
    }
  });
  function controls() {
    const busy=Boolean(turn && turn.mode!=='preview');
    const description=faces[page].title+', spread '+(page+1)+' of '+faces.length;
    if (status.textContent!==description) status.textContent=description;
    overlay.inert=busy;
    for(const a of targets)a.el.hidden=busy || page!==a.page;
    for (const grip of grips) {
      const available=page+grip.direction>=0 && page+grip.direction<faces.length;
      grip.element.hidden=busy?turn.grip!==grip:!available;
    }
  }
  function settle(commit) {
    const finished=turn;
    if (commit) { page=finished.to; learned=true; }
    if (finished.mode!=='preview') previewDelay=.65;
    turn=null;

    moving.left.visible=false; moving.right.visible=false;
    for (const shadow of shadows) shadow.visible=false;
    setInk('left',faces[page].left); setInk('right',faces[page].right);
    positionGrip(finished.grip);
    controls();
    if(finished.keyboard && !gripLayer.hidden)focusPage();
  }
  function begin(grip,mode) {
    const direction=grip.direction, to=page+direction;
    if (gripLayer.hidden || to<0 || to>=faces.length) return;
    if (turn?.mode==='preview') {
      if (turn.grip===grip) {
        turn.mode=mode;
        controls();
        return turn;
      }
      settle(false);
    }
    if (turn) return;
    const source=direction===1?'right':'left', destination=direction===1?'left':'right';
    turn={to,source,destination,direction,grip,mode,elapsed:0,
      tip:new THREE.Vector2(grip.corner.x,grip.corner.y)};
    setInk(source,faces[page][source],faces[to][source]);
    setInk(destination,faces[page][destination],faces[to][destination]);
    const front=moving[source],rear=moving[destination];
    front.material.map=printedPaper(source,faces[page][source]);
    rear.material.map=printedPaper(destination,faces[to][destination]);
    front.material.needsUpdate=rear.material.needsUpdate=true;
    front.visible=rear.visible=true;
    for (const shadow of shadows) shadow.visible=true;
    controls();
    displayCurl();
    return turn;
  }
  function syncGeometry(front,reverse) {
    reverse.attributes.position.array.set(front.attributes.position.array);
    for (const geometry of [front,reverse]) {
      geometry.attributes.position.needsUpdate=true;
      geometry.computeVertexNormals();
    }
  }
  function dialogOpen() {
    return Boolean(document.querySelector('#guestbook-modal.open, [aria-modal="true"]:not([hidden]), #admin-log-modal.open, #admin-login-modal.open'));
  }
  const cornerProjection=new THREE.Vector3();
  const pointerRay=new THREE.Raycaster();
  const localRay=new THREE.Ray();
  const pointerNdc=new THREE.Vector2();
  const inverseBinding=new THREE.Matrix4();
  const widthOfLeaf=Math.abs(rest.right[3*(columns-1)]);
  // Average support height gives both covers the same reference plane in air.
  let freePlane=0;
  for (const side of [rest.left,rest.right]) {
    for (let i=2;i<side.length;i+=3) freePlane+=side[i];
  }
  freePlane/=2*columns*rows;
  const lerp=THREE.MathUtils.lerp;

  function displayCurl() {
    const {grip,tip,source,destination,direction}=turn;
    const fold=makeFold(grip.corner,tip,direction,grip.low,grip.high);
    const front=moving[source].geometry;
    const positions=front.attributes.position.array;
    curlPositions(positions,rest[source],fold,rest,columns,rows,widthOfLeaf,freePlane);
    // The silhouettes of the two handmade pages differ slightly. Seat the
    // returning sheet on the measured destination before hiding its geometry.
    const seat=THREE.MathUtils.smoothstep(fold.progress,.94,1);
    if (seat>0) {
      for (let k=0;k<positions.length;k++) positions[k]=lerp(positions[k],rest[destination][k],seat);
    }
    updateContact(positions,fold.progress);
    syncGeometry(front,moving[destination].geometry);
    shadowUniforms.direction.value=direction;
    shadowUniforms.foldLine.value.set(fold.nx,fold.ny,fold.crease,fold.radius);
    turn.progress=fold.progress;
  }

  function moveGrip(event) {
    if (turn?.mode!=='held' || event.pointerId!==turn.pointerId) return;
    const {grip,tip,offset}=turn;
    const x=event.clientX+offset.x, y=event.clientY+offset.y;
    pointerNdc.set(x/innerWidth*2-1,1-y/innerHeight*2);
    pointerRay.setFromCamera(pointerNdc,camera);
    localRay.copy(pointerRay.ray).applyMatrix4(inverseBinding.copy(binding.matrixWorld).invert());
    if (Math.abs(localRay.direction.z)<1e-6) return;
    // The picked point is above the desk as the page curls. Intersect the
    // pointer ray at that changing height so the corner stays under the finger.
    let z=grip.corner.z;
    for (let i=0;i<4;i++) {
      const along=(z-localRay.origin.z)/localRay.direction.z;
      tip.set(localRay.origin.x+along*localRay.direction.x,localRay.origin.y+along*localRay.direction.y);
      tip.x=grip.direction*Math.min(grip.direction*tip.x,widthOfLeaf);
      constrainTip(tip,grip.corner,grip.low,grip.high);
      const fold=makeFold(grip.corner,tip,grip.direction,grip.low,grip.high);
      z=liftedHeight(tip.x,tip.y,2*fold.radius,rest,columns,rows,widthOfLeaf,freePlane);
    }
    displayCurl();
  }

  function releaseGrip(commit) {
    if (turn?.mode!=='held') return;
    const {grip,pointerId,tip}=turn;
    turn.mode='release'; turn.commit=commit; turn.elapsed=0;
    turn.from=tip.clone();
    const target=commit?grip.opposite:grip.corner;
    turn.end=new THREE.Vector2(target.x,target.y);
    turn.duration=.19+.62*Math.min(1,turn.end.distanceTo(tip)/(2*widthOfLeaf));
    document.documentElement.classList.remove('desk-grabbing');
    if (pointerId!=null && grip.element.hasPointerCapture(pointerId)) grip.element.releasePointerCapture(pointerId);
    if (reduced.matches) settle(commit);
  }
  function startGrip(event,grip) {
    if ((turn && turn.mode!=='preview') || !event.isPrimary || event.button!==0 || dialogOpen()) return;
    event.preventDefault(); event.stopPropagation();
    const hold=begin(grip,'held');
    if (!hold) return;
    hovered=null;
    hold.pointerId=event.pointerId;hold.startX=event.clientX;hold.startY=event.clientY;
    // Pick up the rendered tip exactly where the preview left it.
    projectTip(grip);
    hold.offset=new THREE.Vector2((cornerProjection.x+1)*innerWidth/2-event.clientX,
      (1-cornerProjection.y)*innerHeight/2-event.clientY);
    grip.element.setPointerCapture(event.pointerId);
    document.documentElement.classList.add('desk-grabbing');
    displayCurl();
  }

  for (const direction of [-1,1]) {
    const side=direction===1?'right':'left', other=direction===1?'left':'right';
    for (const topCorner of [false,true]) {
      const row=topCorner?rows-1:0, index=3*(row*columns+columns-1);
      const element=document.createElement(topCorner?'div':'button');
      element.className='desk-grip';
      element.dataset.corner=(topCorner?'top-':'bottom-')+side;
      if (topCorner) element.setAttribute('aria-hidden','true');
      else {
        element.type='button';
        element.setAttribute('aria-label',direction===1?'Turn the page forward':'Turn the page back');
      }
      const grip={direction,element,topCorner,index,corner:new THREE.Vector3().fromArray(rest[side],index),
        opposite:new THREE.Vector3().fromArray(rest[other],index),
        low:rest[side][1],high:rest[side][3*(rows-1)*columns+1]};
      grips.push(grip); gripLayer.append(element);
      element.addEventListener('pointerenter',event=>{
        if (event.pointerType!=='touch' && !event.buttons) hovered=grip;
      });
      element.addEventListener('pointerleave',()=>{ if (hovered===grip) hovered=null; });
      if (!topCorner) {
        element.addEventListener('focus',()=>{ focused=grip; });
        element.addEventListener('blur',()=>{ if (focused===grip) focused=null; });
        // The printed labels are the primary keyboard controls.
        element.tabIndex=-1;
        element.addEventListener('click',event=>{
          if (event.detail!==0 || dialogOpen()) return;
          const active=begin(grip,'held');
          if (active) { active.keyboard=true; releaseGrip(true); }
        });
      }
      element.addEventListener('pointerdown',event=>startGrip(event,grip));
      element.addEventListener('pointermove',moveGrip);
      element.addEventListener('pointerup',event=>{
        if (turn?.mode!=='held' || turn.pointerId!==event.pointerId) return;
        moveGrip(event);
        const tap=Math.hypot(event.clientX-turn.startX,event.clientY-turn.startY)<8;
        releaseGrip(tap || turn.progress>=.5);
      });
      for (const type of ['pointercancel','lostpointercapture']) {
        element.addEventListener(type,event=>{
          if (turn?.pointerId===event.pointerId) releaseGrip(false);
        });
      }
      element.addEventListener('contextmenu',event=>event.preventDefault());
    }
  }
  window.addEventListener('blur',()=>releaseGrip(false));
  window.addEventListener('resize',()=>releaseGrip(false));
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden) releaseGrip(false);
  });
  const firstCorner=grips.find(grip=>grip.direction===1 && !grip.topCorner);
  const returnCorner=grips.find(grip=>grip.direction===-1 && !grip.topCorner);
  function projectTip(grip) {
    cornerProjection.fromArray(moving[turn.source].geometry.attributes.position.array,grip.index)
      .applyMatrix4(binding.matrixWorld).project(camera);
  }
  function positionGrip(grip) {
    // Keep both the resting corner and its lifted tip inside one hit target.
    // A stationary pointer can then pick up the preview without chasing it.
    let dx=0,dy=0;
    if (turn?.mode==='preview' && turn.grip===grip) {
      projectTip(grip);
      dx=(cornerProjection.x+1)*innerWidth/2-grip.x;
      dy=(1-cornerProjection.y)*innerHeight/2-grip.y;
    }
    const style=grip.element.style;
    style.left=grip.x+dx/2+'px'; style.top=grip.y+dy/2+'px';
    style.width=52+Math.abs(dx)+'px'; style.height=52+Math.abs(dy)+'px';
  }
  function updatePreview(delta,stowing=false) {
    const indicated=hovered && !hovered.element.hidden?hovered:focused;
    const active=indicated && !indicated.element.hidden?indicated:null;
    const resting=page===faces.length-1?returnCorner:firstCorner;
    const wanted=!stowing && (active || ((!learned || touchLayout.matches)?resting:null));
    if (!turn) {
      if (!wanted || dialogOpen()) return;
      previewDelay-=delta;
      if (previewDelay>0) return;
      begin(wanted,'preview');
      turn.amount=0;
    }
    const {grip}=turn;
    const goal=wanted===grip && !dialogOpen()?(active || !learned?1:.68):0;
    if (turn.amount===goal) return;
    const step=delta/.40;
    turn.amount=reduced.matches?goal:turn.amount+THREE.MathUtils.clamp(goal-turn.amount,-step,step);
    if (!turn.amount) { settle(false); return; }
    const lift=THREE.MathUtils.smoothstep(turn.amount,0,1)*widthOfLeaf;
    turn.tip.set(grip.corner.x-grip.direction*.22*lift,grip.corner.y+(grip.topCorner?-1:1)*.16*lift);
    constrainTip(turn.tip,grip.corner,grip.low,grip.high);
    displayCurl();
    positionGrip(grip);
  }

  function focusPage(id){
    const target=targets.find(a=>!a.el.hidden && a.id===id)||targets.find(a=>!a.el.hidden);
    target?.el.focus({preventScroll:true});
  }
  // Sample the measured Blender leaf, keeping the HTML hit area registered
  // with the printed artwork under resize and perspective changes.
  function projectPoint(side,x,y){
    // Interpolate within the same triangles as makeLeaf. Snapping to the
    // nearest vertex made adjacent links overlap on small screens.
    const u=(side==='right'?x/800:1-x/800)*(columns-1);
    const row=(1-y/1200)*(rows-1);
    const i=Math.min(Math.floor(u),columns-2), j=Math.min(Math.floor(row),rows-2);
    const dx=u-i, dy=row-j, start=j*columns+i;
    const point=offset=>new THREE.Vector3().fromArray(rest[side],3*(start+offset));
    const v=point(0).multiplyScalar(1-Math.max(dx,dy))
      .addScaledVector(point(dx>dy?1:columns),Math.abs(dx-dy))
      .addScaledVector(point(columns+1),Math.min(dx,dy))
      .applyMatrix4(binding.matrixWorld).project(camera);
    return [(v.x+1)*innerWidth/2,(1-v.y)*innerHeight/2];
  }
  function positionActions(){
    for(const {side,page,x,y,w,h,el} of targets){
      const [l]=projectPoint(side,x,y+h/2),[r]=projectPoint(side,x+w,y+h/2);
      let [,t]=projectPoint(side,x+w/2,y),[,b]=projectPoint(side,x+w/2,y+h);
      // Share a boundary between neighboring links. Only expand into blank
      // paper so a larger touch target cannot steal the next row's taps.
      if (touchLayout.matches && b-t<44) {
        const samePage=a=>a.side===side && a.page===page;
        const above=targets.some(a=>samePage(a) && a.y+a.h===y);
        const below=targets.some(a=>samePage(a) && a.y===y+h);
        const extra=44-(b-t);
        if (!above) t-=below?extra:extra/2;
        if (!below) b+=above?extra:extra/2;
      }
      const top=Math.round(t);
      Object.assign(el.style,{left:l+'px',top:top+'px',width:(r-l)+'px',height:(Math.round(b)-top)+'px'});
    }
  }
  setInk('left',faces[page].left);setInk('right',faces[page].right);
  let restoreFocus=null;
  controls();
  function update(delta,atDesk) {
    if (gripLayer.hidden===atDesk) {
      gripLayer.hidden=overlay.hidden=!atDesk;
      if(atDesk){
        camera.updateMatrixWorld();positionActions();
        if(restoreFocus || document.body===document.activeElement)focusPage(restoreFocus);
        restoreFocus=null;
      }
    }
    if (!atDesk) {
      hovered=null;
      if (turn?.mode==='held') releaseGrip(false);
      if (turn?.mode==='preview') updatePreview(delta,true);
      else if (turn) settle(Boolean(turn.commit));
      return;
    }
    for (const grip of grips) {
      cornerProjection.copy(grip.corner).applyMatrix4(binding.matrixWorld).project(camera);
      const x=(cornerProjection.x+1)*innerWidth/2, y=(1-cornerProjection.y)*innerHeight/2;
      if (grip.x===x && grip.y===y) continue;
      grip.x=x; grip.y=y;
      positionGrip(grip);
      if(grip===firstCorner)positionActions();
    }
    if (!turn || turn.mode==='preview') { updatePreview(delta); return; }
    if (turn.mode==='held') return;
    turn.elapsed+=Math.min(delta,.08);
    const t=Math.min(1,turn.elapsed/turn.duration);
    if (t===1 || reduced.matches) { settle(turn.commit); return; }
    const ease=t*t*(3-2*t);
    turn.tip.set(lerp(turn.from.x,turn.end.x,ease),lerp(turn.from.y,turn.end.y,ease));
    constrainTip(turn.tip,turn.grip.corner,turn.grip.low,turn.grip.high);
    displayCurl();
  };
  update.restore=id=>{restoreFocus=id;};
  update.isTurning=()=>!!turn;
  return update;
}
