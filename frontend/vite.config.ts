import { fileURLToPath, URL } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const apiTarget = process.env.VITE_API_TARGET ?? "http://127.0.0.1:8000";
const apiProxy = { "/api": { target: apiTarget, changeOrigin: true } };

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@content": fileURLToPath(new URL("../content", import.meta.url)),
    },
  },
  server: {
    fs: { allow: [".."] },
    proxy: apiProxy,
  },
  preview: {
    proxy: apiProxy,
  },
  build: {
    chunkSizeWarningLimit: 6000,
  },
});
