import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';
import { MeshoptEncoder } from '../Website/node_modules/meshoptimizer/meshopt_encoder.js';
import { MeshoptDecoder } from '../Website/vendor/three/examples/jsm/libs/meshopt_decoder.module.js';
import { PropertyBinding } from '../Website/vendor/three/build/three.core.js';
import { fittedWallName, replacedRoomNodes } from '../Website/room-layout.mjs';
import { models } from '../Website/scene-assets.mjs';

const sharp = createRequire(new URL('../Website/package.json', import.meta.url))('sharp');
const meshopt = 'KHR_meshopt_compression';
const webp = 'EXT_texture_webp';
const draco = 'KHR_draco_mesh_compression';
const align = size => Math.ceil(size / 4) * 4;

// Keep the original table order and remap every reference to retained records.
function retain(json, table, refs) {
  const keys = refs.filter(([object, key]) => object?.[key] !== undefined);
  const used = new Set(keys.map(([object, key]) => object[key]));
  const updated = new Map();
  json[table] = json[table].filter((_, index) => {
    if (!used.has(index)) return false;
    updated.set(index, updated.size);
    return true;
  });
  if (updated.size !== used.size) throw Error('Invalid room reference to ' + table);
  for (const [object, key] of keys) object[key] = updated.get(object[key]);
}

function pruneRoom(json) {
  // These are the only extension reference types handled by the table walk.
  // Leave the original intact if a future export adds e.g. skins or variants.
  const known = [webp, draco, 'KHR_lights_punctual', 'KHR_materials_emissive_strength',
    'KHR_materials_ior', 'KHR_materials_specular'];
  if (json.extensionsUsed?.some(name => !known.includes(name)) || json.skins ||
      json.accessors.some(a => a.sparse) || json.meshes.some(m => m.primitives.some(p => p.targets))) return false;
  const find = name => {
    const key = PropertyBinding.sanitizeNodeName(name);
    const matches = json.nodes.filter(n => n.name && PropertyBinding.sanitizeNodeName(n.name) === key);
    if (matches.length === 1 && matches[0].name === name) return matches[0];
  };
  const replaced = replacedRoomNodes.map(find);
  const wall = find(fittedWallName);
  if (replaced.includes(undefined) || wall?.mesh === undefined) return false;
  const mesh = json.meshes[wall.mesh];
  if (mesh.primitives.length !== 1 || json.nodes.some(n => n !== wall && n.mesh === wall.mesh)) return false;
  const [surface] = mesh.primitives;
  if (Object.keys(surface.attributes).sort().join() !== 'NORMAL,POSITION,TEXCOORD_0') return false;

  // Keep the entire node hierarchy, including animated pivots and lights.
  // Only detach meshes of branches permanently hidden by the gallery.
  function detach(node) {
    delete node.mesh;
    for (const i of node.children ?? []) detach(json.nodes[i]);
  }
  replaced.forEach(detach);

  // installLibraryAlcove always swaps this geometry before revealing the room.
  // Keep a mesh with the same material and attribute layout, using glTF's
  // zero-initialized accessors to avoid decoding the discarded 186k triangles.
  const empty = (type, bounds) => json.accessors.push({ componentType: 5126, count: 3, type, ...bounds }) - 1;
  surface.attributes = {
    POSITION: empty('VEC3', { min: [0, 0, 0], max: [0, 0, 0] }),
    NORMAL: empty('VEC3'),
    TEXCOORD_0: empty('VEC2'),
  };
  delete surface.indices;
  delete surface.extensions;

  retain(json, 'meshes', json.nodes.map(n => [n, 'mesh']));
  const primitives = json.meshes.flatMap(m => m.primitives);
  retain(json, 'materials', primitives.map(p => [p, 'material']));
  const textureRefs = [];
  for (const m of json.materials) {
    for (const group of [m, m.pbrMetallicRoughness, ...Object.values(m.extensions ?? {})]) {
      for (const [key, info] of Object.entries(group ?? {})) {
        if (key.endsWith('Texture')) textureRefs.push([info, 'index']);
      }
    }
  }
  retain(json, 'textures', textureRefs);
  retain(json, 'images', json.textures.flatMap(t => [[t, 'source'], [t.extensions?.[webp], 'source']]));
  retain(json, 'accessors', [
    ...primitives.flatMap(p => [[p, 'indices'], ...Object.keys(p.attributes).map(k => [p.attributes, k])]),
    ...(json.animations ?? []).flatMap(a => a.samplers.flatMap(s => [[s, 'input'], [s, 'output']])),
  ]);
  retain(json, 'bufferViews', [
    ...json.accessors.map(a => [a, 'bufferView']),
    ...json.images.map(i => [i, 'bufferView']),
    ...primitives.map(p => [p.extensions?.[draco], 'bufferView']),
  ]);
  return true;
}

function requireExtension(json, name) {
  for (const field of ['extensionsUsed', 'extensionsRequired']) {
    const names = json[field] ??= [];
    if (!names.includes(name)) names.push(name);
  }
}

function taggedSRGB(png) {
  for (let i = 8; i + 12 <= png.length; i += 12 + png.readUInt32BE(i)) {
    const type = png.toString('ascii', i + 4, i + 8);
    if (type === 'sRGB') return true;
    if (type === 'IDAT') break;
  }
  return false;
}

