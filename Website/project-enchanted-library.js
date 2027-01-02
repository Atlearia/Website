import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { consolidate, installLibraryAlcove } from './project-geometry.js';
import { replacedRoomNodes } from './room-layout.mjs';
import { galleryStyles, models, sceneUrl } from './scene-assets.mjs';
import { makeBook, disposeBook } from './project-bindings.js';
import {createCollectionIndex,sections} from './library/collection-index.mjs';
import {DIMENSIONS,uniformSlots} from './library/project-shelf-layout.mjs';
import {createLibraryEnchantment,enchantBook,ENCHANTMENT_DURATION} from './library/library-enchantment.mjs';
import { projects, filterProjects, smooth, clamp01, settleHeight } from './project-data.mjs';
import { adjacentIndex, resolveSelection } from './project-motion.mjs';
import {engrave} from './library/engraved-control.js';
import {roomCameraPose as cameraJourneyPose} from './library/room-camera.mjs';
import {createPhysicalPull} from './library/physical-pull.js';
import {bookInvitation} from './library/object-feedback.mjs';
import {createMagicLaurel,preloadMagicLaurel} from './library/magic-laurel.js';
import {preloadHandcraftedFolio} from './library/handcrafted-folio.js';
import {readingFrame,readingPose,shelfEye,shelfAim} from './library/reading-frame.mjs';
import {createContactFocus} from './library/contact-focus.js';
import {createContact,preloadStandTextures} from './library/contact-scroll.js';
import {createImmersiveReader} from './library/immersive-reader.js';
import {bookMedia,playLabel} from './library/reading-content.mjs';
import {betweenFrames,prepareGallery} from './library/gallery-warmup.mjs';
import {createDemoPlayer} from './library/demo-player.js';

import { SHELF_CAPACITY, cataloguePage, searchProjects } from './project-catalogue.mjs';

const categories=[{id:'all',label:'All projects'},...sections.map(({id,title})=>({id,label:title}))];
const escapeHTML=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const vec=(...args)=>new THREE.Vector3(...args);
const laurelMark='<svg viewBox="0 0 48 48" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.4"><path d="M24 41C7 36 7 16 17 7M24 41C41 36 41 16 31 7"/><path d="M17 34Q5 34 9 25Q18 26 17 34ZM13 24Q4 20 11 14Q18 19 13 24ZM14 15Q10 7 18 5Q22 12 14 15ZM31 34Q43 34 39 25Q30 26 31 34ZM35 24Q44 20 37 14Q30 19 35 24ZM34 15Q38 7 30 5Q26 12 34 15Z" fill="currentColor" fill-opacity=".65"/></g></svg>';

export async function preloadGallery() {
  // Pages includes these styles at the end of the document head.
  if(typeof __PAGES_BUILD__==='undefined')for(const href of galleryStyles){
    const css=document.createElement('link');css.rel='stylesheet';css.href=href;document.head.append(css);
  }
  const [pullMotion,finish]=await Promise.all([
    fetch('./project-assets/collection-pull-motion.json').then(r=>{if(!r.ok)throw Error('Collection handle motion unavailable');return r.json();}),
    preloadStandTextures(),
    preloadMagicLaurel(),preloadHandcraftedFolio()
  ]);
  return {pullMotion,finish};
}

