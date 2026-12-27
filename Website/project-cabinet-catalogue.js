import * as THREE from 'three';

// Joinery, hinges, handles and the category roller are authored in Blender.
// Only live lettering and accessible hit targets are supplied by the site.
export function makeCabinetCatalogue({categories,installation}) {
  const group=new THREE.Group();group.name='Cabinet category doors';
  const targets=new Map();
  const brass=new THREE.MeshStandardMaterial({color:0xa98945,metalness:.8,roughness:.55,emissive:0xd4a75b});
  const doors=[-1,1].map(side=>{
    const hinge=installation.getObjectByName(side<0?'ACT-LeftDoor':'ACT-RightDoor');
    if(!hinge)throw Error('The modeled cabinet door is missing.');
    group.add(hinge);hinge.traverse(o=>{o.userData.catalogueAction='panel';});
    return {hinge,side,x:-side*.46};
  });
  const drum=installation.getObjectByName('ACT-CategoryDrum');
  if(!drum)throw Error('The modeled category roller is missing.');
  function inscription(parent,w,h,x,y,z,action){
    const canvas=document.createElement('canvas');canvas.width=1536;canvas.height=Math.round(1536*h/w);
    const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
    const material=new THREE.MeshStandardMaterial({map:texture,transparent:true,roughness:.8,metalness:.18,depthWrite:false,emissive:0xe0bb78,emissiveMap:texture,emissiveIntensity:.18});
    const surface=new THREE.Mesh(new THREE.PlaneGeometry(w,h),material);surface.position.set(x,y,z);surface.layers.set(2);
    if(action)surface.userData.catalogueAction=action;parent.add(surface);
    return {surface,canvas,texture,material};
  }
  function lettering(label,value,selected=false){
    const c=label.canvas,ctx=c.getContext('2d');ctx.clearRect(0,0,c.width,c.height);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=selected?'#ffe5ab':'#e4cd9f';
    ctx.shadowColor='#140e06';ctx.shadowOffsetY=2;ctx.shadowBlur=1;
    ctx.font=Math.round(c.height*.58)+'px Georgia';ctx.fillText(value,c.width/2,c.height*.51,c.width*.94);label.texture.needsUpdate=true;
  }
  const title=inscription(group,1.62,.165,0,1.825,.222,'toggle');lettering(title,'Choose a category');
  targets.set('toggle',{object:group,center:[0,1.825,.225],width:1.75,height:.185});
  const cells=categories.map((category,i)=>{
    const {hinge,x}=doors[i%2],y=.35-Math.floor(i/2)*.35;
    const label=inscription(hinge,.681,.124,x,y+.009,.044,category.id);
    const marker=brass.clone(),dot=new THREE.Mesh(new THREE.SphereGeometry(.006,10,6),marker);dot.position.set(x,y-.099,.045);dot.layers.set(2);dot.userData.catalogueAction=category.id;hinge.add(dot);
    targets.set(category.id,{object:hinge,center:[x,y,.048],width:.728,height:.272});
    const angle=i*Math.PI/3,roller=inscription(drum,1.10,.074,0,.0646*Math.sin(angle),.0646*Math.cos(angle));roller.surface.rotation.x=-angle;lettering(roller,category.label);
    return {category,label,marker};
  });
  let progress=0,wantedOpen=false,hover=null,selection='all',drumTarget=0;
  function select(id){
    selection=id;
    const angle=Math.max(0,categories.findIndex(c=>c.id===id))*Math.PI/3;
    drumTarget=drum.rotation.x+Math.atan2(Math.sin(angle-drum.rotation.x),Math.cos(angle-drum.rotation.x));
    for(const cell of cells){const chosen=cell.category.id===id;lettering(cell.label,cell.category.label,chosen);cell.marker.color.set(chosen?0xd8b975:0x604b2c);cell.marker.emissiveIntensity=chosen?.35:0;}
  }
  function update(dt,reduced=false){
    const before=progress;
    progress=reduced?Number(wantedOpen):THREE.MathUtils.damp(progress,Number(wantedOpen),7,Math.min(dt,.05));
    if(Math.abs(progress-Number(wantedOpen))<.001)progress=Number(wantedOpen);
    for(const {hinge,side} of doors)hinge.rotation.set(0,side*(1-progress)*Math.PI*.64,0);
    drum.rotation.x=reduced?drumTarget:THREE.MathUtils.damp(drum.rotation.x,drumTarget,9,Math.min(dt,.05));
    title.material.emissiveIntensity=hover==='toggle'?.5:.18;
    for(const cell of cells)cell.label.material.emissiveIntensity=hover===cell.category.id?.65:cell.category.id===selection?.3:.15;
    return before!==progress;
  }
  select('all');update(0,true);
  return {group,doors,targets,select,update,setOpen(value){wantedOpen=value;},setHover(value){hover=value;},get progress(){return progress;}};
}
