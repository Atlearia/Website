import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fittedWallName } from './room-layout.mjs';

// Fit the existing room wall, preserving its original atlas and lighting.
// The wall remains the same persistent object during every camera transition.
export function installLibraryAlcove(scene,asset){
  const wall=scene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(fittedWallName))||scene.getObjectByName(fittedWallName);
  const fitted=asset.getObjectByName(THREE.PropertyBinding.sanitizeNodeName('ENV-Library alcove shell'))||asset.getObjectByName('ENV-Library alcove shell');
  if(!wall?.isMesh||!fitted?.isMesh)throw Error('The library alcove wall could not be matched to the room.');
  scene.updateMatrixWorld(true);asset.updateMatrixWorld(true);
  const transform=wall.matrixWorld.clone().invert().multiply(fitted.matrixWorld);
  const geometry=fitted.geometry.clone().applyMatrix4(transform);
  if(!geometry.attributes.uv)throw Error('The fitted room wall is missing its original texture coordinates.');
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  wall.geometry.dispose();wall.geometry=geometry;
  fitted.geometry.dispose();
  for(const material of Array.isArray(fitted.material)?fitted.material:[fitted.material])material.dispose();
  wall.userData.libraryAlcove=true;
}

export function consolidate(root, clips) {
  root.updateMatrixWorld(true);
  const animated = new Set(clips.flatMap(c => c.tracks.map(t => t.name.split('.')[0])));
  const groups = new Map();
  root.traverse(o => {
    if (!o.isMesh || Array.isArray(o.material) || animated.has(o.name) || o.morphTargetInfluences || /Unfurling|button|action|pagination/i.test(o.name)) return;
    let anchor=o.parent;
    while (anchor.parent && anchor!==root && !animated.has(anchor.name)) anchor=anchor.parent;
    const key=anchor.uuid+o.material.uuid;
    if(!groups.has(key)) groups.set(key,{anchor,material:o.material,meshes:[]});
    groups.get(key).meshes.push(o);
  });
  for(const {anchor,material,meshes} of groups.values()) {
    if(meshes.length<2) continue;
    const inverse=anchor.matrixWorld.clone().invert();
    // Keep Blender's shared vertices. Expanding every triangle corner before
    // merging costs both memory and vertex shader work on the carved cabinet.
    // Three requires matching index modes within a single batch.
    const indexed=meshes.every(o=>o.geometry.index);
    const geometries=meshes.map(o=>{
      const g=!indexed&&o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
      for(const name of Object.keys(g.attributes)) if(!['position','normal','uv'].includes(name))g.deleteAttribute(name);
      if(!g.attributes.uv)g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2),2));
      return g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse,o.matrixWorld));
    });
    const merged=mergeGeometries(geometries,false);
    geometries.forEach(g=>g.dispose());
    if(!merged)continue;
    const mesh=new THREE.Mesh(merged,material);mesh.name='Archive detail '+material.name;anchor.add(mesh);
    meshes.forEach(o=>o.removeFromParent());
  }
}
