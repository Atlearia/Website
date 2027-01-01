import { MeshoptDecoder } from './vendor/three/examples/jsm/libs/meshopt_decoder.module.js';

// Keep loading in browsers that disable WebAssembly. Share the selection across
// all buffer views and only fetch the JavaScript decoder when it is needed.
async function chooseDecoder() {
  if (MeshoptDecoder.supported) {
    try {
      await MeshoptDecoder.ready;
      return MeshoptDecoder;
    } catch {
      // Some browser settings expose WebAssembly but block compilation.
    }
  }
  return (await import('./vendor/meshoptimizer/meshopt_decoder_reference.js')).MeshoptDecoder;
}

const ready = chooseDecoder();
export const meshDecoder = {
  supported: true,
  ready,
  async decodeGltfBufferAsync(...args) {
    return (await ready).decodeGltfBufferAsync(...args);
  },
};
