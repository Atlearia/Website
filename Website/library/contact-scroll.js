import * as T from 'three';
import {sceneUrl,textures} from '../scene-assets.mjs';
import {smooth,clamp01} from '../project-motion.mjs';
import {consolidate} from '../project-geometry.js';
import {createWritingQuill} from './writing-quill.js';
import {engrave} from './engraved-control.js';
import {letterpress} from './contact-ink.js';
import {correspondencePose} from './contact-camera.mjs';

const vec=(...a)=>new T.Vector3(...a);

// The room renderer uses baked lighting. A close contact shadow under each
// fitting keeps the relief legible as the camera travels past it.
function penumbra(parent,width,height,x,y,z,opacity,ground=false){
  const shade=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{amount:{value:opacity}},
    vertexShader:`varying vec2 coord;
      void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 coord;uniform float amount;
      void main(){
        vec2 e=smoothstep(vec2(0.),vec2(.15),.5-abs(coord-.5));
        gl_FragColor=vec4(.009,.004,.001,e.x*e.y*amount);
      }`
  });
  const shadow=new T.Mesh(new T.PlaneGeometry(width,height),shade);
  if(ground)shadow.rotation.x=-Math.PI/2;
  shadow.position.set(x,y,z);
  parent.add(shadow);
  return shadow;
}

