import test from 'node:test';
import assert from 'node:assert/strict';
import {projects,categories,filterProjects,shelfSlots,settleHeight} from '../Website/project-data.mjs';
import {bookPose,adjacentIndex,resolveSelection,cameraJourneyPose} from '../Website/project-motion.mjs';
import {SHELF_CAPACITY,bookDimensions,cataloguePage,searchProjects,youtubeId} from '../Website/project-catalogue.mjs';
import {sections,collectionProjects} from '../Website/library/collection-index.mjs';

test('each category returns only its projects, with no duplicates',()=>{
  assert.equal(new Set(projects.map(p=>p.id)).size,projects.length);
  for(const category of categories){
    const filtered=filterProjects(category.id);
    assert.ok(filtered.length>0);
    assert.equal(new Set(filtered.map(p=>p.id)).size,filtered.length);
    assert.ok(filtered.every(p=>category.id==='all'||(category.id==='awarded'?p.honor:p.categories.includes(category.id))));
  }
  assert.deepEqual(filterProjects('ml').map(p=>p.id),['guardian-angel','gta-vi','hope-harvest','equialgo','atelier','ageii','motionbound','optiframe']);
});
test('the original seventeen volumes and Hope Harvest fit on two shelves',()=>{
  const selected=['hope-harvest','walkway','gta-vi','guardian-angel','ageii','motionbound','youmii','livejam','bartr','atelier','optiframe','equialgo','crest','neon-cat','ethereal-bow','mathwebsite','overcomplicate-it','alloprof-activity-studio'];
  assert.deepEqual(projects.map(p=>p.id).sort(),selected.sort());
  const slots=shelfSlots(projects.length);
  assert.equal(slots.filter(s=>s.row===0).length,9);
  assert.equal(slots.filter(s=>s.row===1).length,9);
  assert.equal(cataloguePage(projects).pages,1);
});
test('recognized projects lead the shelf and retain exact distinctions in search and shared links',()=>{
  const recognized=collectionProjects('awarded');
  assert.equal(sections[0].id,'awarded');
  assert.deepEqual(projects.slice(0,recognized.length),recognized);
  assert.deepEqual(Object.fromEntries(recognized.map(p=>[p.id,p.honor.label])),{
    'guardian-angel':'Best Use of ElevenLabs',crest:'3rd · Brim Financial Challenge',
    'gta-vi':'2nd overall',bartr:'1st overall · Best UI/UX',walkway:'Best Pitch',
    'hope-harvest':'3rd overall',equialgo:'Top 4 finalist'
  });
  assert.equal(recognized.find(p=>p.id==='equialgo').honor.kind,'finalist');
  for(const p of recognized){
    assert.deepEqual(resolveSelection(projects,categories,'awarded',p.id),{category:'awarded',projectId:p.id});
  }
  for(const [query,id] of [['Women 2026','hope-harvest'],['16 pitch','walkway'],['equialgo finalist','equialgo'],['applETS 2026','gta-vi']]){
    assert.deepEqual(searchProjects(recognized,query).map(p=>p.id),[id]);
  }
  assert.deepEqual(resolveSelection(projects,categories,'awarded','youmii'),{category:'all',projectId:'youmii'});
});
test('every filter arrangement fits the cabinet without book overlap',()=>{
  for(let count=1;count<=SHELF_CAPACITY;count++){
    const slots=shelfSlots(count);assert.equal(slots.length,count);
    for(const a of slots){assert.ok(a.x-.054>=-.96);assert.ok(a.x+.054<=.96);assert.ok(a.y+.27<1.57);}
    for(let i=0;i<slots.length;i++)for(let j=i+1;j<slots.length;j++){
      if(slots[i].y===slots[j].y)assert.ok(Math.abs(slots[i].x-slots[j].x)>.108);
    }
  }
});
test('respawn drops exactly two centimetres and never penetrates the shelf',()=>{
  assert.equal(settleHeight(0),.02);assert.ok(Math.abs(settleHeight(1))<1e-12);
  for(let i=0;i<=100;i++)assert.ok(settleHeight(i/100)>=-1e-12);
});
test('project descriptions have provenance and safe external links',()=>{
  for(const p of projects){assert.ok(p.source);assert.ok(p.summary);assert.ok(p.features.length);assert.ok(p.categories.every(id=>categories.some(c=>c.id===id)));for(const l of p.links)assert.equal(new URL(l.url).protocol,'https:');}
});

