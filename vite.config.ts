import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" para funcionar em qualquer subpasta (GitHub Pages, servidor local, etc.)
export default defineConfig({
  base: "./",
  plugins: [react()],
});