export function preloadStandTextures(){
  const loader=new T.TextureLoader();
  // A missing surface finish must not remove the whole contact interaction.
  return Promise.all([textures.brass,textures.normal].map(async file=>{
    try{return await loader.loadAsync(sceneUrl(file));}
    catch(error){console.warn('Contact texture unavailable',file,error);return null;}
  }));
}
function prepareStand(gltf,[patina,normal],environment,atlas){
  if(patina)patina.colorSpace=T.SRGBColorSpace;
  for(const t of [patina,normal])if(t){
    t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;
  }
  const asset=gltf.scene;
  const find=name=>{
    const child=asset.getObjectByName(T.PropertyBinding.sanitizeNodeName(name));
    if(!child)throw Error('Missing Blender part '+name);
    return child;
  };
  const stand=find('ARM-Correspondence'),box=find('ARM-Letter box'),letter=find('ACT-Sealed letter');
  const sheet=find('GEO-Unfurling engraved parchment'),axis=find('REF-Scroll centre');
  const frame=find('ARM-Reading frame'),well=find('ARM-Inkwell'),quill=find('ACT-Quill');
  // Keep the pivot of the envelope separate from the plate. Batch only
  // decorations which move together, including each animated axle's fittings.
  const plate=find('ARM-Return plate');
  const pivots=[stand,box,letter,frame,well,quill,plate].map(o=>({name:o.name+'.position'}));
  // Painted feather vanes use Blender's vertex colours, unlike the joinery.
  asset.traverse(o=>{if(o.geometry?.attributes.color)pivots.push({name:o.name+'.position'});});
  consolidate(asset,[...gltf.animations,{tracks:pivots}]);
  const materials=new Set();
  asset.traverse(o=>{if(o.isMesh)materials.add(o.material);});
  for(const m of materials){
    if(m.name==='Letter-ink'){m.envMap=environment;m.envMapIntensity=.52;}
    if(m.name==='Letter-barb')m.side=T.DoubleSide;
    if(m.metalness>.45){
      m.envMap=environment;m.envMapIntensity=.23;
      m.map=patina;m.normalMap=normal;m.normalScale.set(.42,.42);
      m.roughness=Math.max(m.roughness,.6);
      m.color.set(({ 'Letter-brass':'#967854','Letter-bronze':'#745136','Letter-gilding':'#dcb87c'})[m.name]);
    }
    if(['Letter-walnut','Letter-burr','Letter-velvet'].includes(m.name)){
      m.map=atlas;
      m.color.set(m.name==='Letter-velvet'?'#6a9489':'#ab9a8f');
      m.roughness=.81;
      m.bumpMap=atlas;m.bumpScale=.0003;
    }
    if(m.name==='Letter-cabochon')m.color.set('#124232');
    if(m.name==='Letter-silk')m.color.set('#c6a674');
    if(m.name==='Letter-fold')m.color.set('#ad8456');
    if(m.name==='Letter-wax')m.color.set('#6e190e');
  }
  letter.traverse(o=>{if(o.isMesh)o.material=o.material.clone();});
  const {map,hits,blank}=letterpress();
  // Fade the printed menu into blank stationery on this same curved mesh.
  const clearInk={value:0};
  sheet.material.onBeforeCompile=shader=>{
    shader.uniforms.clearInk=clearInk;
    shader.uniforms.stationery={value:blank};
    shader.fragmentShader='uniform sampler2D stationery;uniform float clearInk;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec4 paper=mix(texture2D(map,vMapUv),texture2D(stationery,vMapUv),clearInk);
        diffuseColor*=paper;
      `)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance*=paper.rgb;');
  };
  Object.assign(sheet.material,{
    map,emissiveMap:map,metalness:0,roughness:.96,emissiveIntensity:.08,
    color:new T.Color('#f8ebd9'),emissive:new T.Color('#ffe3b0')
  });
  penumbra(well,.17,.17,0,.01,0,.87,true);
  penumbra(stand,.82,.39,.002,.013,-.012,.57,true);
  penumbra(stand,.739,.275,0,.014,.006,.84,true);
  penumbra(box,.438,.388,.002,-.009,-.036,.76);
  const shade=penumbra(frame,.56,.395,.003,.209,.002,.87);
  const clip=gltf.animations[0],mixer=new T.AnimationMixer(asset);
  const action=mixer.clipAction(clip);
  action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;action.play();
  let last=-1;
  function sample(amount){
    if(amount===last)return;
    last=amount;
    action.paused=false;
    mixer.setTime(clip.duration*amount);
    // Reveal the printed portion as it emerges between the rollers.
    const span=sheet.scale.y;
    map.repeat.y=span;map.offset.y=(1-span)/2;
    shade.scale.y=span+.088;
  }
  sample(0);
  asset.traverse(o=>o.layers.set(2));
  asset.updateMatrixWorld(true);
  return {asset,plate,box,letter,axis,sheet,quill,hits,sample,clearInk};
}

export function createContact({stand,finish,camera,controls,root,reduced,onBack,environment,renderer,atlas,focusPass}){
  const {asset,plate,box,letter,axis,sheet,quill,hits,sample,clearInk}=prepareStand(stand,finish,environment,atlas);
  root.add(asset);
  const rest=letter.position.clone();
  let hover=0,wanted=false,pressed=false;
  const ui=document.createElement('section');ui.className='contact-scroll';ui.hidden=true;
  ui.setAttribute('aria-label','Contact');
  const links=document.createElement('div'),back=document.createElement('button');
  back.type='button';back.className='contact-back engraved-control';back.onclick=onBack;
  back.setAttribute('aria-keyshortcuts','Escape');
  ui.append(links,back);document.body.append(ui);
  const engraving=engrave({parent:plate,button:back,camera,at:[0,0,.001],width:.221,height:.04});
  engraving.inscribe('← Back to book');
  for(const hit of hits){
    const el=hit.el=document.createElement(hit.url?'a':'button');
    if(hit.url){
      el.href=hit.url;el.target='_blank';el.rel='noopener noreferrer';
    }else{
      el.type='button';el.onclick=()=>window.openGuestbook(true);
    }
    el.className='paper-link';el.setAttribute('aria-label',hit.label);
    links.append(el);
  }
  const write=links.querySelector('button');
  const touch=matchMedia('(pointer:coarse)');
  const modal=document.getElementById('guestbook-modal');
  const pen=createWritingQuill({quill,sheet,camera,modal,reduced});
  const form=modal.querySelector('.gb-modal-inner');
  const footer=form.querySelector('.gb-footer');
  let writingShift=0;
  // Mobile keyboards often cover part of the layout viewport without a
  // window resize. Keep the parchment and its editable overlay together.
  function fitLetter(event){
    if(!modal.matches('.open.on-scroll'))return;
    const viewport=window.visualViewport;
    const covered=viewport&&viewport.scale===1&&viewport.height<innerHeight-1;
    const height=covered?viewport.height:innerHeight;
    writingShift=covered?viewport.offsetTop+(height-innerHeight)/2:0;
    modal.toggleAttribute('data-keyboard',!!covered);
    modal.style.setProperty('--writing-height',height+'px');
    modal.style.setProperty('--writing-shift',writingShift+'px');
    const field=document.activeElement;
    if(!form.contains(field))return;
    // Scroll the form only. Panning the document would also move the canvas.
    const bounds=form.getBoundingClientRect(),box=field.getBoundingClientRect();
    const label=field.closest('label')?.getBoundingClientRect()||box;
    let bottom=box.bottom;
    if(field.tagName==='TEXTAREA'){
      // Prioritize the message and actions when landscape leaves only
      // a few lines of paper above the keyboard.
      const actions=footer.querySelector('button').getBoundingClientRect();
      const status=footer.getBoundingClientRect();
      if(status.bottom-box.top<=bounds.height)bottom=status.bottom;
      else if(actions.bottom-box.top<=bounds.height)bottom=actions.bottom;
    }
    const top=bottom-label.top<=bounds.height?label.top:box.top;
    if(top<bounds.top)form.scrollTop+=top-bounds.top;
    else if(bottom>bounds.bottom)form.scrollTop+=bottom-bounds.bottom;
    // Changing the line width can wrap the final line out of view even
    // though the native selection is still at the end of the draft.
    if(event.type==='resize'&&field.tagName==='TEXTAREA'&&field.selectionStart===field.value.length)field.scrollTop=field.scrollHeight;
  }
  modal.addEventListener('focusin',fitLetter);
  window.addEventListener('resize',fitLetter);
  window.visualViewport?.addEventListener('resize',fitLetter);
  window.visualViewport?.addEventListener('scroll',fitLetter);
  new ResizeObserver(fitLetter).observe(footer);
  const nib=quill.getObjectByName('REF-Nib');
  const feather=document.createElement('button');
  feather.type='button';feather.tabIndex=-1;feather.className='contact-quill';
  feather.setAttribute('aria-label','Pick up the quill');
  feather.onclick=()=>write.click();links.append(feather);
  let zoom=0,flightSpeed=0,speed=0;
  let time=0,direction=1,fromShelf=false,origin,exposure;

  function pose(){
    // Ease the framing a little to the right on narrow screens so the
    // complete feather and ink bottle remain in the composition.
    const compact=1-smooth((Math.min(innerWidth,innerHeight*1.16)-450)/350);
    plate.scale.set(1+.39*compact,1+.12*compact,1);
    const inset=.041*smooth((1.44-camera.aspect)/.41)*(1-smooth(zoom));
    const target=axis.localToWorld(vec(inset,0,0));
    const eye=axis.localToWorld(vec(inset,.065,1.12));
    const full=Math.max(.663,.762/camera.aspect);
    // A keyboard that resizes the layout viewport can leave a very short
    // landscape strip. Keep the paper wide enough for the letter controls.
    const writingSpan=innerHeight<600 ? .348*Math.min(1,innerHeight/300) : .40;
    const span=T.MathUtils.lerp(full,writingSpan,smooth((zoom-.145)/.855));
    return {position:eye.toArray(),target:target.toArray(),
      fov:360/Math.PI*Math.atan(span/(2*eye.distanceTo(target)))};
  }
  function layout(){
    engraving.layout();
    const tail=quill.localToWorld(vec(0,0,0)).project(camera);
    const top=quill.localToWorld(vec(.088,.326,0)).project(camera);
    const dx=(top.x-tail.x)*innerWidth/2,dy=(top.y-tail.y)*innerHeight/2;
    Object.assign(feather.style,{left:(tail.x+1)*innerWidth/2+'px',top:(1-tail.y)*innerHeight/2+'px',
      height:Math.hypot(dx,dy)+'px',transform:'translate(-50%,-100%) rotate('+Math.atan2(dx,dy)+'rad)'});
    const xy=(u,v)=>{
      const p=sheet.localToWorld(vec((u-.5)*1.8,(.5-v)*1.2,.186)).project(camera);
      return new T.Vector2((p.x+1)*innerWidth/2,(1-p.y)*innerHeight/2);
    };
    for(const {el,x,y,w,h} of hits){
      const a=xy(x-w/2,y),b=xy(x+w/2,y),mid=xy(x,y);
      const width=b.distanceTo(a),height=xy(x,y+h/2).distanceTo(xy(x,y-h/2));
      const gap=Math.min(...hits.filter(o=>o.y!==y).map(o=>mid.distanceTo(xy(x,o.y))));
      let touchHeight=Math.min(Math.max(42,height),gap-1);
      // Grow the first and last rows into the free paper on either side.
      // Keep the shared boundary between the labels so a tap stays unambiguous.
      if(touch.matches&&touchHeight<44){
        const edge=!hits.some(o=>o.y<y)?-1:!hits.some(o=>o.y>y)?1:0;
        if(edge){mid.y+=edge*(44-touchHeight)/2;touchHeight=44;}
      }
      const angle=Math.atan2(b.y-a.y,b.x-a.x);
      Object.assign(el.style,{left:mid.x+'px',top:mid.y+'px',width:width+'px',height:touchHeight+'px',
        transform:'translate(-50%,-50%) rotate('+angle+'rad)'});
    }
  }
  function updateLetter(dt){
    const goal=pressed ? .35 : wanted ? 1 : 0;
    if(hover===goal&&letter.position.y===rest.y+(reduced.matches?0:goal*.038))return;
    hover=reduced.matches?goal:T.MathUtils.damp(hover,goal,13,dt);
    if(Math.abs(hover-goal)<.001)hover=goal;
    const lift=reduced.matches?0:hover;
    letter.position.copy(rest);
    letter.position.y+=lift*.038;
    letter.position.z+=lift*.011;
    letter.rotation.x=lift*.14;
    letter.rotation.z=lift*.054;
    letter.traverse(o=>{
      if(!o.isMesh)return;
      o.material.emissive.setHex(0xfaa940);
      o.material.emissiveIntensity=hover*(o.material.name==='Letter-wax' ? .05 : .18);
    });
  }
  function update(dt){
    const composing=modal.classList.contains('open')&&direction>0;
    flightSpeed=T.MathUtils.damp(flightSpeed,composing?1:-1,22,dt);
    zoom=reduced.matches?Number(composing):clamp01(zoom+dt*flightSpeed/.84);
    if(zoom===0||zoom===1)flightSpeed=0;
    clearInk.value=smooth(zoom/.48);
    modal.toggleAttribute('data-ready',zoom>.73&&composing);
    // Stow the nib before the rollers take up the parchment, even if a
    // browser history change arrives in the middle of composing a letter.
    if(!zoom||direction>0){
      speed=T.MathUtils.damp(speed,direction,15,dt);
      time=reduced.matches?(direction===1?1:0):clamp01(time+speed*dt/(speed>0?2.54:2.17));
      if(time===0||time===1)speed=0;
    }
    const view=correspondencePose(origin(),pose(),time,fromShelf);
    camera.position.fromArray(view.position);controls.target.fromArray(view.target);
    camera.up.set(0,1,0);camera.lookAt(controls.target);camera.fov=view.fov;
    if(writingShift&&zoom)camera.setViewOffset(innerWidth,innerHeight,0,-writingShift*smooth(zoom),innerWidth,innerHeight);
    else camera.clearViewOffset();
    camera.updateMatrixWorld();
    renderer.toneMappingExposure=T.MathUtils.lerp(exposure,1.06,smooth(time/.72));
    focusPass.focus(smooth((time-.29)/.42),camera.position.distanceTo(axis.getWorldPosition(vec())));
    sample(clamp01((time-.43)/.57));
    links.hidden=time<.975||direction<0||zoom>0;
    const wasHidden=back.hidden;
    back.hidden=links.hidden;
    if(!links.hidden&&wasHidden&&document.activeElement===document.body){
      write.focus({preventScroll:true});
    }
    engraving.update(dt,!back.hidden&&!zoom);
    const invited=!links.hidden&&!zoom&&(write.matches(':hover,:focus-visible')||feather.matches(':hover'));
    pen.update(Math.min(dt,.08),zoom,composing,invited);
    if(!links.hidden)layout();
    return time===0&&direction<0;
  }
  function open(source,shelf){
    origin=source;fromShelf=shelf;direction=1;time=speed=flightSpeed=0;ui.hidden=false;
    wanted=pressed=false;
    exposure=renderer.toneMappingExposure;
    engraving.inscribe(shelf?'← Back to bookshelf':'← Back to book');
    update(0);
  }
  return {
    open,update,updateLetter,
    target:{object:box,center:[0,0,.038],width:.36,height:.303},
    setHover(value){wanted=value;},
    setPressed(value){pressed=value;},
    resume(){direction=1;},
    get progress(){return time;},
    get writing(){
      const p=nib.getWorldPosition(vec()).project(camera);
      return {flight:zoom,tip:[(p.x+1)*innerWidth/2,(1-p.y)*innerHeight/2]};
    },
    get fromShelf(){return fromShelf;},
    leave(){
      if(modal.classList.contains('open'))window.closeGuestbook();
      direction=-1;links.hidden=true;
    },
    hide(){ui.hidden=true;zoom=clearInk.value=0;focusPass.focus(0,1);}
  };
}
