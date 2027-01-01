import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';
import { optimizeModel } from '../scripts/optimize-models.mjs';
import { MeshoptDecoder } from '../Website/vendor/three/examples/jsm/libs/meshopt_decoder.module.js';
import { MeshoptDecoder as fallback } from '../Website/node_modules/meshoptimizer/meshopt_decoder_reference.js';
import { fittedWallName, replacedRoomNodes } from '../Website/room-layout.mjs';

const sharp = createRequire(new URL('../Website/package.json', import.meta.url))('sharp');
const read = file => readFileSync(new URL('../Website/' + file, import.meta.url));

function parse(bytes) {
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  const size = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.subarray(20, 20 + size));
  const binary = bytes.subarray(28 + size);
  assert.equal(binary.length, Math.ceil(json.buffers[0].byteLength / 4) * 4);
  const views = json.bufferViews.map(view => {
    const compressed = view.extensions?.KHR_meshopt_compression;
    const range = compressed || view;
    assert.equal(range.buffer, 0);
    const start = range.byteOffset ?? 0;
    const src = binary.subarray(start, start + range.byteLength);
    assert.equal(src.length, range.byteLength);
    if (!compressed) return src;
    const result = Buffer.alloc(view.byteLength);
    MeshoptDecoder.decodeGltfBuffer(result, compressed.count, compressed.byteStride, src, compressed.mode);
    const js = Buffer.alloc(view.byteLength);
    // Match Three's Uint8Array input. Node Buffer.slice aliases the source
    // instead of copying the decoder's scratch bytes.
    fallback.decodeGltfBuffer(js, compressed.count, compressed.byteStride, Uint8Array.from(src), compressed.mode);
    assert.ok(result.equals(js), 'JavaScript and WebAssembly decode identically');
    return result;
  });
  return { json, views };
}

async function compare(file) {
  const original = read(file);
  const result = await optimizeModel(file, original);
  assert.ok(result.length < original.length && gzipSync(result).length < gzipSync(original).length);
  return [parse(original), parse(result)];
}

for (const name of ['enchanted-room-wall', 'correspondence', 'loom']) {
  test(name + ' retains all vertices, index order, UVs, animations and pixels', async () => {
    const [before, after] = await compare('project-assets/' + name + '.glb');
    for (const key of ['nodes', 'meshes', 'materials', 'samplers', 'animations', 'accessors', 'scenes']) {
      assert.deepEqual(after.json[key], before.json[key], key);
    }
    assert.equal(before.views.length, after.views.length);
    for (const [i, source] of before.views.entries()) {
      const image = before.json.images?.find(im => im.bufferView === i);
      if (!image) assert.ok(source.equals(after.views[i]), 'view ' + i);
      else {
        const rgba = bytes => sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        const [a, b] = await Promise.all([rgba(source), rgba(after.views[i])]);
        assert.deepEqual(b.info, a.info);
        assert.ok(a.data.equals(b.data));
      }
    }
    const textureSources = json => json.textures?.map(t => [t.sampler, t.source ?? t.extensions.EXT_texture_webp.source]);
    assert.deepEqual(textureSources(after.json), textureSources(before.json));
  });
}

// Resolve glTF indices so a remapped material, animation or Draco stream
// compares by its actual content in the shipped file.
function roomContents({ json, views }) {
  const digest = i => createHash('sha256').update(views[i]).digest('hex');
  const accessor = i => {
    const a = json.accessors[i];
    return { ...a, bufferView: a.bufferView === undefined ? null : digest(a.bufferView) };
  };
  const material = i => JSON.parse(JSON.stringify(json.materials[i], (key, value) => {
    if (!key.endsWith('Texture')) return value;
    const texture = json.textures[value.index];
    const image = json.images[texture.extensions.EXT_texture_webp.source];
    return { ...value, index: digest(image.bufferView), sampler: json.samplers[texture.sampler] };
  }));
  const hidden = new Set();
  function mark(node) {
    hidden.add(node);
    for (const child of node.children ?? []) mark(json.nodes[child]);
  }
  for (const name of replacedRoomNodes) mark(json.nodes.find(n => n.name === name));
  const nodes = json.nodes.map(node => {
    const { mesh, ...transform } = node;
    if (hidden.has(node) || mesh === undefined) return transform;
    const primitives = json.meshes[mesh].primitives.map(p => {
      const surface = { material: material(p.material), mode: p.mode };
      if (node.name === fittedWallName) return surface;
      const draco = p.extensions.KHR_draco_mesh_compression;
      return {
        ...surface, draco: { ...draco, bufferView: digest(draco.bufferView) },
        indices: accessor(p.indices),
        attributes: Object.fromEntries(Object.entries(p.attributes).map(([k, v]) => [k, accessor(v)])),
      };
    });
    return { ...transform, primitives };
  });
  const animations = json.animations.map(a => ({
    ...a, samplers: a.samplers.map(s => ({ ...s, input: accessor(s.input), output: accessor(s.output) })),
  }));
  return { nodes, animations, scenes: json.scenes, lights: json.extensions.KHR_lights_punctual };
}

test('room keeps visible Draco streams, textures, material bindings, lights and animated pivots', async () => {
  const [before, after] = await compare('assets/Room_optimized.glb');
  assert.deepEqual(roomContents(after), roomContents(before));
  const wall = after.json.nodes.find(n => n.name === fittedWallName);
  const [surface] = after.json.meshes[wall.mesh].primitives;
  assert.deepEqual(Object.keys(surface.attributes).sort(), ['NORMAL', 'POSITION', 'TEXCOORD_0']);
});

test('a renamed room binding leaves the source GLB intact', async () => {
  const file = 'assets/Room_optimized.glb', bytes = read(file);
  const at = bytes.indexOf(JSON.stringify(replacedRoomNodes[0])) + 1;
  assert.ok(at >= 20);
  bytes[at] ^= 32;
  assert.ok(await optimizeModel(file, bytes) === bytes);
});
