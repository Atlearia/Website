// The build supplies content-addressed URLs and decoded sizes. Local previews
// use the original exports, without having to run an asset build.
export const models = {
  room: 'assets/Room_optimized.glb',
  wall: 'project-assets/enchanted-room-wall.glb',
  cabinet: 'project-assets/enchanted-cabinet.glb',
  stand: 'project-assets/correspondence.glb',
  loom: 'project-assets/loom.glb',
};
export const textures = {
  paper: 'project-assets/cotton-paper.png',
  brass: 'project-assets/weathering/brass-color.png',
  normal: 'project-assets/weathering/brass-normal.png',
};
export const galleryStyles = [
  'project-library.css', 'library/collection-index.css',
  'library/room-library.css', 'library/immersive-reader.css',
];
const manifest = typeof __SCENE_MANIFEST_JSON__ === 'undefined' ? {} : JSON.parse(__SCENE_MANIFEST_JSON__);
export const sceneUrl = (file, assets = manifest) => './' + (assets[file]?.file ?? file);
const sum = (a, b) => a + b;

// FileLoader reports decompressed bytes, whereas HTTP Content-Length can
// describe a gzip stream. Use build sizes when available, and don't count a
// model twice when the loader delivers several progress events in a frame.
export async function loadRoomModels(loader, progress, assets = manifest, roomLoader = loader) {
  const keys = ['room', 'wall', 'cabinet', 'stand'];
  const sizes = keys.map(key => assets[models[key]]?.size || 0);
  const received = keys.map(() => 0);
  const report = (index, {loaded, total}) => {
    sizes[index] ||= total || 0;
    received[index] = Math.max(loaded, received[index]);
    progress(received.reduce(sum), sizes.every(Boolean) ? sizes.reduce(sum) : 0);
  };
  const entries = await Promise.all(keys.map(async (key, i) => {
    try {
      const decoder = key === 'room' ? roomLoader : loader;
      const model = await decoder.loadAsync(sceneUrl(models[key], assets), event => report(i, event));
      return [key, model];
    } catch (error) {
      // The email form remains available if the optional stand cannot load.
      if (key !== 'stand') throw error;
      console.warn('Contact stand unavailable', error);
      return [key, null];
    }
  }));
  return Object.fromEntries(entries);
}

// Bound the number of full-size room bitmaps alive during mobile startup.
// The GLTFLoader hook runs before materials clone or reuse a texture, including
// for EXT_texture_webp. Keep extension-only maps at their authored size.
export function roomTexturePlugin(resize) {
  return parser => ({
    name: 'RoomTextureBudget',
    beforeRoot() {
      const resizeIds = new Set();
      for (const m of parser.json.materials ?? []) {
        const pbr = m.pbrMetallicRoughness;
        for (const slot of [pbr?.baseColorTexture, pbr?.metallicRoughnessTexture,
          m.normalTexture, m.occlusionTexture, m.emissiveTexture]) {
          if (slot) resizeIds.add(slot.index);
        }
      }
      const load = parser.loadTextureImage.bind(parser);
      // One pair of decodes overlaps image work with the next canvas copy.
      const lanes = [Promise.resolve(), Promise.resolve()];
      let next = 0;
      parser.loadTextureImage = (index, ...args) => {
        const lane = next++ % lanes.length;
        const task = lanes[lane].then(async () => {
          const texture = await load(index, ...args);
          if (texture && resizeIds.has(index)) {
            const original = texture.image;
            resize(texture);
            // Embedded, self-contained images belong only to this parser.
            // Texture clones share the updated Three source.
            if (texture.image !== original) original?.close?.();
          }
          return texture;
        });
        lanes[lane] = task.then(() => {}, () => {});
        return task;
      };
    },
  });
}
