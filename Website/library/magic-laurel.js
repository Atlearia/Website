import * as T from 'three';

let leafSource;
export async function preloadMagicLaurel(){
  if(leafSource)return;
  const response=await fetch('./project-assets/magic-laurel-leaf.json');
  if(!response.ok)throw Error('The magical laurel leaf could not load.');
  leafSource=await response.json();
}

// Blender-sculpted leaves fitted as shallow inlays in the binding and award page.
// Each mark stays on its own surface throughout the existing cover animation.
export function createMagicLaurel(book){
  if(!leafSource)throw Error('Preload the magical laurel before creating books.');
  const root=new T.Group();root.name='Award laurel · spine inlay';book.group.add(root);
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(leafSource.positions,3));geometry.setIndex(leafSource.indices);geometry.scale(.54,.82,.7);geometry.computeVertexNormals();
  const material=new T.MeshStandardMaterial({color:'#c3a66a',metalness:.4,roughness:.54,emissive:'#d4a553',emissiveIntensity:.36,side:T.DoubleSide,transparent:true,depthWrite:false});
  const poses=[];
  for(const side of [-1,1])for(let i=0;i<9;i++)for(const rank of [0,1]){
    const a=.08+i*.172;
    poses.push({x:side*.060*Math.sin(a),y:.030*(1-Math.cos(a)),z:Math.sin(a)*.002,
      angle:side*(-Math.PI/2+a*.78+(rank? .78:-.65)),scale:(.49+Math.sin((i+1)/10*Math.PI)*.12)*(rank?.76:1),i,side});
  }
  // Only the colour shimmers. Fixed local transforms let Three cull each
  // inlay against the camera as the book and its hinge move around the room.
  const leaves=new T.InstancedMesh(geometry,material,poses.length);
  const pose=new T.Object3D(),color=new T.Color();
  poses.forEach((p,j)=>{
    pose.position.set(p.x,p.y,p.z);pose.rotation.set(0,0,p.angle);
    pose.scale.setScalar(p.scale);pose.updateMatrix();leaves.setMatrixAt(j,pose.matrix);
  });
  leaves.computeBoundingSphere();
  root.position.set(-.0105,book.height*.29,0);root.rotation.set(0,-Math.PI/2,0);root.scale.set(.76,.70,.14);
  root.add(leaves);
  const stemPoints=[];
  for(const side of [-1,1])for(let i=0;i<28;i++){
    for(const a of [i/28*1.50,(i+1)/28*1.50])stemPoints.push(new T.Vector3(side*.060*Math.sin(a),.030*(1-Math.cos(a)),Math.sin(a)*.002));
  }
  const stem=new T.LineSegments(new T.BufferGeometry().setFromPoints(stemPoints),new T.LineBasicMaterial({color:'#ad925b',transparent:true,opacity:.32}));root.add(stem);
  // A diffuse aureole follows the branches, rather than a circular badge.
  // World-sized geometry keeps the glow legible in both the shelf and close-up.
  const aureole=new T.Mesh(new T.PlaneGeometry(.19,.115),new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    uniforms:{strength:{value:.045}},
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 vUv;uniform float strength;void main(){
      vec2 p=(vUv-.5)*vec2(.19,.115)+vec2(0.,.027);
      float x=abs(p.x),a=asin(clamp(x/.060,0.,1.));
      float y=.030*(1.-cos(a));float d=p.y-y;
      float haze=exp(-d*d/.000085)*(1.-smoothstep(.060,.083,x))*smoothstep(.003,.017,x);
      gl_FragColor=vec4(1.,.43,.065,haze*strength);
    }
    `
  }));aureole.position.set(0,.027,-.008);root.add(aureole);
  root.traverse(o=>{o.layers.set(2);o.userData.projectId=book.project?.id;});
  // The leaves open their book; diffuse light ignores hits.
  root.traverse(o=>{if(o!==leaves)o.raycast=()=>{};});
  const fittings=[];
  let elapsed=0,previousShimmer;
  function update({time=elapsed,hover=0,reveal=0,reduced=false,dissolve=0}={}){
    elapsed=time;const t=reduced?0:time,h=T.MathUtils.clamp(hover,0,1);
    const u=T.MathUtils.clamp((reveal-.30)/.70,0,1),r=u*u*u*(u*(u*6-15)+10);
    root.visible=dissolve<.995;for(const fitting of fittings)fitting.visible=root.visible&&(!book.reading||!fitting.name.includes('inside'));
    material.opacity=.94*(1-dissolve);
    const amplitude=reduced?0:.035*r+h*.025;
    if(amplitude!==0||previousShimmer!==0){
      const sweep=(t*.14)%1;
      poses.forEach((p,j)=>{
        const distance=Math.abs(p.i/9-sweep),shimmer=Math.exp(-distance*distance*70)*amplitude;
        color.setRGB(.84+shimmer,.75+shimmer,.54+shimmer*.6);leaves.setColorAt(j,color);
      });
      leaves.instanceColor.needsUpdate=true;
      previousShimmer=amplitude;
    }
    material.emissiveIntensity=1.12+r*.25+h*.38;
    stem.material.opacity=(.38+r*.14)*(1-dissolve);
    aureole.material.uniforms.strength.value=(.18+r*.035+h*.07)*(1-dissolve);
  }
  update();
  function fit(name,position,rotation,scale){
    const fitting=root.clone(true);fitting.name=name;fitting.position.set(...position);fitting.rotation.set(...rotation);fitting.scale.set(...scale);
    fitting.traverse(o=>{if(o.isInstancedMesh){o.instanceMatrix=leaves.instanceMatrix;o.instanceColor=leaves.instanceColor;}else o.raycast=()=>{};});
    book.hinge.add(fitting);fittings.push(fitting);
  }
  fit('Award laurel · cover inlay',[book.width/2,book.height*.30,.054],[0,0,0],[1.64,1.12,.14]);
  fit('Award laurel · inside inscription',[book.width/2,-book.height*.32,book.folio?-.001:.0062],[0,Math.PI,0],[.94,.78,.08]);
  return {root,update,dispose(){root.removeFromParent();fittings.forEach(f=>f.removeFromParent());geometry.dispose();material.dispose();stem.geometry.dispose();stem.material.dispose();aureole.geometry.dispose();aureole.material.dispose();}};
}
