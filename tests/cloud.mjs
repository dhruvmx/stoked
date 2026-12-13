import test from "node:test";
import assert from "node:assert/strict";
import { completion } from "../cloud.mjs";
test("provider allowlist, approval, API headers and responses", async () => {
  const body = {
    key: "demo",
    prompt: "example",
    model: "model",
    approved: true,
  };
  for (const provider of ["OpenAI", "Groq", "Gemini", "Anthropic"]) {
    const res = await completion(
      { ...body, provider },
      async (url, options) => {
        assert.equal(options.redirect, "error");
        assert.equal(
          provider === "Anthropic"
            ? options.headers["x-api-key"]
            : options.headers.Authorization,
          provider === "Anthropic" ? "demo" : "Bearer demo",
        );
        assert.ok(!options.body.includes("demo"));
        return Response.json(
          provider === "Anthropic"
            ? { content: [{ text: "done" }] }
            : { choices: [{ message: { content: "done" } }] },
        );
      },
    );
    assert.equal(res.answer, "done");
  }
  await assert.rejects(
    completion({ ...body, provider: "OpenAI", approved: false }),
  );
  await assert.rejects(completion({ ...body, provider: "unknown" }));
});
