const endpoints = new Map([
  ["OpenAI", "https://api.openai.com/v1/chat/completions"],
  ["Groq", "https://api.groq.com/openai/v1/chat/completions"],
  [
    "Gemini",
    "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  ],
  ["Anthropic", "https://api.anthropic.com/v1/messages"],
]);
export async function completion(
  { provider, model, key, prompt, approved },
  send = fetch,
) {
  if (
    approved !== true ||
    !endpoints.has(provider) ||
    ![key, model, prompt].every((x) => typeof x === "string" && x.trim())
  )
    throw Error("Invalid cloud request");
  const anthropic = provider === "Anthropic";
  const response = await send(endpoints.get(provider), {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(120000),
    headers: {
      "content-type": "application/json",
      ...(anthropic
        ? { "x-api-key": key, "anthropic-version": "2023-06-01" }
        : { Authorization: "Bearer " + key }),
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: prompt }],
      ...(anthropic ? { max_tokens: 2048 } : {}),
    }),
  });
  if (!response.ok)
    return {
      status: response.status,
      error:
        response.status === 401 || response.status === 403
          ? "Check your API key and model permissions."
          : response.status === 429
            ? "Provider rate limit or quota exceeded."
            : "Provider request failed. Check the model name.",
    };
  const data = await response.json();
  const answer = anthropic
    ? data.content?.[0]?.text
    : data.choices?.[0]?.message?.content;
  if (typeof answer !== "string") throw Error();
  return { status: 200, answer };
}
