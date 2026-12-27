import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const site=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../Website');

test('Blender folio preserves page UVs, cabinet size and a safe relaxing shape',()=>{
  const folio=JSON.parse(fs.readFileSync(path.join(site,'project-assets/handcrafted-folio.json'),'utf8'));
  assert.deepEqual(folio.dimensions,{width:.34,height:.49});
  assert.equal(folio.parts.filter(p=>p.kind==='page').length,2);
  for(const side of ['left','right']){
    assert.equal(folio.parts.filter(p=>p.side===side&&p.kind==='paper').length,9);
    const page=folio.parts.find(p=>p.side===side&&p.kind==='page');
    assert.ok(page.opened.some((v,i)=>i%3===2&&Math.abs(v-page.positions[i])>.01),'paper has real curvature');
    const us=page.uv.filter((_,i)=>i%2===0),vs=page.uv.filter((_,i)=>i%2===1);
    assert.equal(Math.min(...us),0);assert.equal(Math.max(...us),1);
    assert.equal(Math.min(...vs),0);assert.equal(Math.max(...vs),1);
  }
  for(const part of folio.parts){
    assert.equal(part.positions.length%9,0);assert.equal(part.uv.length,part.positions.length/3*2);
    assert.ok(part.positions.every(Number.isFinite));
    if(part.opened){assert.equal(part.opened.length,part.positions.length);assert.ok(part.opened.every(Number.isFinite));}
    for(let i=0;i<part.positions.length;i+=3){
      assert.ok(part.positions[i]>=(part.name==='GEO-rounded sewn leather spine'?-.008:-.001)&&part.positions[i]<=.341,'stays within binding width');
      assert.ok(Math.abs(part.positions[i+1])<=.246,'does not invade adjacent shelves');
      assert.ok(Math.abs(part.positions[i+2])<.055,'fits the closed binding');
      if(part.opened&&['paper','page'].includes(part.kind))assert.ok(Math.abs(part.opened[i+2]-part.positions[i+2])<.024,'no disconnected paper sheet');
    }
  }
});

test('the fitted wall leaves clearance behind the restored corner cabinet',()=>{
  const bytes=fs.readFileSync(path.join(site,'project-assets/library-alcove.glb'));
  const length=bytes.readUInt32LE(12),data=JSON.parse(bytes.subarray(20,20+length)),bin=bytes.subarray(28+length);
  const node=data.nodes.find(n=>n.name==='ENV-Library alcove shell');
  const primitive=data.meshes[node.mesh].primitives[0];
  assert.ok(primitive.attributes.TEXCOORD_0!==undefined,'original room texture coordinates are retained');
  const accessor=data.accessors[primitive.attributes.POSITION],view=data.bufferViews[accessor.bufferView];
  const start=(view.byteOffset||0)+(accessor.byteOffset||0),stride=view.byteStride||12;
  let backWallVertices=0;
  for(let i=0;i<accessor.count;i++){
    const offset=start+i*stride;
    const dx=bin.readFloatLE(offset)+(node.translation?.[0]||0)+2.15;
    const y=bin.readFloatLE(offset+4)+(node.translation?.[1]||0)-.04;
    const dz=bin.readFloatLE(offset+8)+(node.translation?.[2]||0)+1.15;
    const x=(dx-dz)*Math.SQRT1_2,z=(dx+dz)*Math.SQRT1_2;
    if(Math.abs(x)<1.26&&y>.1&&y<2.64&&z<1.25){
      assert.ok(z<=-.6199,`wall crosses cabinet envelope at ${x}, ${y}, ${z}`);
      if(z>-.63)backWallVertices++;
    }
  }
  assert.ok(backWallVertices>100,'recess is actual wall geometry');
});