export async function createProjectGallery({scene,camera,renderer,controls,loader,onEnter,onLeave,initial,deskView},
  {wall,cabinet,stand},{pullMotion,finish}) {
  const ui=document.createElement('section');ui.className='archive-ui';ui.hidden=true;ui.setAttribute('aria-label','Project library');
  ui.innerHTML=`
    <button class="engraved-control" data-leave aria-keyshortcuts="Escape">← Back to book</button>
    <button class="engraved-control" data-index aria-expanded="false" aria-controls="archive-index">Project index</button>
    <div class="archive-shelf-heading" hidden>
      <h2></h2>
      <button data-collection-shortcut aria-controls="archive-index"></button>
    </div>
    <footer class="archive-return"><button data-read hidden>Read project</button><button data-close hidden>Return book</button><button data-retry hidden>Try again</button></footer>
    <div class="archive-book-targets" role="group" aria-label="Books on the shelf. Use left and right arrows to browse."></div>
    <button class="archive-cabinet-target" data-catalogue aria-label="Open collections — brass index pull" aria-expanded="false" aria-controls="archive-catalogue-menu"></button>
    <button class="archive-cabinet-target" data-contact aria-label="Contact" hidden></button>
    <section class="archive-menu" id="archive-catalogue-menu" aria-label="Choose a collection. Escape closes the catalogue." hidden>${categories.map(c=>`<button class="archive-cabinet-target" data-filter="${c.id}" aria-label="${c.label}, ${filterProjects(c.id).length} volumes" aria-pressed="${c.id==='all'}"></button>`).join('')}</section>
    <section class="archive-index" id="archive-index" aria-label="Project index" hidden>
      <header><label class="archive-search-label" for="archive-search">Find a project</label>
      <span data-result-count role="status" aria-live="polite"></span>
      <input id="archive-search" type="search" placeholder="Title, technology, or hackathon" autocomplete="off"></header>
      <div data-index-list></div>
      <footer><button data-index-filter></button><button data-hide-index aria-label="Close project index">Close</button></footer>
    </section>
    <nav class="archive-shelf-nav" aria-label="Shelf sets" hidden><button data-shelf-prev aria-label="Previous shelf set">←</button><span data-shelf-label></span><button data-shelf-next aria-label="Next shelf set">→</button></nav>
    <div class="archive-sr-only"><span data-eyebrow></span><p role="status" aria-live="polite">Preparing the library.</p></div>`;
  document.body.append(ui);
  const $=s=>ui.querySelector(s);
  const status=$('.archive-sr-only [role=status]'),readButton=$('[data-read]'),closeButton=$('[data-close]'),catalogue=$('[data-catalogue]'),menu=$('.archive-menu'),index=$('.archive-index');
  const post=$('[data-contact]'),plates=[];
  const tooltip=document.createElement('div');tooltip.className='archive-book-caption';tooltip.hidden=true;tooltip.setAttribute('aria-hidden','true');ui.append(tooltip);
  const root=new THREE.Group();root.name='Interactive project archive';root.visible=true;scene.add(root);
  const lights=new THREE.Group();root.add(lights);
  const hemi=new THREE.HemisphereLight(0xffedcf,0x1e2c23,.65);hemi.layers.set(2);lights.add(hemi);
  for(const [color,intensity,pos] of [[0xffe2b4,.9,[-2.4,3.4,2.5]],[0xdde5e0,.3,[1.6,2.1,1.8]]]){
    const light=new THREE.DirectionalLight(color,intensity);light.position.fromArray(pos);light.target.position.set(-.65,1.35,-.5);light.layers.set(2);lights.add(light,light.target);
  }
  camera.layers.enable(2);
  const target=new THREE.WebGLRenderTarget(innerWidth,innerHeight,{type:THREE.HalfFloatType,samples:4,depthTexture:new THREE.DepthTexture(innerWidth,innerHeight)});
  const composer=new EffectComposer(renderer,target);
  // RenderPass always draws geometry into readBuffer with 4× MSAA and depth.
  // Only the contact focus pass writes a full-screen image into writeBuffer.
  composer.writeBuffer.samples=0;
  composer.writeBuffer.depthTexture=null;
  composer.writeBuffer.depthBuffer=false;
  composer.setSize(innerWidth,innerHeight);
  composer.addPass(new RenderPass(scene,camera));
  const focusPass=createContactFocus(camera);
  composer.addPass(focusPass);
  const bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.055,.3,2.8);
  const outputPass=new OutputPass();
  composer.addPass(bloom);composer.addPass(outputPass);
  const pmrem=new THREE.PMREMGenerator(renderer),room=new RoomEnvironment(),environment=pmrem.fromScene(room,.04);room.dispose();pmrem.dispose();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const compactShelf=matchMedia('(max-aspect-ratio: 4/5)');
  const touch=matchMedia('(pointer:coarse)');
  const player=createDemoPlayer();
  const immersive=createImmersiveReader({camera,renderer,onReturn:()=>closeProject(),reduced,player,portrait:compactShelf});
  const ray=new THREE.Raycaster();ray.layers.set(2);const pointer=new THREE.Vector2();
  const cache=new Map(),books=[];let enchantment=null,spellTime=0,awardTime=0;
  for(const name of replacedRoomNodes){
    const part=scene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name))||scene.getObjectByName(name);if(part)part.visible=false;
  }
  const collectionIndex=createCollectionIndex({scene:renderer.domElement,onSelect:chooseCategory,onHome:()=>chooseCategory('all')});
  const skip=document.createElement('button');skip.className='room-skip-enchantment';skip.textContent='Skip enchantment';skip.hidden=true;skip.onclick=finishFilter;ui.append(skip);
  installLibraryAlcove(scene,wall.scene);
  let active=false,key='bookshelf',phase='idle',current=null,selected=null,hovered=null,progress=0,filter='all',version=0,down=null,pending=null;
  let journey=null;
  let arrangement=[],returnFocus=null,controlsDirty=true,shelfPage=0,libraryInstallation=null,cabinetCatalogue=null;
  const previous={exposure:renderer.toneMappingExposure,min:controls.minDistance,max:controls.maxDistance,enabled:controls.enabled,fov:camera.fov,position:camera.position.toArray(),target:controls.target.toArray()};
  const cameraPosition=vec(),cameraTarget=vec();
  const announcements={idle:'Choose a book. Every binding holds a project.',opening:'Taking the book from its shelf…',closing:'Returning the book to its place…'};

  function announce(message){if(status.textContent!==message)status.textContent=message;}
  function syncURL(){const url=new URL(location.href);url.searchParams.set('projects',key);if(filter!=='all')url.searchParams.set('category',filter);else url.searchParams.delete('category');if(shelfPage)url.searchParams.set('shelf',String(shelfPage+1));else url.searchParams.delete('shelf');if(selected)url.searchParams.set('project',selected.project.id);else url.searchParams.delete('project');history.replaceState(history.state,'',url);}
  function updateControls(){
    const reading=['open','opening','closing'].includes(phase),busy=['loading','error','filtering','travelling'].includes(phase),doorsBusy=!menu.hidden||(cabinetCatalogue?.progress||0)>0;
    readButton.hidden=phase!=='open';closeButton.hidden=!reading;closeButton.disabled=phase==='closing';
    catalogue.hidden=key!=='bookshelf'||reading||busy;
    post.hidden=catalogue.hidden||doorsBusy||!index.hidden;
    $('.archive-shelf-nav').hidden=key!=='bookshelf'||reading||doorsBusy||cataloguePage(filterProjects(filter),shelfPage).pages<=1;
    $('[data-shelf-prev]').disabled=busy||shelfPage===0;$('[data-shelf-next]').disabled=busy||shelfPage>=cataloguePage(filterProjects(filter),shelfPage).pages-1;
    $('.archive-book-targets').inert=reading||busy||doorsBusy||!index.hidden||key!=='bookshelf';
    $('[data-retry]').hidden=phase!=='error';
    ui.dataset.phase=phase;ui.dataset.view=key;ui.dataset.catalogue=doorsBusy?'open':'closed';
    ui.setAttribute('aria-busy',String(['loading','filtering'].includes(phase)));
    $('[data-index]').hidden=key!=='bookshelf'||reading||busy||doorsBusy||!index.hidden;
    $('.archive-shelf-heading').hidden=$('[data-index]').hidden||!!hovered;
    $('[data-leave]').hidden=reading||busy||doorsBusy||!index.hidden;
    $('[data-leave]').classList.toggle('engraved-control',key==='bookshelf'&&phase!=='error');
    catalogue.hidden ||= !index.hidden;
    tooltip.hidden=!hovered||phase!=='idle'||!menu.hidden||!index.hidden;
    if(phase==='open')readButton.textContent=key==='loom'?'View the collection':'Read project';
  }
  function setHover(book){
    if(phase!=='idle'||key!=='bookshelf'||hovered===book)return;
    hovered=book;
    immersive.predict(book?.project ?? null);
    controlsDirty=true;
    if(book)tooltip.innerHTML=`<span>${escapeHTML(book.project.event)}</span><strong>${escapeHTML(book.project.title)}</strong>${book.project.honor?`<span class="archive-caption-award">${laurelMark}${escapeHTML(book.project.honor.label)}</span>`:''}<small>${ui.dataset.input==='keyboard'?'Enter to open':'Click to open'} →</small>`;
    $('[data-eyebrow]').textContent=book?`${book.project.event}${book.project.year?' · '+book.project.year:''}`:filter==='all'?'SELECTED WORKS':categories.find(c=>c.id===filter).label.toUpperCase();
    announce(book?`${book.project.title} — ${book.project.subtitle}`:announcements.idle);updateControls();
  }
  function closePanels(){immersive.predict(null);collectionIndex.close();menu.hidden=true;menu.inert=true;index.hidden=true;cabinetCatalogue?.setOpen(false);cabinetCatalogue?.setHover(null);catalogue.setAttribute('aria-expanded','false');$('[data-index]').setAttribute('aria-expanded','false');controlsDirty=true;updateControls();}
  function showCatalogue(){if(key==='bookshelf'&&phase==='idle'&&!collectionIndex.dialog.open){
    closePanels();setHover(null);
    cabinetCatalogue.activate(()=>{if(active&&phase==='idle')collectionIndex.open(catalogue);},reduced.matches);
  }}
  function showIndex(focus=null){
    if(phase!=='idle')return;
    closePanels();setHover(null);
    index.hidden=false;
    $('[data-index]').setAttribute('aria-expanded','true');
    updateControls();
    if(!focus)index.scrollTop=0;
    // Keep the software keyboard closed until the visitor taps the field.
    const initial=touch.matches?$('[data-hide-index]'):$('#archive-search');
    (focus||initial).focus({preventScroll:true});
  }
  function renderIndex(){
    immersive.predict(null);
    const found=searchProjects(filterProjects(filter),$('#archive-search').value);
    $('[data-result-count]').textContent=found.length+(found.length===1?' project':' projects');
    $('.archive-search-label').textContent=filter==='all'?'Find a project':categories.find(c=>c.id===filter).label;
    $('[data-index-filter]').textContent=filter==='all'?'Awarded projects':'All projects';
    const list=$('[data-index-list]');
    list.replaceChildren();
    if(!found.length)list.innerHTML='<p class="archive-empty" role="status">No matching project in this collection.</p>';
    for(const project of found){
      const {id,title,year,event,honor,color,gold}=project;
      const media=bookMedia(project);
      const row=document.createElement('div');
      row.className='archive-index-row';
      row.innerHTML=`<button data-project="${id}" style="--book-color:${color};--book-gold:${gold}">
        <span class="archive-index-binding">${honor?laurelMark:''}</span>
        <span><strong><span class="archive-sr-only">Open </span>${escapeHTML(title)}</strong>
        <small>${escapeHTML([event,year].filter(Boolean).join(' · '))}</small>
        ${honor?`<small class="archive-index-award">${escapeHTML(honor.label)}</small>`:''}</span>
      </button>`;
      const entry=row.firstElementChild;
      entry.onpointerenter=entry.onfocus=()=>immersive.predict(project);
      entry.onpointerleave=entry.onblur=()=>immersive.predict(null);
      entry.onclick=()=>openProject(id,entry);
      if(media){
        const play=document.createElement('button');
        play.dataset.demo=id;
        play.setAttribute('aria-label',playLabel(project,media));
        play.setAttribute('aria-haspopup','dialog');
        play.innerHTML='<svg viewBox="0 0 16 18" width="13" height="15" aria-hidden="true"><path fill="currentColor" d="M2 1.8v14.4L14.5 9Z"/></svg>';
        play.append(media.seconds?media.seconds+'s':'Play');
        play.onclick=()=>player.open(project,media,play);
        row.append(play);
      }
      list.append(row);
    }
  }
  function volume(project){
    let b=books.find(b=>b.project.id===project.id);if(b)return b;
    b=makeBook(project,null,{dimensions:DIMENSIONS,quietBinding:true,bindingLaurel:true,handcrafted:true,deferInk:true});b.materials=new Set();
    b.group.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material]){b.materials.add(m);if(m.metalness>.5){m.envMap=environment.texture;m.envMapIntensity=.48;}}});
    enchantBook(b);if(project.honor)b.laurel=createMagicLaurel(b);b.restRotation=Math.PI/2;b.shown=false;books.push(b);
    const button=document.createElement('button');button.type='button';button.className='archive-book-target';button.setAttribute('aria-label',`Open ${project.title} — ${project.event}${project.honor?' — '+project.honor.label:''}`);button.textContent=project.title;
    button.onfocus=()=>setHover(b);button.onblur=()=>setHover(null);button.onpointerenter=()=>setHover(b);button.onpointerleave=()=>setHover(null);button.onpointerdown=()=>b.pressed=true;button.onclick=()=>openProject(project.id);$('.archive-book-targets').append(button);b.button=button;
    return b;
  }
  function layoutBooks(){
    controlsDirty=true;const page=cataloguePage(filterProjects(filter),shelfPage);shelfPage=page.page;const slots=uniformSlots(page.items.length);arrangement=[];
    for(const b of books){b.shown=false;b.group.visible=false;b.button.hidden=true;}
    page.items.forEach((p,i)=>{const b=volume(p);libraryInstallation.add(b.group);b.shown=true;b.group.visible=true;b.button.hidden=false;b.hover=0;b.gold.emissiveIntensity=0;
      b.base.set(slots[i].x,slots[i].y,slots[i].z);b.group.position.copy(b.base);b.group.rotation.set(0,Math.PI/2,0);b.group.scale.setScalar(1);b.hinge.rotation.y=0;arrangement.push(b);});
    // A deep link can mount a smaller collection first. Keep keyboard
    // navigation in the order visible on the shelf.
    $('.archive-book-targets').append(...arrangement.map(book=>book.button));
    renderIndex();catalogue.setAttribute('aria-label',`Open collections — ${categories.find(c=>c.id===filter).label}, ${page.total} projects`);
    const shortcut=$('[data-collection-shortcut]');
    const awarded=filterProjects('awarded').length;
    $('.archive-shelf-heading h2').textContent=filter==='all'?'Project library':categories.find(c=>c.id===filter).label;
    shortcut.innerHTML=filter==='all'?`${laurelMark} ${awarded} awarded projects →`:`All ${projects.length} projects →`;
    $('[data-shelf-label]').textContent=`Shelf set ${page.page+1} of ${page.pages}`;
  }
  function startSpell(id,nextPage=0){
    if(filter!==id)$('#archive-search').value='';
    closePanels();hovered=null;const from=books.filter(b=>b.shown),page=cataloguePage(filterProjects(id),nextPage),slots=uniformSlots(page.items.length);
    const dest=page.items.map((p,i)=>({book:volume(p),position:vec(slots[i].x,slots[i].y,slots[i].z)}));
    filter=id;shelfPage=page.page;spellTime=0;phase='filtering';skip.hidden=false;updateControls();syncURL();
    enchantment.start(from,dest);announce(`Gathering ${categories.find(c=>c.id===id).label.toLowerCase()}…`);if(reduced.matches)finishFilter();
  }
  function chooseCategory(id){
    if(!active||!current||key!=='bookshelf'||phase==='travelling'||phase==='filtering'||!categories.some(c=>c.id===id))return;
    if(['open','opening','closing'].includes(phase)){pending={type:'filter',id};closeProject();return;}
    // Keep the index in place when narrowing a search. The animated shelf
    // rearrangement is reserved for browsing the physical cabinet.
    if(!index.hidden){
      filter=id;shelfPage=0;
      layoutBooks();syncURL();updateControls();index.scrollTop=0;
      return;
    }
    if(id===filter){closePanels();return;}startSpell(id);
  }
  function chooseShelf(next){if(phase==='idle')startSpell(filter,cataloguePage(filterProjects(filter),next).page);}
  function finishFilter(){
    if(phase!=='filtering')return;
    enchantment.finish();layoutBooks();phase='idle';skip.hidden=true;controlsDirty=true;updateControls();
    announce(`${arrangement.length} projects. Choose a book.`);
    catalogue.focus({preventScroll:true});
  }
  function buildLibrary(gltf,motion){
    const installation=gltf.scene.children.find(o=>o.name.includes('installation'));if(!installation)throw Error('Enchanted Blender installation missing');
    libraryInstallation=installation;
    let pull;installation.traverse(o=>{if(o.name.startsWith('ACT-Collections'))pull=o;});
    if(!pull)throw Error('Physical brass pull missing from Blender export');
    consolidate(gltf.scene,[{tracks:[{name:installation.name+'.quaternion'},{name:pull.name+'.quaternion'}]}]);
    pull.traverse(o=>o.userData.catalogueAction='toggle');
    cabinetCatalogue=createPhysicalPull(pull,installation,motion);
    for(const [selector,x] of [['[data-leave]',-.553],['[data-index]',.244]]){
      plates.push(engrave({parent:installation,button:$(selector),camera,
        at:[x,.428,.216],width:.665,height:.117,bezel:true}));
    }
    enchantment=createLibraryEnchantment({stage:installation,host:ui});
    layoutBooks();return {installation,cabinetCatalogue};
  }
  async function load(which){
    if(cache.has(which))return cache.get(which);
    // The shelf follows the interactive camera. Only the loom uses a baked track.
    const data=which==='bookshelf'?Promise.resolve([cabinet]):Promise.all([
      loader.loadAsync(sceneUrl(models.loom)),
      fetch('./project-assets/loom.json').then(r=>{if(!r.ok)throw Error('Camera data could not be loaded.');return r.json();})
    ]);
    const promise=data.then(([gltf,meta])=>{
      let library=null,mixer=null;
      if(which==='bookshelf')library=buildLibrary(gltf,pullMotion);
      else{consolidate(gltf.scene,gltf.animations);mixer=new THREE.AnimationMixer(gltf.scene);for(const clip of gltf.animations){const a=mixer.clipAction(clip);a.setLoop(THREE.LoopOnce,1);a.clampWhenFinished=true;a.play();}mixer.setTime(0);}
      gltf.scene.traverse(o=>{o.layers.set(2);if(o.isMesh){o.castShadow=false;o.receiveShadow=false;for(const m of Array.isArray(o.material)?o.material:[o.material]){if(m.metalness>.5){m.envMap=environment.texture;m.envMapIntensity=.6;}if(/ink/i.test(m.name)){m.polygonOffset=true;m.polygonOffsetFactor=-2;m.polygonOffsetUnits=-2;}}}});
      // Blender's photometric export uses a different power convention from the
      // original room. Calibrate only the two newly authored sconce lights.
      gltf.scene.traverse(o=>{if(o.isPointLight&&o.name.includes('alcove')){o.intensity=.012;o.color.setHex(0xffc17a);o.distance=2.2;o.decay=2;}});
      gltf.scene.visible=which==='bookshelf';root.add(gltf.scene);return {model:gltf.scene,meta,mixer,...library};
    }).catch(e=>{cache.delete(which);throw e;});cache.set(which,promise);return promise;
  }
  async function select(which){
    const request=++version;key=which;phase='loading';selected=null;hovered=null;pending=null;progress=0;controlsDirty=true;immersive.close();closePanels();
    if(current&&current!==preparedLibrary)current.model.visible=false;current=null;updateControls();announce('Preparing the library…');
    ui.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===which)));
    try{const asset=await load(which);if(request!==version||!active)return;current=asset;current.model.visible=true;phase='idle';if(which==='bookshelf')layoutBooks();else current.mixer.setTime(0);if(!journey)applyCamera();updateControls();announce(which==='bookshelf'?announcements.idle:'Select the loom to unfurl this installation study.');syncURL();}
    catch(e){if(request!==version)return;phase='error';announce('The library could not load. Try again.');updateControls();console.error('[project library]',e);}
  }
  const facing = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(vec(...shelfEye),vec(...shelfAim),vec(0,1,0))
  );
  const frame = () => readingFrame(innerWidth,innerHeight,progress,immersive.focus,immersive.pan);
  function libraryView(){
    libraryInstallation.updateWorldMatrix(true,false);
    return {
      position: libraryInstallation.localToWorld(vec(...shelfEye)).toArray(),
      target: libraryInstallation.localToWorld(vec(...shelfAim)).toArray(),
      fov: readingFrame(innerWidth,innerHeight,0).fov
    };
  }
  function placeBook(b){
    const pose=readingPose(b.base,b.restRotation,progress,frame());
    const invitation=bookInvitation((b.openInvitation||0)*(1-smooth(progress/.25))*(phase==='closing'?smooth(progress/.07):1),reduced.matches);
    const offset=vec(pose.offsetX,pose.offsetY,0).applyQuaternion(facing);
    b.group.position.set(pose.x,pose.y+invitation.lift,pose.z+invitation.depth).add(offset);
    b.group.rotation.set(invitation.tilt,pose.rotation,0);
    b.group.quaternion.premultiply(new THREE.Quaternion().slerp(facing,pose.align));
    b.group.scale.setScalar(pose.scale);
    b.hinge.rotation.y=pose.hinge;
  }
  let contact,bookSpeed=0;
  function showContact(fromShelf){
    if(!contact){window.openGuestbook();return;}
    if(fromShelf){
      if(!active||key!=='bookshelf'||phase!=='idle'||collectionIndex.dialog.open)return;
      const route=new URL(location.href);
      if(!route.searchParams.has('contact')){
        route.searchParams.set('contact','1');
        history.pushState({...history.state,ningShelfContact:true},'',route);
      }
      setHover(null);closePanels();cabinetCatalogue.cancel();
    }
    journey=null;key='contact';phase='travelling';ui.hidden=true;
    renderer.domElement.style.cursor='';
    contact.open(fromShelf?libraryView:deskView,fromShelf);
  }
  function finishContact(){
    if(!contact.fromShelf){finishLeave();return;}
    contact.hide();
    key='bookshelf';phase='idle';ui.hidden=false;
    const route=new URL(location.href);
    if(route.searchParams.has('contact')){
      if(history.state?.ningShelfContact)history.back();
      else{
        route.searchParams.delete('contact');
        history.replaceState(history.state,'',route);
      }
    }
    // A second browser Back during the pan can already have reached the book.
    if(!route.searchParams.has('projects')){beginLeave();return;}
    applyCamera();positionControls();updateControls();
    post.focus({preventScroll:true});
  }
  async function enter(which='bookshelf'){

    if(active)return;
    if(!['bookshelf','loom','contact'].includes(which))which='bookshelf';
    const route=new URL(location.href);
    if(which==='contact'&&!contact){
      if(route.searchParams.has('contact')){
        route.searchParams.delete('contact');
        history.replaceState(history.state,'',route);
      }
      window.openGuestbook();return;
    }
    if(!route.searchParams.has('projects')&&!route.searchParams.has('contact')){
      if(which==='contact')route.searchParams.set('contact','1');
      else route.searchParams.set('projects',which);
      history.pushState({...history.state,ningRoomLibrary:true},'',route);
    }
    filter=categories.some(c=>c.id===route.searchParams.get('category'))?route.searchParams.get('category'):'all';
    const routeProject=projects.find(p=>p.id===route.searchParams.get('project'));
    if(routeProject&&!filterProjects(filter).some(p=>p.id===routeProject.id))filter='all';
    Object.assign(previous,{exposure:renderer.toneMappingExposure,enabled:controls.enabled,fov:camera.fov,position:camera.position.toArray(),target:controls.target.toArray()});
    journey={time:0,direction:1,start:{position:previous.position,target:previous.target,fov:previous.fov},end:null};
    active=true;root.visible=true;ui.hidden=true;document.body.classList.add('project-library-active');onEnter();controls.enabled=false;
    if(which==='contact'){
      const fromShelf=route.searchParams.get('projects')==='bookshelf';
      if(fromShelf){
        key='bookshelf';phase='idle';layoutBooks();
        renderer.toneMappingExposure=1.1;
      }
      showContact(fromShelf);return;
    }
    await select(which);
    if(phase==='error'){journey=null;ui.hidden=false;return;}
    if(which==='loom'){journey=null;ui.hidden=false;applyCamera();return;}
    journey.end=libraryView();phase='travelling';updateControls();
    if(routeProject)pending={type:'project',id:routeProject.id};
  }
  function leave(){
    if(key==='contact'){
      if(phase!=='closing'){phase='closing';contact.leave();}
      return;
    }
    if(journey||['loading','filtering'].includes(phase))return;
    if(['open','opening','closing'].includes(phase)){pending={type:'leave'};closeProject();return;}
    beginLeave();
  }
  function beginLeave(){
    immersive.close();closePanels();cabinetCatalogue?.cancel();hovered=null;ui.hidden=true;
    journey={time:1,direction:-1,start:deskView(),end:libraryView()};
    phase='travelling';updateControls();
  }
  function finishLeave(){
    if(key==='contact')contact?.hide();
    version++;active=false;journey=null;phase='idle';ui.hidden=true;document.body.classList.remove('project-library-active');
    renderer.toneMappingExposure=previous.exposure;controls.minDistance=previous.min;controls.maxDistance=previous.max;controls.enabled=previous.enabled;renderer.domElement.style.cursor='';onLeave(key);
    if(history.state?.ningRoomLibrary)history.back();
    else{const url=new URL(location.href);for(const p of ['projects','project','category','shelf','contact'])url.searchParams.delete(p);history.replaceState(history.state,'',url);}
  }
  function updateJourney(dt){
    journey.speed=THREE.MathUtils.damp(journey.speed??0,journey.direction,14,dt);
    journey.time=reduced.matches?(journey.direction>0?1:0):clamp01(journey.time+dt/3.4*journey.speed);
    const pose=cameraJourneyPose(journey.start,journey.end,journey.time);
    camera.position.fromArray(pose.position);controls.target.fromArray(pose.target);camera.up.set(0,1,0);camera.lookAt(controls.target);camera.fov=pose.fov;camera.clearViewOffset();camera.updateProjectionMatrix();
    renderer.toneMappingExposure=THREE.MathUtils.lerp(previous.exposure,1.1,smooth(journey.time));
    if(journey.direction<0&&journey.time===0){finishLeave();return;}
    if(journey.direction>0&&journey.time===1){
      journey=null;phase='idle';ui.hidden=false;controlsDirty=true;applyCamera();positionControls();updateControls();
      if(new URLSearchParams(location.search).has('contact')){
        pending=null;showContact(true);
      }else if(pending?.type==='project'){const next=pending;pending=null;openProject(next.id);}else catalogue.focus({preventScroll:true});
    }
  }
  function openProject(id,origin=null){
    if(!active||!current||phase!=='idle')return;closePanels();
    if(key==='bookshelf'&&cabinetCatalogue.progress>0){pending={type:'project',id};return;}
    if(key==='bookshelf'&&id){
      const i=filterProjects(filter).findIndex(p=>p.id===id);if(i<0)return;
      const destination=Math.floor(i/SHELF_CAPACITY);if(destination!==shelfPage){pending={type:'project',id};chooseShelf(destination);return;}
    }
    selected=key==='bookshelf'?(books.find(b=>b.project.id===id&&b.shown)||hovered||books.find(b=>b.shown)):null;
    if(selected){
      selected.openInvitation=selected.hover;
      selected.pressed=false;
      immersive.prepare(selected,{...readerOptions(),fromIndex:index.contains(origin)});
    }
    returnFocus=origin||selected?.button||catalogue;progress=0;bookSpeed=0;phase='opening';hovered=null;controlsDirty=true;updateControls();announce(announcements.opening);syncURL();closeButton.focus({preventScroll:true});
    if(reduced.matches){progress=1;finishOpening();}
  }
  function finishOpening(){bookSpeed=0;phase='open';controlsDirty=true;updateControls();announce(key==='bookshelf'?`${selected.project.title} · ${selected.project.subtitle}`:'The atlas is open. Explore the project collection.');if(selected)showReader();else readButton.focus({preventScroll:true});}
  function closeProject(){
    if(!['open','opening'].includes(phase))return;
    if(selected&&phase==='open')selected.openInvitation=0;
    immersive.hide();phase='closing';updateControls();announce(announcements.closing);
    if(reduced.matches){progress=0;finishClosing();}
  }
  function finishClosing(){
    immersive.close();
    const old=selected;selected=null;phase='idle';progress=0;controlsDirty=true;updateControls();announce(announcements.idle);syncURL();
    old?.group.position.copy(old.base);if(old){old.group.scale.setScalar(1);old.hinge.rotation.y=0;old.group.rotation.set(0,old.restRotation,0);old.folio?.update(0);}
    if(pending){const next=pending;pending=null;if(next.type==='leave')beginLeave();else if(next.type==='filter')chooseCategory(next.id);else{openProject(next.id);}}
    else if(index.contains(returnFocus))showIndex(returnFocus);
    else returnFocus?.focus({preventScroll:true});
  }
  function readerOptions(){
    const sample=new URLSearchParams(location.search).get('edition')==='film'&&['localhost','127.0.0.1'].includes(location.hostname);
    return sample?{sampleMedia:{type:'file',src:'./project-assets/folio-layout-sample.mp4',title:'Layout study · sample film',sample:true}}:{};
  }
  function showReader(){
    if(phase!=='open')return;
    if(key==='loom'){select('bookshelf');return;}
    immersive.open(selected);
    controlsDirty=true;
  }

  function applyCamera(){
    if(!current)return;
    if(key==='loom'){
      const f=1+smooth(progress)*154,a=current.meta.camera[Math.floor(f)-1];camera.position.fromArray(a.position);controls.target.fromArray(a.target);camera.lookAt(controls.target);camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(a.fov*Math.PI/360)*Math.max(1,1.6/camera.aspect)*1.16));
    }else{
      const view=libraryView();
      camera.position.fromArray(view.position);
      controls.target.fromArray(view.target);
      camera.up.set(0,1,0);
      camera.lookAt(controls.target);
      camera.fov=selected?frame().fov:view.fov;
    }
    camera.clearViewOffset();camera.updateProjectionMatrix();camera.updateMatrixWorld();
  }
  const corner=vec();
  function projectToScreen(object,x,y,z){
    corner.set(x,y,z).applyMatrix4(object.matrixWorld).project(camera);
    return {x:(corner.x+1)*innerWidth/2,y:(1-corner.y)*innerHeight/2};
  }
  function positionControls(){
    // Hidden shelf controls are inert through extraction and return. Their
    // positions refresh in finishClosing before they can receive input again.
    if(key!=='bookshelf'||!current?.installation||selected)return;
    for(const plate of plates)plate.layout();
    for(const [action,target] of cabinetCatalogue.targets){
      const button=action==='toggle'?catalogue:action==='contact'?post:menu.querySelector(`[data-filter="${action}"]`);
      target.object.updateWorldMatrix(true,false);
      const points=[];for(const x of [-1,1])for(const y of [-1,1])points.push(projectToScreen(target.object,target.center[0]+x*target.width/2,target.center[1]+y*target.height/2,target.center[2]));
      const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
      Object.assign(button.style,{left:`${Math.min(...xs)}px`,top:`${Math.min(...ys)}px`,width:`${Math.max(...xs)-Math.min(...xs)}px`,height:`${Math.max(...ys)-Math.min(...ys)}px`});
    }
    for(const b of books){
      if(!b.shown)continue;
      b.group.updateWorldMatrix(true,false);
      const points=[];for(const x of [-.012,b.width])for(const y of [-b.height/2,b.height/2])for(const z of [-.054,.054])points.push(projectToScreen(b.group,x,y,z));
      const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
      Object.assign(b.button.style,{left:`${Math.min(...xs)}px`,top:`${Math.min(...ys)}px`,width:`${Math.max(...xs)-Math.min(...xs)}px`,height:`${Math.max(...ys)-Math.min(...ys)}px`});
    }
    if(hovered&&phase==='idle'){
      const anchor=projectToScreen(hovered.group,0,hovered.height/2+.025,0);
      tooltip.style.left=`${Math.max(145,Math.min(innerWidth-145,anchor.x))}px`;
      tooltip.style.top=`${Math.max(105,anchor.y-12)}px`;
    }
  }
  function hit(event){
    if(!active||key==='contact'||!current||(!['idle','open'].includes(phase)||!index.hidden))return null;
    const r=renderer.domElement.getBoundingClientRect();pointer.set((event.clientX-r.left)/r.width*2-1,-(event.clientY-r.top)/r.height*2+1);ray.setFromCamera(pointer,camera);
    const objects=!active?[preparedLibrary.model]:key==='bookshelf'?(phase==='open'?[selected.group]:[cabinetCatalogue.group,...(menu.hidden&&cabinetCatalogue.progress===0?books.filter(b=>b.shown).map(b=>b.group):[])]):[current.model];
    return ray.intersectObjects(objects,true).find(hit=>{for(let o=hit.object;o;o=o.parent)if(!o.visible)return false;return true;})||null;
  }
  const canvas=renderer.domElement;
  canvas.addEventListener('pointermove',e=>{if(!active){canvas.style.cursor=hit(e)?'pointer':'';return;}const found=hit(e),action=found?.object.userData.catalogueAction;const book=found&&books.find(b=>b.project.id===found.object.userData.projectId);setHover(book||null);cabinetCatalogue?.setHover(action||null);if(action==='toggle'&&menu.hidden)announce('Open the brass collection index.');canvas.style.cursor=found&&action!=='panel'?'pointer':'';});
  canvas.addEventListener('pointerleave',()=>{setHover(null);cabinetCatalogue?.setHover(null);canvas.style.cursor='';});
  canvas.addEventListener('pointermove',e=>{if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>8){down=null;releasePress();}});
  canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;down={x:e.clientX,y:e.clientY,id:e.pointerId};if(active&&phase==='idle'){const found=hit(e);const b=books.find(b=>b.project.id===found?.object.userData.projectId);if(b)b.pressed=true;if(found?.object.userData.catalogueAction==='toggle')cabinetCatalogue.setPressed(true);}});
  function releasePress(){contact?.setPressed(false);for(const b of books)b.pressed=false;cabinetCatalogue?.setPressed(false);}
  canvas.addEventListener('pointercancel',()=>{down=null;releasePress();});
  window.addEventListener('pointerup',releasePress);window.addEventListener('blur',()=>{down=null;releasePress();setHover(null);cabinetCatalogue?.setHover(null);});
  canvas.addEventListener('pointerup',e=>{const start=down;down=null;if(!start||start.id!==e.pointerId||Math.hypot(e.clientX-start.x,e.clientY-start.y)>8)return;const found=hit(e);if(!found||!active)return;const action=found.object.userData.catalogueAction;if(action==='toggle'){showCatalogue();return;}if(action){if(action!=='panel'&&!menu.hidden&&!menu.inert)chooseCategory(action);return;}if(phase==='open')showReader();else openProject(found.object.userData.projectId);});
  closeButton.onclick=closeProject;readButton.onclick=showReader;
  $('#archive-search').oninput=renderIndex;$('[data-shelf-prev]').onclick=()=>chooseShelf(shelfPage-1);$('[data-shelf-next]').onclick=()=>chooseShelf(shelfPage+1);
  post.onclick=()=>showContact(true);
  post.onpointerenter=()=>{setHover(null);contact?.setHover(true);};
  post.onfocus=()=>contact?.setHover(true);
  post.onpointerdown=()=>contact?.setPressed(true);
  post.onblur=post.onpointerleave=post.onpointercancel=()=>{
    contact?.setHover(false);contact?.setPressed(false);
  };
  catalogue.onclick=showCatalogue;catalogue.onfocus=()=>cabinetCatalogue?.setHover('toggle');catalogue.onblur=()=>cabinetCatalogue?.setHover(null);$('[data-index]').onclick=()=>showIndex();$('[data-hide-index]').onclick=()=>{closePanels();$('[data-index]').focus();};
  catalogue.onpointerenter=()=>{setHover(null);cabinetCatalogue?.setHover('toggle');};
  catalogue.onpointerleave=()=>{cabinetCatalogue?.setHover(null);cabinetCatalogue?.setPressed(false);};
  catalogue.onpointerdown=()=>cabinetCatalogue?.setPressed(true);
  catalogue.onpointercancel=()=>cabinetCatalogue?.setPressed(false);
  $('[data-index-filter]').onclick=()=>{
    chooseCategory(filter==='all'?'awarded':'all');
  };
  $('[data-collection-shortcut]').onclick=()=>{
    $('#archive-search').value='';
    showIndex();
    chooseCategory(filter==='all'?'awarded':'all');
  };
  $('[data-leave]').onclick=leave;$('[data-retry]').onclick=()=>select(key);
  ui.querySelectorAll('[data-filter]').forEach(b=>{b.onclick=()=>chooseCategory(b.dataset.filter);b.onfocus=()=>cabinetCatalogue?.setHover(b.dataset.filter);b.onblur=()=>cabinetCatalogue?.setHover(null);});
  ui.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>select(b.dataset.view));
  document.addEventListener('pointerdown',e=>{
    if(!active||key==='contact'||player.active)return;
    ui.dataset.input='pointer';
    if(!menu.hidden&&!menu.contains(e.target)&&!catalogue.contains(e.target)&&!hit(e)?.object.userData.catalogueAction)closePanels();
    if(!index.hidden&&!index.contains(e.target)&&!$('[data-index]').contains(e.target))closePanels();
  });
  document.addEventListener('keydown',e=>{
    if(!active||player.active||immersive.active||collectionIndex.dialog.open||e.defaultPrevented||e.repeat&&e.key==='Escape'||document.querySelector('#guestbook-modal.open'))return;
    if(key==='contact'){
      if(e.key==='Escape'){e.preventDefault();leave();}
      return;
    }
    ui.dataset.input='keyboard';
    if(e.key==='Escape'&&phase==='filtering'){e.preventDefault();finishFilter();return;}
    if(e.key==='Escape'){e.preventDefault();if(!menu.hidden||!index.hidden){const focus=index.hidden?catalogue:$('[data-index]');closePanels();focus.focus();}else if(journey){journey.direction=-1;}else if(phase==='idle'||phase==='error')leave();else closeProject();return;}
    if(e.key==='Tab'&&(!menu.hidden||!index.hidden)){
      const panel=menu.hidden?index:menu,buttons=[...panel.querySelectorAll('button:not(:disabled),input')];
      const first=buttons[0],last=buttons.at(-1);
      if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
    }
    if(e.target instanceof HTMLInputElement||(!menu.hidden&&menu.inert))return;
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key)&&!menu.hidden){e.preventDefault();const buttons=[...menu.querySelectorAll('[data-filter]')],i=buttons.indexOf(document.activeElement);const n=e.key==='Home'?0:e.key==='End'?buttons.length-1:adjacentIndex(i,e.key==='ArrowDown'?2:e.key==='ArrowUp'?-2:e.key==='ArrowRight'?1:-1,buttons.length);buttons[n]?.focus({preventScroll:true});return;}
    if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)&&key==='bookshelf'&&phase==='idle'&&menu.hidden&&index.hidden&&cabinetCatalogue.progress===0){
      e.preventDefault();
      const i=arrangement.indexOf(hovered);
      const n=e.key==='Home'?0:e.key==='End'?arrangement.length-1:adjacentIndex(i,e.key==='ArrowRight'?1:-1,arrangement.length);
      arrangement[n]?.button.focus();
    }
  });

  function update(delta){
    if(!active||!current||['loading','error'].includes(phase))return;
    contact?.updateLetter(Math.min(delta,.08));
    for(const plate of plates)plate.update(Math.min(delta,.08),key==='bookshelf'&&phase==='idle',!compactShelf.matches&&!selected);
    if(key==='contact'){
      // Travel and unrolling are time-based. Capping time per frame made
      // the form wait for 32 renders even when a phone was dropping frames.
      if(contact.update(delta))finishContact();
      else if(phase==='travelling'&&contact.progress===1)phase='idle';
      return;
    }
    const dt=Math.min(delta,.05);
    // Keep the original poses and timings at low refresh rates. Limit catch-up
    // when returning from a background tab rather than skipping a whole move.
    const elapsed=Math.min(delta,.25);
    immersive.update(dt);
    if(!reduced.matches)awardTime+=dt;
    for(const b of books)if(b.shown){b.laurel?.update({time:awardTime,hover:b.hover,reveal:b===selected?progress:0,reduced:reduced.matches,dissolve:b.spell?.dissolve.value||0});}
    if(journey){if(journey.end)updateJourney(elapsed);return;}
    if(cabinetCatalogue?.update(dt,reduced.matches)){
      controlsDirty=true;updateControls();
      if(cabinetCatalogue.progress===1&&!menu.hidden){menu.inert=false;menu.querySelector(`[data-filter="${filter}"]`).focus({preventScroll:true});announce('Choose a collection on the doors. Escape returns to your books.');}
      if(cabinetCatalogue.progress===0&&phase==='idle'){
        announce(`${arrangement.length} projects on this shelf. Choose a spine.`);
        if(pending?.type==='project'){const next=pending;pending=null;openProject(next.id);}
      }
    }
    if(phase==='opening'||phase==='closing'){
      bookSpeed=THREE.MathUtils.damp(bookSpeed,phase==='opening'?1:-1,19,elapsed);
      progress=clamp01(progress+bookSpeed*elapsed/(bookSpeed>0?1.85:1.55));
      if(selected&&phase==='opening'&&progress>=.55)immersive.ensureReady();
      if(phase==='opening'&&progress===1)finishOpening();
      else if(phase==='closing'&&progress===0)finishClosing();
    }
    if(key==='loom'){
      current.mixer.setTime(smooth(progress)*154/24);
      current.model.traverse(o=>{if(/Unfurling/.test(o.name)&&o.isMesh){for(const map of new Set([o.material.map,o.material.emissiveMap].filter(Boolean))){map.repeat.set(1,o.scale.y);map.offset.set(0,(1-o.scale.y)/2);}}});
    }else{
      if(phase==='filtering'){spellTime+=dt;enchantment.update(spellTime);if(spellTime>=ENCHANTMENT_DURATION)finishFilter();}
      for(const b of books){
        if(!b.shown)continue;
        if(phase==='filtering')continue;
        b.hover=reduced.matches?(b===hovered?1:0):THREE.MathUtils.damp(b.hover,b===hovered?1:0,12,dt);b.gold.emissiveIntensity=0;
        b.press=THREE.MathUtils.damp(b.press||0,b.pressed?1:0,22,dt);
        if(b===selected){
          placeBook(b);b.folio.update(progress);
        }else if(phase!=='filtering'){
          const invitation=bookInvitation(b.hover,reduced.matches);
          b.group.position.copy(b.base);b.group.position.z+=invitation.depth-(reduced.matches?0:b.press*.012);b.group.position.y+=invitation.lift;
          b.group.rotation.set(invitation.tilt,b.restRotation,0);
        }
      }
    }
    if(immersive.active||controlsDirty||phase==='opening'||phase==='closing'||phase==='filtering'||books.some(b=>b.hover>.001&&b.hover<.999)){
      applyCamera();positionControls();immersive.layout();controlsDirty=false;
    }
  }
  const api={
    get active(){return active;},enter,
    prepareShelf(deskMoving){
      // These materials render outside the lit scene. Compile them together
      // without drawing a bloom pass or allocating its targets before use.
      const effects=new THREE.Mesh(new THREE.BufferGeometry(),[
        bloom.materialHighPassFilter,...bloom.separableBlurMaterials,
        bloom.compositeMaterial,bloom.blendMaterial
      ]);
      prepareGallery({renderer,scene,camera,target:composer.readBuffer,effects,books,schedule:betweenFrames,
        active:()=>active,moving:deskMoving});
    },
    get distanceFromBook(){
      if(!active)return 0;
      if(journey)return smooth(journey.time/.56);
      if(key==='contact'&&!contact.fromShelf)return smooth(contact.progress/.48);
      return 1;
    },
    render(delta){
      if(player.active)return;
      if(active)update(delta);
      // The book and the journey share the same final colour conversion.
      // Let the bloom die away before handing control back to the reader.
      bloom.strength=.055*api.distanceFromBook;
      bloom.enabled=bloom.strength>.0001;
      // Output goes straight to the canvas. Only undo a preceding focus swap
      // so each new frame starts with the multisampled scene target.
      outputPass.needsSwap=focusPass.enabled;
      renderer.info.autoReset=false;renderer.info.reset();
      composer.render(delta);renderer.info.autoReset=true;
    },
    resize(){composer.setSize(innerWidth,innerHeight);controlsDirty=true;if(active&&current&&key!=='contact'){if(journey){journey.end=libraryView();if(journey.direction<0)journey.start=deskView();}else{if(selected)placeBook(selected);applyCamera();positionControls();immersive.layout();}}},
    get state(){return {implementation:'blender-room',sharedScene:true,sharedRenderer:true,writing:key==='contact'?contact.writing:null,asset:'enchanted-cabinet.glb',dimensions:DIMENSIONS,spell:enchantment?.state,active,key,phase,progress,filter,catalogueOpen:!menu.hidden,catalogueProgress:cabinetCatalogue?.progress||0,selected:selected?.project.id||null,hovered:hovered?.project.id||null,visible:arrangement.map(b=>b.project.id),drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,readerOpen:immersive.active,shelfPage,shelfPages:cataloguePage(filterProjects(filter),shelfPage).pages,mountedBooks:books.length,camera:camera.position.toArray(),cameraTarget:controls.target.toArray(),cameraFov:camera.fov,journey:journey?.time??null};}
  };
  window.projectArchive=api;
  window.addEventListener('popstate',()=>{
    player.close();
    const params=new URL(location.href).searchParams;
    const target=params.has('contact')?'contact':params.get('projects');
    // History can advance twice while the camera is still approaching the
    // shelf. Follow the newest direction, then resolve contact on arrival.
    if(active&&key==='bookshelf'&&journey){
      journey.direction=target==='bookshelf'||target==='contact'?1:-1;
    }else if(target==='contact'&&active&&key==='contact'&&phase==='closing'){
      contact.resume();phase='travelling';
    }else if(target==='contact'&&active&&key==='bookshelf')showContact(true);
    else if((target==='bookshelf'||target==='contact')&&!active)void enter(target);
    else if(target!==key&&active){if(phase==='filtering')finishFilter();if(journey)journey.direction=-1;else leave();}
  });
  const params=new URLSearchParams(location.search);
  const selection=resolveSelection(projects,categories,params.get('category'),params.get('project'));
  const requestedProject=selection.projectId;filter=selection.category;shelfPage=cataloguePage(filterProjects(filter),Number(params.get('shelf')||1)-1).page;if(requestedProject)shelfPage=Math.floor(filterProjects(filter).findIndex(p=>p.id===requestedProject)/SHELF_CAPACITY);
  renderIndex();
  const preparedLibrary=await load('bookshelf');
  cabinet=null; // The cache owns the live scene. Release the GLTF parser and source buffers.
  current=preparedLibrary;
  let atlas;
  current.model.traverse(o=>{if(o.material?.name?.startsWith('Approved aged walnut'))atlas=o.material.map;});
  try{
    if(stand&&finish)contact=createContact({stand,finish,camera,controls,root,reduced,onBack:leave,environment:environment.texture,renderer,atlas,focusPass});
  }catch(error){console.error('Contact stand unavailable',error);}
  if(contact)cabinetCatalogue.targets.set('contact',contact.target);
  else{
    // With no 3D stand there is no projected envelope to aim for. Keep a
    // visible way to reach the same standalone form used from the desk.
    post.className='archive-contact-fallback';post.textContent='Contact';
  }
  if(initial){await enter(initial);if(requestedProject&&key==='bookshelf')pending={type:'project',id:requestedProject};}
  if(typeof __PAGES_BUILD__==='undefined'&&params.get('preview')==='record'&&['localhost','127.0.0.1','[::1]'].includes(location.hostname)){
    const {installPreviewRecorder}=await import('./project-preview.js');
    installPreviewRecorder({state:()=>api.state,hover:id=>setHover(books.find(b=>b.project.id===id)||null),open:openProject,close:closeProject,read:showReader,closeReader:immersive.hide,turn:direction=>immersive.navigate(direction),ink:()=>immersive.ink,catalogue:showCatalogue,filter:chooseCategory},canvas);
  }
  return api;
}
