import test from 'node:test';
import assert from 'node:assert/strict';
import {uniformSlots,DIMENSIONS,CAPACITY} from '../Website/library/project-shelf-layout.mjs';
import {cataloguePage} from '../Website/project-catalogue.mjs';
test('all shelf capacities preserve uniform size, clearances and cabinet fit',()=>{
 assert.deepEqual(DIMENSIONS,{width:.34,height:.49,thickness:.108});
 for(let n=0;n<=CAPACITY;n++){
  const slots=uniformSlots(n);assert.equal(slots.length,n);
  for(const s of slots){assert.equal(s.height,196);assert.equal(s.width,43.2);assert.ok(s.px-s.width/2>390&&s.px+s.width/2<1030);assert.ok(s.foot-s.height>=300);}
  for(const row of [0,1]){const a=slots.filter(s=>s.row===row);for(let i=1;i<a.length;i++){assert.ok(a[i].px-a[i-1].px>a[i].width);assert.equal(a[i].foot,a[i-1].foot);}}
 }
 assert.throws(()=>uniformSlots(25),RangeError);
});
test('larger portfolios use complete shelf sets without shrinking or losing books',()=>{
 const projects=Array.from({length:73},(_,id)=>({id}));let found=[];
 for(let p=0;p<4;p++){const slice=cataloguePage(projects,p,CAPACITY);found.push(...slice.items);assert.equal(uniformSlots(slice.items.length).length,slice.items.length);assert.equal(slice.pages,4);}
 assert.deepEqual(found,projects);
});
