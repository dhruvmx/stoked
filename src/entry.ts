import { isTauri } from "@tauri-apps/api/core";
const app = () => isTauri() || location.hash.startsWith("#/");
if (app()) {
  document.title = "Stoked · Workspace";
  void import("./main");
} else {
  window.addEventListener("hashchange", () => {
    if (app()) location.reload();
  });
  void import("./landing");
}
