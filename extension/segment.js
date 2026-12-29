'use strict';

// The audio context supplies mono samples at 16 kHz. Keep a short lead-in
// so that crossing the speech threshold does not cut off the first sound.
const lead = sampleRate / 4;

class RecallSegment extends AudioWorkletProcessor {
  constructor() {
    super();
    this.audio = new Float32Array(20 * sampleRate);
    this.used = 0;
    this.voiced = 0;
    this.quiet = 0;
    this.started = false;
    this.noise = 0.002;
  }

  process(inputs) {
    if (!this.audio) return false;
    const samples = inputs[0]?.[0];
    if (!samples?.length) return true;

    // Keep only the recent input while waiting. Block lengths can vary.
    if (!this.started && this.used >= 2 * lead) {
      this.audio.copyWithin(0, this.used - lead, this.used);
      this.used = lead;
    }
    const count = Math.min(samples.length, this.audio.length - this.used);
    this.audio.set(count === samples.length ? samples : samples.subarray(0, count), this.used);
    this.used += count;
    let energy = 0;
    for (let i = 0; i < count; i++) energy += samples[i] * samples[i];
    const level = Math.sqrt(energy / count);
    const loud = level > Math.max(0.008, this.noise * 3);
    if (!this.started && !loud) this.noise += (level - this.noise) * 0.05;
    this.quiet = loud ? 0 : this.quiet + count;
    // Let an isolated click decay before committing to an utterance.
    this.voiced = Math.max(0, this.voiced + (loud ? count : -count));
    if (this.voiced >= sampleRate * 0.048) this.started = true;
    if (!this.started || (this.quiet < sampleRate * 0.9 && this.used < this.audio.length)) return true;

    const phrase = this.audio.slice(0, this.used - Math.max(0, this.quiet - lead));
    this.audio = null;
    this.port.postMessage(phrase, [phrase.buffer]);
    return false;
  }
}

registerProcessor('recall-segment', RecallSegment);
