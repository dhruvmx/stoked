export function encodeWav(pcm: Int16Array) {
  const bytes = new Uint8Array(44 + pcm.byteLength),
    view = new DataView(bytes.buffer);
  for (const [index, value] of [
    [0, "RIFF"],
    [8, "WAVEfmt "],
    [36, "data"],
  ] as const)
    bytes.set(new TextEncoder().encode(value), index);
  for (const [i, v] of [
    [4, bytes.length - 8],
    [16, 16],
    [24, 16000],
    [28, 32000],
    [40, pcm.byteLength],
  ])
    view.setUint32(i, v, true);
  for (const [i, v] of [
    [20, 1],
    [22, 1],
    [32, 2],
    [34, 16],
  ])
    view.setUint16(i, v, true);
  bytes.set(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength), 44);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192)
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}
export async function transcriber(
  ctx: AudioContext,
  sources: AudioNode[],
  provider: string,
  key: string,
  onText: (text: string, t: number) => void,
  error: (message: string) => void,
) {
  await ctx.audioWorklet.addModule("/pcm.js");
  if (ctx.sampleRate !== 16000) throw Error("16 kHz audio unsupported");
  const node = new AudioWorkletNode(ctx, "voice", {
    channelCountMode: "explicit",
    channelCount: 1,
  });
  sources.forEach((source) => source.connect(node));
  node.connect(ctx.destination);
  let drain = Promise.resolve(),
    count = 0,
    failed = false;
  let flushed!: () => void;
  const end = new Promise<void>((resolve) => {
    flushed = resolve;
  });
  node.port.onmessage = ({ data }) => {
    if (!data) {
      flushed();
      return;
    }
    if (failed) return;
    if (count >= 6) {
      error("Transcription queue full. Audio segment skipped.");
      return;
    }
    count++;
    drain = drain
      .then(async () => {
        if (failed) return;
        const response = await fetch("/api/stoked/transcribe", {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(50000),
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider,
            key,
            approved: true,
            audio: encodeWav(data.pcm),
          }),
        });
        const result = await response.json();
        if (!response.ok) throw Error(result.error || "Transcription failed");
        if (result.text.trim()) onText(result.text.trim(), data.t);
      })
      .catch((e) => {
        failed = true;
        error("Transcription stopped. " + String(e));
      })
      .finally(() => count--);
  };
  return async () => {
    node.port.postMessage("finish");
    await Promise.race([
      end,
      new Promise<void>((resolve) => setTimeout(resolve, 1200)),
    ]);
    node.port.close();
    node.disconnect();
    await drain;
  };
}
