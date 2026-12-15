import { completion } from "./providers.mjs";
const targets = new Map([
  [
    "Groq",
    [
      "https://api.groq.com/openai/v1/audio/transcriptions",
      "whisper-large-v3-turbo",
    ],
  ],
  [
    "OpenAI",
    [
      "https://api.openai.com/v1/audio/transcriptions",
      "gpt-4o-mini-transcribe",
    ],
  ],
]);
const reply = (status, body) =>
  Response.json(body, {
    status,
    headers: {
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
let running = 0;
export async function handle(req, kind, send = fetch) {
  const url = new URL(req.url);
  if (req.method !== "POST") return reply(405, { error: "POST required" });
  if (
    req.headers.get("origin") !== url.origin ||
    req.headers.get("content-type") !== "application/json"
  )
    return reply(403, { error: "Expected a same-origin JSON request" });
  if (running >= 24)
    return reply(429, { error: "Server busy. Try again shortly." });
  running++;
  try {
    const parts = [];
    let size = 0;
    if (!req.body) return reply(400, { error: "Missing body" });
    for await (const bytes of req.body) {
      size += bytes.length;
      if (size > 2097152) return reply(413, { error: "Request too large" });
      parts.push(bytes);
    }
    let body;
    try {
      body = JSON.parse(Buffer.concat(parts).toString());
    } catch {
      return reply(400, { error: "Invalid JSON" });
    }
    const { approved, key, provider, model, prompt, audio } = body || {};
    if (
      approved !== true ||
      typeof key !== "string" ||
      !key.trim() ||
      key.length > 1024 ||
      /[\r\n]/.test(key)
    )
      return reply(400, { error: "Approval and key required" });
    if (kind === "chat") {
      if (
        !["Anthropic", "Gemini", "OpenAI", "Groq"].includes(provider) ||
        typeof model !== "string" ||
        !model.trim() ||
        model.length > 180 ||
        typeof prompt !== "string" ||
        !prompt.trim()
      )
        return reply(400, { error: "Invalid provider, model or prompt" });
      const result = await completion(body, send);
      return reply(result.status, result);
    }
    const target = targets.get(provider);
    if (!target || typeof audio !== "string")
      return reply(400, { error: "Choose a supported transcription provider" });
    const bytes = Buffer.from(audio, "base64");
    if (
      bytes.length < 45 ||
      bytes.toString("ascii", 0, 4) !== "RIFF" ||
      bytes.toString("ascii", 8, 12) !== "WAVE" ||
      bytes.readUInt32LE(24) !== 16000 ||
      bytes.readUInt16LE(22) !== 1 ||
      bytes.readUInt16LE(34) !== 16 ||
      bytes.readUInt32LE(40) !== bytes.length - 44
    )
      return reply(400, { error: "Invalid audio" });
    const form = new FormData();
    form.append("file", new Blob([bytes], { type: "audio/wav" }), "speech.wav");
    form.append("model", target[1]);
    const result = await send(target[0], {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(45000),
      headers: { Authorization: "Bearer " + key },
      body: form,
    });
    if (!result.ok)
      return reply(result.status === 429 ? 429 : 502, {
        error: "Transcription failed. Check key and quota.",
      });
    const { text } = await result.json();
    if (typeof text !== "string") throw Error();
    return reply(200, { text });
  } catch {
    return reply(502, {
      error: "Provider unavailable. Check credentials and model.",
    });
  } finally {
    running--;
  }
}
