// Capture one phrase in the extension's offscreen document. The caller owns
// the AbortSignal and starts a fresh capture after each pause or answer.
(() => {
  'use strict';

  async function start({ signal, onSpeech, onError }) {
    if (signal.aborted) return false;
    let stream, context, source, node;
    let closed = false;

    function stop() {
      if (closed) return;
      closed = true;
      signal.removeEventListener('abort', stop);
      for (const track of stream?.getTracks() || []) {
        track.onended = null;
        track.stop();
      }
      if (node) {
        node.onprocessorerror = null;
        node.port.onmessage = null;
        node.port.close();
        node.disconnect();
      }
      source?.disconnect();
      context?.close().catch(() => {});
    }

    function fail(error) {
      if (closed) return;
      stop();
      if (!signal.aborted) onError(error);
    }

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      // getUserMedia cannot cancel a pending permission prompt.
      if (signal.aborted) {
        stop();
        return false;
      }
      signal.addEventListener('abort', stop, { once: true });
      const [track] = stream.getAudioTracks();
      if (!track || track.readyState === 'ended') throw new Error('No active microphone');
      track.onended = () => fail(new Error('Microphone disconnected'));

      context = new AudioContext({ sampleRate: 16000 });
      await context.audioWorklet.addModule('segment.js');
      if (closed) return false;
      await context.resume();
      if (closed) return false;
      source = context.createMediaStreamSource(stream);
      node = new AudioWorkletNode(context, 'recall-segment', { channelCount: 1, channelCountMode: 'explicit' });
      node.onprocessorerror = () => fail(new Error('Audio processing failed'));
      node.port.onmessage = ({ data }) => {
        if (closed) return;
        stop();
        onSpeech(data);
      };
      // The worklet leaves its output silent. Never play back the microphone.
      source.connect(node);
      node.connect(context.destination);
      return true;
    } catch (error) {
      fail(error);
      return false;
    }
  }

  globalThis.RecallCapture = Object.freeze({ start });
})();