export async function optimizeTexture(pixels) {
  const input = sharp(pixels);
  const meta = await input.metadata();
  if (meta.format !== 'png' || meta.depth !== 'uchar' || meta.channels !== 3 ||
      meta.space !== 'srgb' || meta.hasProfile || meta.orientation || meta.pages > 1 ||
      !taggedSRGB(pixels)) return pixels;
  const encoded = await input.clone().webp({ lossless: true, effort: 6 }).toBuffer();
  if (encoded.length >= pixels.length) return pixels;
  const before = await input.raw().toBuffer();
  const after = await sharp(encoded).raw().toBuffer();
  if (!before.equals(after)) throw Error('Lossless texture check failed');
  return encoded;
}

async function losslessTextures(json, views) {
  for (const [index, image] of (json.images ?? []).entries()) {
    if (image.mimeType !== 'image/png' || image.bufferView === undefined) continue;
    if (json.images.some(im => im !== image && im.bufferView === image.bufferView) ||
        json.accessors.some(a => a.bufferView === image.bufferView)) continue;
    const pixels = views[image.bufferView];
    const encoded = await optimizeTexture(pixels);
    if (encoded === pixels) continue;
    views[image.bufferView] = encoded;
    image.mimeType = 'image/webp';
    for (const texture of json.textures.filter(t => t.source === index)) {
      (texture.extensions ??= {})[webp] = { source: index };
      delete texture.source;
    }
    requireExtension(json, webp);
  }
}

function compressView(view, source, accessor) {
  if (!accessor || source.length < 256 || accessor.sparse || accessor.byteOffset ||
      view.byteStride || ![34962, 34963].includes(view.target)) return;
  const { count } = accessor;
  const byteStride = source.length / count;
  // INDICES preserves the exact sequence. TRIANGLES can rotate the vertices.
  const mode = view.target === 34963 ? 'INDICES' : 'ATTRIBUTES';
  if (mode === 'INDICES' ? ![2, 4].includes(byteStride) : ![4, 8, 12, 16].includes(byteStride)) return;
  const encoded = MeshoptEncoder.encodeGltfBuffer(source, count, byteStride, mode, 1);
  // Include extension overhead and avoid defeating GitHub Pages' gzip.
  if (encoded.length + 128 >= source.length || gzipSync(encoded).length + 24 >= gzipSync(source).length) return;
  const decoded = Buffer.alloc(source.length);
  MeshoptDecoder.decodeGltfBuffer(decoded, count, byteStride, encoded, mode);
  if (!decoded.equals(source)) throw Error('Meshopt round trip changed vertex or index bytes');
  return { encoded, count, byteStride, mode };
}

function pack(json, views) {
  const chunks = [], stored = new Map(), accessors = new Map();
  for (const a of json.accessors) accessors.set(a.bufferView, accessors.has(a.bufferView) ? null : a);
  let length = 0, fallback = 0;
  for (const [i, view] of json.bufferViews.entries()) {
    const source = views[i];
    view.byteLength = source.length;
    const compressed = compressView(view, source, accessors.get(i));
    const data = compressed?.encoded ?? source;
    const digest = createHash('sha256').update(data).digest('hex');
    let offset = stored.get(digest);
    if (offset === undefined) {
      offset = length;
      stored.set(digest, offset);
      chunks.push(data, Buffer.alloc(align(data.length) - data.length));
      length += align(data.length);
    }
    if (compressed) {
      const { count, byteStride, mode } = compressed;
      view.buffer = 1;
      view.byteOffset = fallback;
      view.extensions = { [meshopt]: { buffer: 0, byteOffset: offset, byteLength: data.length, count, byteStride, mode } };
      fallback += align(source.length);
    } else view.byteOffset = offset;
  }
  json.buffers[0].byteLength = length;
  if (fallback) {
    requireExtension(json, meshopt);
    json.buffers.push({ byteLength: fallback, extensions: { [meshopt]: { fallback: true } } });
  }
  const text = Buffer.from(JSON.stringify(json));
  const size = align(text.length);
  const header = Buffer.alloc(28 + size, 0x20);
  header.write('glTF');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(header.length + length, 8);
  header.writeUInt32LE(size, 12);
  header.write('JSON', 16);
  text.copy(header, 20);
  header.writeUInt32LE(length, 20 + size);
  header.write('BIN\0', 24 + size);
  return Buffer.concat([header, ...chunks]);
}

export async function optimizeModel(file, bytes) {
  const size = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.subarray(20, 20 + size));
  if (json.buffers?.length !== 1 || json.buffers[0].uri || !json.bufferViews ||
      json.bufferViews.some(v => v.buffer !== 0 || v.extensions)) return bytes;
  if (file === models.room) {
    if (!pruneRoom(json)) return bytes;
  } else if (json.extensionsUsed?.some(name => name !== 'KHR_materials_specular')) return bytes;
  const binary = bytes.subarray(28 + size);
  const views = json.bufferViews.map(view => {
    const start = view.byteOffset ?? 0;
    if (start + view.byteLength > binary.length) throw Error('Truncated buffer in ' + file);
    return binary.subarray(start, start + view.byteLength);
  });
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, losslessTextures(json, views)]);
  const optimized = pack(json, views);
  return optimized.length < bytes.length && gzipSync(optimized).length < gzipSync(bytes).length ? optimized : bytes;
}
