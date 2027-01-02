import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepareGallery} from '../Website/library/gallery-warmup.mjs';

function harness() {
  const queue=[], compiled=[], uploaded=[];
  const cover={isCanvasTexture:true}, spine={isCanvasTexture:true};
  const books=[{materials:[{map:cover},{map:null}]},
    {materials:[{map:cover},{map:spine},{map:{isTexture:true}}]}];
  const renderer={
    target:'canvas', lost:false,
    extensions:{has:name=>name==='KHR_parallel_shader_compile'},
    getContext(){return {isContextLost:()=>this.lost};},
    getRenderTarget(){return this.target;},
    setRenderTarget(value){this.target=value;},
    async compileAsync(object,camera){compiled.push([object,camera,this.target]);},
    initTexture(map){uploaded.push(map);}
  };
  const start=()=>prepareGallery({renderer,scene:'room',effects:'effects',
    camera:'camera',target:'linear',books,schedule:f=>queue.push(f)});
  return {queue,compiled,uploaded,cover,spine,renderer,start};
}

test('parallel compilation starts before the first draw and yields between unique uploads', async () => {
  const {start,queue,compiled,uploaded,cover,spine,renderer}=harness();
  start();
  assert.deepEqual(compiled,[['room','camera','linear'],['effects','camera','linear']]);
  assert.equal(renderer.target,'canvas');
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(uploaded,[]);
  queue.shift()();
  assert.deepEqual(uploaded,[cover]);
  queue.shift()();
  assert.deepEqual(uploaded,[cover,spine]);
  for (const tick of queue) tick();
  assert.deepEqual(uploaded,[cover,spine]);
});

test('serial drivers poll without blocking between programs and skip whole subtrees', () => {
  const {queue,compiled,renderer,uploaded,cover}=harness();
  const cold={isMesh:true,children:[],material:{}};
  const warm={...cold};
  const parent={...cold,children:[cold,warm]};
  const scene={traverse(f){[parent,warm,cold].forEach(f);}};
  renderer.extensions.has=()=>false;
  let busy=true,deleted=0;
  const gl={TIMEOUT_EXPIRED:1,WAIT_FAILED:2,isContextLost:()=>false,
    fenceSync:()=>({}),flush(){},deleteSync(){deleted++;},
    clientWaitSync(fence,flags,timeout){assert.equal(timeout,0);return busy?1:0;}};
  renderer.getContext=()=>gl;
  renderer.info={programs:compiled};
  renderer.compile=(mesh,camera,room)=>compiled.push([mesh,room,renderer.target]);
  let moving=true;
  prepareGallery({renderer,scene,effects:'bloom',camera:'camera',target:'linear',moving:()=>moving,active:()=>false,
    books:[{group:scene,folio:{pages:[cold]},materials:[{map:cover}]}],schedule:f=>queue.push(f)});
  queue.shift()();
  moving=false;
  assert.deepEqual(compiled,[]);
  queue.shift()();
  queue.shift()();
  assert.equal(compiled.length,1);
  busy=false;
  while (queue.length) {
    queue.shift()();
    assert.equal(renderer.target,'canvas');
  }
  assert.equal(deleted,2);
  assert.deepEqual(compiled,[[cold,scene,'linear'],[warm,scene,'linear'],['bloom',undefined,'linear']]);
  assert.deepEqual(uploaded,[cover]);
});

test('arriving at the shelf ends serial warmup without blocking texture uploads', () => {
  const {queue,compiled,renderer,uploaded,cover}=harness();
  renderer.extensions.has=()=>false;
  renderer.compile=()=>compiled.push('unexpected');
  prepareGallery({renderer,scene:{},effects:{},camera:{},target:'linear',
    moving:()=>true,active:()=>true,books:[{materials:[{map:cover}]}],
    schedule:f=>queue.push(f)});
  queue.shift()();
  assert.deepEqual(compiled,[]);
  assert.deepEqual(uploaded,[]);
  queue.shift()();
  assert.deepEqual(uploaded,[cover]);
});

test('lost contexts or unavailable background compilation leave drawing in control', async () => {
  for (const failure of ['sync','async','lost']) {
    const {start,queue,uploaded,renderer}=harness();
    if (failure==='sync') renderer.compileAsync=()=>{throw Error('Unavailable');};
    if (failure==='async') renderer.compileAsync=()=>Promise.reject(Error('Unavailable'));
    start();
    await new Promise(resolve=>setImmediate(resolve));
    if (failure==='lost') renderer.lost=true;
    while (queue.length) queue.shift()();
    assert.deepEqual(uploaded,[]);
    assert.equal(renderer.target,'canvas');
  }
});