test('fitting the alcove retains the room object, texture material, and world coordinates',async()=>{
  const context=vm.createContext({console}),modules=new Map();
  function load(file){
    if(modules.has(file))return modules.get(file);
    const module=new vm.SourceTextModule(fs.readFileSync(file,'utf8'),{context,identifier:file});modules.set(file,module);return module;
  }
  const geometry=load(path.join(site,'project-geometry.js'));
  await geometry.link((specifier,ref)=>load(specifier==='three'?path.join(site,'vendor/three/build/three.module.js'):specifier.startsWith('three/addons/')?path.join(site,'vendor/three/examples/jsm',specifier.slice(13)):path.resolve(path.dirname(ref.identifier),specifier)));
  await geometry.evaluate();
  const THREE=modules.get(path.join(site,'vendor/three/build/three.module.js')).namespace;
  const scene=new THREE.Scene(),asset=new THREE.Group(),room=new THREE.Group();scene.add(room);room.position.set(1,0,-2);
  const material=new THREE.MeshStandardMaterial(),wall=new THREE.Mesh(new THREE.BoxGeometry(),material);
  wall.name=THREE.PropertyBinding.sanitizeNodeName('Mesh1.003');wall.position.set(.1,.2,.3);room.add(wall);
  const fitted=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial());
  fitted.name='ENV-Library_alcove_shell';fitted.position.set(-.5,.4,.7);asset.add(fitted);
  asset.updateMatrixWorld(true);
  const expected=new THREE.Vector3().fromBufferAttribute(fitted.geometry.attributes.position,0).applyMatrix4(fitted.matrixWorld);
  const expectedUV=Array.from(fitted.geometry.attributes.uv.array);
  let disposed=false;wall.geometry.addEventListener('dispose',()=>disposed=true);
  geometry.namespace.installLibraryAlcove(scene,asset);
  assert.equal(scene.getObjectByName(wall.name),wall);assert.equal(wall.material,material);
  assert.equal(wall.visible,true);assert.ok(disposed);assert.equal(wall.parent,room);
  const actual=new THREE.Vector3().fromBufferAttribute(wall.geometry.attributes.position,0).applyMatrix4(wall.matrixWorld);
  assert.ok(actual.distanceTo(expected)<1e-6,'export and original room transforms are respected');
  assert.deepEqual(Array.from(wall.geometry.attributes.uv.array),expectedUV);
  assert.equal(scene.getObjectByName(fitted.name),undefined,'no duplicate wall is added');
});

