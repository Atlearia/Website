// A driver without parallel shader compilation can block on every program.
// Prioritize the books, including parts hidden until the cover opens.
// compile() descends into children, so only submit leaf meshes.
function* serialWork({renderer,scene,camera,books,effects}) {
  const objects = new Set();
  function collect(object) {
    if (!object.material || object.children.length) return;
    if (object.isMesh || object.isPoints || object.isLine || object.isSprite) objects.add(object);
  }
  for (const book of books) book.folio.pages.forEach(collect);
  for (const book of books) book.group.traverse(collect);
  for (const object of objects) {
    // Let Three match programs. The same material can need a different
    // program on a mesh with morph targets or instance colors.
    renderer.compile(object, camera, scene);
    yield;
  }
  renderer.compile(effects, camera);
}

export function prepareGallery(options) {
  const {renderer,scene,camera,target,effects,books,schedule} = options;
  const maps = new Set();
  for (const book of books) {
    for (const {map} of book.materials) if (map?.isCanvasTexture) maps.add(map);
  }
  const textures = maps.values();
  const stopped = () => renderer.getContext().isContextLost();
  const upload = () => {
    const {value:map, done} = textures.next();
    if (done || stopped()) return;
    try {
      renderer.initTexture(map);
    } catch {
      // The normal draw path can still initialize this texture on demand.
      return;
    }
    schedule(upload);
  };
  function compile(work) {
    if (stopped()) return;
    const saved = renderer.getRenderTarget();
    try {
      // Match the composer's linear target. Bloom renders its own unlit
      // quad, outside the room lights. Neither compile draws to the screen.
      renderer.setRenderTarget(target);
      work();
    } catch {
      // Rendering still works when background preparation is unavailable.
    } finally {
      renderer.setRenderTarget(saved);
    }
  }
  if (renderer.extensions.has('KHR_parallel_shader_compile')) {
    compile(() => {
      const room = renderer.compileAsync(scene, camera);
      const bloom = renderer.compileAsync(effects, camera);
      Promise.all([room, bloom]).then(() => schedule(upload), () => {});
    });
  } else {
    const work = serialWork(options);
    const gl = renderer.getContext();
    let fence;
    function slice() {
      if (stopped()) return;
      // Some drivers return from linkProgram immediately and then stall at
      // the next draw. Poll without waiting before submitting another batch.
      if (fence) {
        const status = gl.clientWaitSync(fence, 0, 0);
        if (status === gl.TIMEOUT_EXPIRED) return schedule(slice);
        gl.deleteSync(fence);
        fence = null;
        if (status === gl.WAIT_FAILED) return;
      }
      // Serial linking can hold up the very next draw. Give camera moves,
      // page turns and reader transitions exclusive use of the driver.
      // Once the shelf takes over it initializes the visible shaders. Do
      // not keep competing with hover and book selection after arrival.
      if (options.active()) return schedule(upload);
      if (options.moving()) return schedule(slice);
      compile(() => {
        const end = performance.now() + 4;
        const count = renderer.info.programs.length;
        do {
          if (work.next().done) return schedule(upload);
        } while (renderer.info.programs.length === count && performance.now() < end);
        if (renderer.info.programs.length !== count) {
          fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
        }
        schedule(slice);
      });
    }
    schedule(slice);
  }
}

export function betweenFrames(work) {
  requestAnimationFrame(() => {
    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(work, {timeout: 100});
    } else {
      setTimeout(work, 0);
    }
  });
}
