import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

let source,stock;
export async function preloadHandcraftedFolio(){
  if(source&&stock)return;
  const [data,paper]=await Promise.all([
    fetch(new URL('../project-assets/handcrafted-folio.json',import.meta.url)).then(r=>{if(!r.ok)throw Error('Handcrafted folio could not load');return r.json();}),
    new THREE.TextureLoader().loadAsync(new URL('../project-assets/cotton-paper.png',import.meta.url).href)
  ]);
  source=data;stock=paper;stock.colorSpace=THREE.SRGBColorSpace;stock.anisotropy=8;
}
export function paperStock(){return stock?.image;}

// Topology, UV coordinates and relaxed-page shapes come directly from Blender.
// Only project-specific ink is composed at runtime. Every page stays on its hinge.
export function createHandcraftedFolio({group,hinge,width,height,leather,leftMap,rightMap,hasVideo=false}){
  if(!source)throw Error('Preload the Blender folio before creating a binding');
  const sX=width/source.dimensions.width,sY=height/source.dimensions.height;
  const grouped=new Map();
  for(const p of source.parts){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(p.positions,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(p.uv,2));g.computeVertexNormals();
    if(p.opened){
      const opened=new THREE.BufferGeometry();opened.setAttribute('position',new THREE.Float32BufferAttribute(p.opened,3));opened.computeVertexNormals();
      g.morphAttributes.position=[opened.attributes.position];g.morphAttributes.normal=[opened.attributes.normal];
    }
    g.scale(sX,sY,1);
    const key=p.side+':'+p.kind+':'+(p.opened?'morph':'static');
    if(!grouped.has(key))grouped.set(key,{side:p.side,kind:p.kind,geometries:[]});
    grouped.get(key).geometries.push(g);
  }
  const stockMap=stock.clone();stockMap.needsUpdate=true;
  leftMap ??= stockMap;
  rightMap ??= stockMap;
  const materials={
    paper:new THREE.MeshStandardMaterial({color:'#a69370',map:stockMap,roughness:.98,side:THREE.DoubleSide}),
    leather,
    thread:new THREE.MeshStandardMaterial({color:'#8b7654',roughness:.96}),
    corner:new THREE.MeshStandardMaterial({color:'#987747',roughness:.64,metalness:.55}),
  };
  const pages=[],relaxed=[];
  for(const {side,kind,geometries} of grouped.values()){
    const geometry=geometries.length===1?geometries[0]:mergeGeometries(geometries);
    if(geometries.length>1)geometries.forEach(g=>g.dispose());
    const material=kind==='page'?new THREE.MeshStandardMaterial({
      map:side==='left'?leftMap:rightMap,roughness:.96,metalness:0,
      bumpMap:stockMap,bumpScale:.00035,side:THREE.DoubleSide,
      emissive:'#bba47b',emissiveMap:side==='left'?leftMap:rightMap,emissiveIntensity:.12
    }):materials[kind];
    const mesh=new THREE.Mesh(geometry,material);mesh.name=`Blender folio · ${side} ${kind}`;
    if(kind==='corner')mesh.visible=hasVideo;
    mesh.layers.set(2);(side==='left'?hinge:group).add(mesh);
    if(mesh.morphTargetInfluences)relaxed.push(mesh);
    if(kind==='page')pages.push(mesh);
  }
  return {pages,update(progress){
    const t=THREE.MathUtils.clamp((progress-.58)/.42,0,1),ease=t*t*(3-2*t);
    relaxed.forEach(m=>m.morphTargetInfluences[0]=ease);
  }};
}