test('every local Three.js module dependency is bundled',()=>{
  const visited=new Set();
  function check(file){
    if(visited.has(file))return;visited.add(file);
    const source=fs.readFileSync(file,'utf8');
    for(const match of source.matchAll(/\b(?:from\s*|import\s*\(\s*|import\s*)(['"])([^'"]+)\1/g)){
      const specifier=match[2];
      if(specifier==='three')check(path.join(site,'vendor/three/build/three.module.js'));
      else if(specifier.startsWith('three/addons/'))check(path.join(site,'vendor/three/examples/jsm',specifier.slice(13)));
      else if(specifier.startsWith('.'))check(path.resolve(path.dirname(file),specifier));
    }
  }
  for(const file of ['project-enchanted-library.js','project-bindings.js','project-geometry.js','desk-book.js'])check(path.join(site,file));
  assert.ok(visited.size>=20);
  assert.ok(fs.existsSync(path.join(site,'vendor/three/LICENSE')));
});

test('the exported cabinet retains the installation anchor and both shelf levels',()=>{
  const bytes=fs.readFileSync(path.join(site,'project-assets/bookshelf-restored.glb'));
  assert.equal(bytes.readUInt32LE(0),0x46546c67);
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  const data=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
  const anchor=data.nodes.find(n=>n.name.includes('installation'));
  assert.ok(anchor);assert.ok(Math.abs(anchor.translation[0]+2.15)<1e-6);
  const shelves=data.nodes.filter(n=>/^GEO-Shelf(?:\.\d+)?$/.test(n.name));
  for(const height of [.33,.92])assert.ok(shelves.some(n=>Math.abs(n.translation[1]-height)<1e-6));
});

test('book mesh optimization preserves the opening hinge and all click targets',async()=>{
  // Canvas is only a texture source here. These are geometry assertions, not a
  // substitute for visual or browser validation of the artwork.
  const context2d=new Proxy({
    measureText:value=>({width:value.length*18}),
    createLinearGradient:()=>({addColorStop(){}}),
  },{get:(target,key)=>key in target?target[key]:(()=>{}),set:(target,key,value)=>(target[key]=value,true)});
  const context=vm.createContext({console,document:{createElement:()=>({getContext:()=>context2d})},performance,URL});
  const modules=new Map();
  function load(file){
    if(modules.has(file))return modules.get(file);
    const mod=new vm.SourceTextModule(fs.readFileSync(file,'utf8'),{context,identifier:file});
    modules.set(file,mod);return mod;
  }
  function resolve(specifier,ref){
    if(specifier==='three')return path.join(site,'vendor/three/build/three.module.js');
    if(specifier.startsWith('three/addons/'))return path.join(site,'vendor/three/examples/jsm',specifier.slice(13));
    return path.resolve(path.dirname(ref.identifier),specifier);
  }
  const binding=load(path.join(site,'project-bindings.js'));
  await binding.link((specifier,ref)=>load(resolve(specifier,ref)));await binding.evaluate();
  const {projects}=await import('../Website/project-data.mjs');
  for(const project of projects){
    const book=binding.namespace.makeBook(project);let meshes=0,hingeMeshes=0;
    book.group.traverse(o=>{if(o.isMesh){meshes++;assert.equal(o.userData.projectId,project.id);assert.equal(o.layers.mask,4);}});
    book.hinge.traverse(o=>{if(o.isMesh)hingeMeshes++;});
    assert.equal(book.hinge.parent,book.group);assert.ok(hingeMeshes>=3);
    assert.ok(meshes<=15,`${project.id}: ${meshes} meshes`);
    assert.ok(book.hinge.children.some(o=>o.isMesh&&o.material.map),'cover texture remains on the hinged board');
    assert.equal(book.hinge.rotation.y,0);
  }
});

test('cabinet doors keep their hinges, stay visible, and conceal every shelf slot before reordering',async()=>{
  const context2d=new Proxy({},{get:()=>()=>{},set:()=>true});
  const context=vm.createContext({console,document:{createElement:()=>({getContext:()=>context2d})},performance,URL});
  const modules=new Map();
  function load(file){
    if(modules.has(file))return modules.get(file);
    const module=new vm.SourceTextModule(fs.readFileSync(file,'utf8'),{context,identifier:file});modules.set(file,module);return module;
  }
  const catalogue=load(path.join(site,'project-cabinet-catalogue.js'));
  await catalogue.link((specifier,ref)=>load(specifier==='three'?path.join(site,'vendor/three/build/three.module.js'):specifier.startsWith('three/addons/')?path.join(site,'vendor/three/examples/jsm',specifier.slice(13)):path.resolve(path.dirname(ref.identifier),specifier)));
  await catalogue.evaluate();
  const THREE=modules.get(path.join(site,'vendor/three/build/three.module.js')).namespace;
  const {categories,filterProjects,shelfSlots}=await import('../Website/project-data.mjs');
  const bytes=fs.readFileSync(path.join(site,'project-assets/bookshelf-restored.glb'));
  const length=bytes.readUInt32LE(12),data=JSON.parse(bytes.subarray(20,20+length).toString()),bin=bytes.subarray(28+length);
  function values(id){
    const a=data.accessors[id],view=data.bufferViews[a.bufferView],components={SCALAR:1,VEC3:3}[a.type],ctor={5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
    const offset=(view.byteOffset||0)+(a.byteOffset||0),copy=Uint8Array.from(bin.subarray(offset,offset+a.count*components*ctor.BYTES_PER_ELEMENT));return new ctor(copy.buffer);
  }
  const nodes=data.nodes.map(n=>{
    const object=new THREE.Group();object.name=n.name;
    if(n.translation)object.position.fromArray(n.translation);if(n.rotation)object.quaternion.fromArray(n.rotation);if(n.scale)object.scale.fromArray(n.scale);if(n.matrix)new THREE.Matrix4().fromArray(n.matrix).decompose(object.position,object.quaternion,object.scale);
    if(n.mesh!==undefined)for(const p of data.meshes[n.mesh].primitives){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(values(p.attributes.POSITION),3));if(p.indices!==undefined)g.setIndex(new THREE.BufferAttribute(values(p.indices),1));const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial());m.layers.set(2);object.add(m);}
    return object;
  });
  data.nodes.forEach((n,i)=>n.children?.forEach(j=>nodes[i].add(nodes[j])));
  const installation=nodes.find(o=>o.name.includes('installation'));installation.position.set(0,0,0);installation.quaternion.identity();
  const cabinet=catalogue.namespace.makeCabinetCatalogue({categories,installation});
  installation.add(cabinet.group);
  const hinges=cabinet.doors.map(d=>d.hinge.position.clone());
  assert.equal(cabinet.progress,0);assert.equal(cabinet.targets.size,7);
  cabinet.setOpen(true);
  for(let frame=0;frame<90;frame++){
    cabinet.update(1/60);
    cabinet.doors.forEach((door,i)=>assert.ok(door.hinge.position.equals(hinges[i]),'hinges remain fixed'));
    cabinet.group.traverse(object=>assert.equal(object.visible,true,'no door component disappears'));
  }
  assert.equal(cabinet.progress,1);cabinet.group.updateMatrixWorld(true);
  const ray=new THREE.Raycaster();ray.layers.set(2);
  // Both shelf rows, including a full 24-book library and the meeting seam.
  for(const slot of [...shelfSlots(24),{x:0,y:1.15},{x:0,y:.65}]){
    for(const offset of [-.23,0,.23]){
      ray.set(new THREE.Vector3(slot.x,slot.y+offset,2),new THREE.Vector3(0,0,-1));
      assert.ok(ray.intersectObject(cabinet.group,true).some(h=>!h.object.material.transparent),`opaque cover at ${slot.x}, ${slot.y+offset}`);
    }
  }
  cabinet.setOpen(false);cabinet.update(1/60);
  const angle=cabinet.doors[0].hinge.rotation.y;
  cabinet.setOpen(true);cabinet.update(1/60);
  assert.ok(Math.abs(cabinet.doors[0].hinge.rotation.y-angle)<.25,'reversing a door is continuous');
  cabinet.setOpen(false);cabinet.update(0,true);
  assert.equal(cabinet.progress,0,'reduced motion reaches the same open pose');
  cabinet.group.traverse(object=>assert.equal(object.visible,true));
});
