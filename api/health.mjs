export default {
  fetch() {
    return Response.json(
      { service: "stoked", status: "ok", version: "0.2.1" },
      { headers: { "Cache-Control": "no-store" } },
    );
  },
};
