// Runs in a dedicated extension worker. Only model data is downloaded.
// Audio is accepted after loading and is never included in a request.
import { env, pipeline } from './vendor/transformers.min.js';

env.allowLocalModels = false;
env.useBrowserCache = true;
env.backends.onnx.wasm.wasmPaths = new URL('./vendor/', self.location.href).href;
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;

let recognise;
const progress = new Map();
let percent = 0;

async function load() {
  recognise = await pipeline('automatic-speech-recognition', 'onnx-community/whisper-base', {
    revision: '27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c', device: 'wasm', dtype: 'q8',
    progress_callback(event) {
      if (event.status !== 'progress' || !event.loaded) return;
      progress.set(event.file, event.loaded);
      const loaded = [...progress.values()].reduce((sum, bytes) => sum + bytes, 0);
      const value = Math.min(99, Math.floor(100 * loaded / 79664191));
      if (value > percent) self.postMessage({ progress: percent = value });
    }
  });
  self.postMessage({ ready: true });
}

self.onmessage = async ({ data: { samples, language, token } }) => {
  try {
    const result = await recognise(samples, { language, task: 'transcribe' });
    self.postMessage({ token, text: result.text.trim() });
  } catch {
    self.postMessage({ token, error: 'Could not transcribe. Please try again.' });
  } finally {
    samples.fill(0);
  }
};

load().catch(() => self.postMessage({ error: 'Voice model unavailable. Check your connection and retry.' }));
