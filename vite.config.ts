import { defineConfig } from "vite";
import cloud from "./cloud.mjs";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  plugins: [cloud, tailwind()],
  server: { port: 5173, strictPort: true },
});
