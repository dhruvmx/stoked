import { handle } from "./server.mjs";
export { completion } from "./providers.mjs";
function mount(server) {
  for (const kind of ["chat", "transcribe"])
    server.middlewares.use("/api/stoked/" + kind, async (req, res) => {
      const host = req.headers.host;
      if (
        !/^(localhost|127\.0\.0\.1|\[::1\]):\d+$/.test(host) ||
        req.method !== "POST"
      )
        return res.writeHead(403).end();
      try {
        const response = await handle(
          new Request("http://" + host + "/api/stoked/" + kind, {
            method: "POST",
            headers: req.headers,
            body: req,
            duplex: "half",
          }),
          kind,
        );
        res
          .writeHead(response.status, Object.fromEntries(response.headers))
          .end(await response.text());
      } catch {
        res.writeHead(500).end();
      }
    });
}
export default {
  name: "stoked-local-cloud",
  configureServer: mount,
  configurePreviewServer: mount,
};
