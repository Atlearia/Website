import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRoomModels, models, sceneUrl, roomTexturePlugin } from '../Website/scene-assets.mjs';

test('room downloads start together, exclude the loom and use decoded sizes for progress', async () => {
  const keys = ['room', 'wall', 'cabinet', 'stand'];
  const manifest = Object.fromEntries(keys.map((key, i) => [
    models[key], {file: 'export-' + i + '.glb', size: (i+1)*100}
  ]));
  const pending = new Map(), progress = [];
  const loader = {loadAsync(url, report) {
    return new Promise(resolve => pending.set(url, {report, resolve}));
  }};
  const ready = loadRoomModels(loader, (...values) => progress.push(values), manifest);
  assert.deepEqual([...pending.keys()], keys.map((_, i) => './export-' + i + '.glb'));
  pending.get('./export-0.glb').report({loaded:40,total:50});
  pending.get('./export-2.glb').report({loaded:75,total:0});
  pending.get('./export-0.glb').report({loaded:60,total:50});
  assert.deepEqual(progress, [[40,1000],[115,1000],[135,1000]]);
  for (const key of keys.toReversed()) {
    const file = models[key];
    const request = pending.get(sceneUrl(file, manifest));
    request.report({loaded:manifest[file].size,total:0});
    request.resolve(key);
  }
  assert.deepEqual(progress.at(-1), [1000,1000]);
  assert.deepEqual(await ready, {room:'room',wall:'wall',cabinet:'cabinet',stand:'stand'});
});

test('preview handles unknown sizes, optional contact failure and required model failure', async t => {
  t.mock.method(console,'warn',()=>{});
  const requests = [];
  const loader = {async loadAsync(url, report) {
    report({loaded:12,total:0});
    if (url === './' + models.stand) throw Error('stand unavailable');
    return url;
  }};
  const result = await loadRoomModels(loader, (...args)=>requests.push(args));
  assert.equal(result.stand, null);
  assert.equal(result.wall, './' + models.wall);
  assert.deepEqual(requests.at(-1), [48,0]);
  await assert.rejects(loadRoomModels({
    async loadAsync(url) {
      if (url === './' + models.wall) throw Error('wall unavailable');
    }
  },()=>{}), /wall unavailable/);
});

test('room decoding bounds concurrent work and releases only superseded bitmaps', async () => {
  const closed = [], resized = [];
  let active = 0, peak = 0;
  const parser = {
    json: {materials: [
      {pbrMetallicRoughness: {baseColorTexture: {index:0}}, normalTexture:{index:1}},
      {emissiveTexture:{index:2}, extensions:{KHR_materials_specular:{specularColorTexture:{index:3}}}},
    ]},
    async loadTextureImage(index) {
      peak = Math.max(peak, ++active);
      await new Promise(resolve=>setImmediate(resolve));
      active--;
      return {image:{index, close(){closed.push(index);}}};
    },
  };
  roomTexturePlugin(texture=>{
    const {index} = texture.image;
    if(index !== 1) {
      resized.push(index);
      texture.image = {index, small:true};
    }
  })(parser).beforeRoot();
  const maps = await Promise.all([0,1,2,3].map(i=>parser.loadTextureImage(i)));
  assert.equal(peak,2);
  assert.deepEqual(resized,[0,2]);
  assert.deepEqual(closed,resized);
  assert.deepEqual(maps.map(m=>!!m.image.small),[true,false,true,false]);
});
