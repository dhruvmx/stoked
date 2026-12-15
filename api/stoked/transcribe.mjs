import { handle } from "../../server.mjs";
export default {
  fetch(request) {
    return handle(request, "transcribe");
  },
};
