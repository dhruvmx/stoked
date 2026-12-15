export default {
  fetch() {
    return Response.json(
      { service: "stoked", status: "ok", version: "0.2.0" },
      { headers: { "Cache-Control": "no-store" } },
    );
  },
};