test('every book returns exactly to its own slot after reversing an interrupted opening',()=>{
  for(const base of shelfSlots(projects.length)){
    const pose=bookPose(base,Math.PI/2,0);
    assert.deepEqual([pose.x,pose.y,pose.z],[base.x,base.y,base.z]);
    assert.equal(pose.rotation,Math.PI/2);assert.ok(pose.hinge===0);assert.equal(pose.scale,1);
    for(let i=0;i<=100;i++){
      const step=bookPose(base,Math.PI/2,i/100);
      assert.ok(Object.values(step).every(Number.isFinite));
      assert.ok(step.y>=base.y-1e-9);assert.ok(step.z>=base.z);
      // The front cover must clear the cabinet face before it swings open.
      if(step.reveal>0)assert.ok(step.z>.45);
    }
    const open=bookPose(base,Math.PI/2,1);
    assert.ok(Math.abs(open.x)<1e-12);assert.ok(Math.abs(open.y-1.46)<1e-12);assert.ok(Math.abs(open.z-2.12)<1e-12);
    assert.equal(open.hinge,-Math.PI);assert.equal(open.scale,1.8);
  }
});

test('a large catalogue is paged without losing or duplicating any project',()=>{
  for(const count of [0,1,24,25,48,73,120]){
    const items=Array.from({length:count},(_,i)=>({id:String(i)}));const all=[];
    for(let n=0;n<cataloguePage(items).pages;n++){const page=cataloguePage(items,n);assert.ok(page.items.length<=24);all.push(...page.items);}
    assert.deepEqual(all,items);assert.equal(cataloguePage(items,999).page,cataloguePage(items).pages-1);assert.equal(cataloguePage(items,-9).page,0);
  }
  assert.throws(()=>shelfSlots(25),RangeError);
});
test('spine-out books leave the cabinet before they rotate or open',()=>{
  const base=shelfSlots(24)[0];
  for(let i=0;i<=1000;i++){
    const t=i/1000,p=bookPose(base,Math.PI/2,t);
    if(t<=.34)assert.equal(p.rotation,Math.PI/2);
    if(p.rotation<Math.PI/2)assert.ok(p.z-.36>.38,'the whole closed book is clear of the cabinet face');
    if(p.reveal>0)assert.ok(Math.abs(p.rotation)<.001,'the cover opens after facing the reader');
  }
});
test('video inputs accept YouTube IDs and canonical URLs, never arbitrary embeds',()=>{
  const id='abcdefghijk';for(const input of [id,`https://youtu.be/${id}`,`https://www.youtube.com/watch?v=${id}`,`https://www.youtube.com/embed/${id}`])assert.equal(youtubeId(input),id);
  for(const input of [null,'', 'javascript:alert(1)','https://youtube.com.evil.test/watch?v=abcdefghijk','https://example.com/embed/abcdefghijk','abcdefghijk-extra','http://youtu.be/abcdefghijk'])assert.equal(youtubeId(input),null);
});
test('the index searches project names, technologies and accented text',()=>{
  assert.deepEqual(searchProjects(projects,'DEIMv2').map(p=>p.id),['gta-vi']);assert.deepEqual(searchProjects(projects,'defi').map(p=>p.id),['atelier']);assert.equal(searchProjects(projects,'nonsense').length,0);
  for(const query of ['Juredige','JuRédige','Atelier des actes'])assert.deepEqual(searchProjects(projects,query).map(p=>p.id),['atelier']);
  for(const query of ['Alloprof','McKinsey','Pizza Party Studio','Classroom Lens'])assert.deepEqual(searchProjects(projects,query).map(p=>p.id),['alloprof-activity-studio']);
  assert.equal(projects.find(p=>p.id==='atelier').title,'JuRédige');
  for(const p of projects){const d=bookDimensions(p);assert.ok(d.height<.55);assert.equal(d.thickness,.108);}
});

