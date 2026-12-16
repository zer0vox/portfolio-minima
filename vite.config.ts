import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The prerenderer uses the client build's exact URLs for HTML and Pages.
  build: { manifest: true },
});
