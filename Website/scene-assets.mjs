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
export async function loadRoomModels(loader, progress, assets = manifest) {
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
      const model = await loader.loadAsync(sceneUrl(models[key], assets), event => report(i, event));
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