test('opening trajectory stays continuous across extraction and cover rotation',()=>{
  const base=shelfSlots(6)[5];let previous=bookPose(base,0,0);
  for(let i=1;i<=1000;i++){
    const current=bookPose(base,0,i/1000);
    assert.ok(Math.hypot(current.x-previous.x,current.y-previous.y,current.z-previous.z)<.01);
    assert.ok(Math.abs(current.hinge-previous.hinge)<.02);
    previous=current;
  }
});

test('close-library books keep camera clearance and return without a jump',()=>{
  const framing={depth:1.10,scale:1.35,height:1.43};
  for(const base of [{x:-.615,y:1.425,z:0},{x:.305,y:.795,z:0}]){
    let previous=bookPose(base,Math.PI/2,0,framing);
    for(let i=1;i<=1000;i++){
      const p=bookPose(base,Math.PI/2,i/1000,framing);
      assert.ok(Math.hypot(p.x-previous.x,p.y-previous.y,p.z-previous.z)<.01);
      // Even the full binding depth leaves over a metre before the close camera.
      assert.ok(p.z+.34*p.scale<2.90-1);
      if(p.reveal>0)assert.ok(p.z-.34*p.scale>.38,'cover clears the cabinet before opening');
      previous=p;
    }
    const returned=bookPose(base,Math.PI/2,0,framing);
    assert.deepEqual([returned.x,returned.y,returned.z],[base.x,base.y,base.z]);
    assert.equal(returned.scale,1);
  }
});

test('keyboard browsing starts at either end and wraps without skipping a book',()=>{
  assert.equal(adjacentIndex(-1,1,6),0);assert.equal(adjacentIndex(-1,-1,6),5);
  assert.equal(adjacentIndex(5,1,6),0);assert.equal(adjacentIndex(0,-1,6),5);
  assert.equal(adjacentIndex(0,1,1),0);assert.equal(adjacentIndex(-1,1,0),-1);
});

test('shared project links recover from stale filters and invalid IDs',()=>{
  assert.deepEqual(resolveSelection(projects,categories,'ml','livejam'),{category:'all',projectId:'livejam'});
  assert.deepEqual(resolveSelection(projects,categories,'ml','gta-vi'),{category:'ml',projectId:'gta-vi'});
  assert.deepEqual(resolveSelection(projects,categories,'bad','bad'),{category:'all',projectId:null});
});

test('desk-to-library travel is reversible and continuous at the pullback handoff',()=>{
  const start={position:[-.037,2.121,1.028],target:[-.037,.121,1.028],fov:28};
  const end={position:[.31,1.66,1.31],target:[-2.15,1.29,-1.15],fov:46};
  assert.deepEqual(cameraJourneyPose(start,end,0),start);
  const arrived=cameraJourneyPose(start,end,1);
  assert.ok(arrived.position.every((v,i)=>Math.abs(v-end.position[i])<1e-12));
  assert.ok(arrived.target.every((v,i)=>Math.abs(v-end.target[i])<1e-12));
  let previous=cameraJourneyPose(start,end,0);
  for(let i=1;i<=1000;i++){const p=cameraJourneyPose(start,end,i/1000);assert.ok(p.position.every(Number.isFinite));assert.ok(Math.hypot(...p.position.map((v,j)=>v-previous.position[j]))<.025);assert.ok(Math.hypot(...p.target.map((v,j)=>v-previous.target[j]))<.025);previous=p;}
  const clear=cameraJourneyPose(start,end,.38);assert.ok(clear.position[1]>2.7);assert.ok(clear.position[2]>2.8);
  assert.deepEqual(cameraJourneyPose(start,end,0),start);
});
