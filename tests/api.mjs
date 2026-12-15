import test from "node:test";
import assert from "node:assert/strict";
import { handle } from "../server.mjs";
import { encodeWav } from "../src/speech.ts";
function request(data, origin = "https://example.test") {
  return new Request("https://example.test/api/stoked/chat", {
    method: "POST",
    headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}
const base = {
  key: "dummy",
  provider: "Groq",
  approved: true,
  model: "mock",
  prompt: "Example",
};
test("No outbound calls without same-origin confirmation and valid body", async () => {
  let sends = 0;
  for (const req of [
    request(base, "https://other.test"),
    request({ ...base, approved: false }),
    request({ ...base, key: "" }),
    request({ ...base, provider: "custom" }),
    request({ ...base, prompt: "a".repeat(2100000) }),
  ]) {
    const res = await handle(req, "chat", () => sends++);
    assert.ok(res.status >= 400);
    assert.equal(res.headers.get("cache-control"), "no-store");
  }
  assert.equal(sends, 0);
});
test("PCM encoder and transcription handler agree on 16 kHz WAV", async () => {
  const audio = encodeWav(new Int16Array(16000));
  const response = await handle(
    request({ ...base, audio }),
    "transcribe",
    async (url, options) => {
      assert.equal(new URL(url).hostname, "api.groq.com");
      assert.equal(options.body.get("file").size, 32044);
      assert.equal(options.redirect, "error");
      return Response.json({ text: "meeting note" });
    },
  );
  assert.deepEqual(await response.json(), { text: "meeting note" });
});
test("Bound concurrent requests and discard upstream error bodies", async () => {
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  const batch = Array.from({ length: 24 }, () =>
    handle(request(base), "chat", async () => {
      await gate;
      return new Response("private message", { status: 401 });
    }),
  );
  const overflow = await handle(request(base), "chat");
  release();
  assert.equal(overflow.status, 429);
  for (const res of await Promise.all(batch)) {
    assert.equal(res.status, 401);
    assert.ok(!(await res.text()).includes("private message"));
  }
});
