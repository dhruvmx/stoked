class Voice extends AudioWorkletProcessor {
  constructor() {
    super();
    this.chunk = new Int16Array(160000);
    this.offset = 0;
    this.samples = 0;
    this.peak = 0;
    this.quiet = 0;
    this.done = false;
    this.port.onmessage = () => {
      this.done = true;
      this.flush();
      this.port.postMessage(null);
    };
  }
  flush() {
    if (this.peak > 0.012 && this.offset > 800) {
      const pcm = this.chunk.slice(0, this.offset);
      this.port.postMessage({ pcm, t: Math.floor(this.samples / 16000) }, [
        pcm.buffer,
      ]);
    }
    this.samples += this.offset;
    this.peak = this.offset = this.quiet = 0;
  }
  process(inputs) {
    if (this.done) return false;
    const block = inputs[0][0];
    if (!block) return true;
    for (const sample of block) {
      const volume = Math.abs(sample);
      this.peak = Math.max(this.peak, volume);
      this.quiet = volume < 0.008 ? this.quiet + 1 : 0;
      this.chunk[this.offset++] = Math.max(
        -32768,
        Math.min(32767, Math.round(sample * 32767)),
      );
      if (
        this.offset === this.chunk.length ||
        (this.offset > 48000 && this.quiet > 9600)
      )
        this.flush();
    }
    return true;
  }
}
registerProcessor("voice", Voice);
