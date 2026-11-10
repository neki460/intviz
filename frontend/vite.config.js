import { existsSync, renameSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { defineConfig } from "vite";

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, "src");
const dist = resolve(here, "dist");
const apiTarget = process.env.VITE_API_TARGET ?? "http://127.0.0.1:8000";
const proxy = { "/api": { target: apiTarget, changeOrigin: true } };

// Каркас страницы лежит в src/shared/base.html: в разработке отдаём его на «/»,
// после сборки переименовываем в dist/index.html, который ждёт nginx.
const baseAsIndex = {
  name: "intviz-base-as-index",
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      if (req.url === "/" || req.url === "/index.html") req.url = "/shared/base.html";
      next();
    });
  },
  closeBundle() {
    const built = resolve(dist, "shared/base.html");
    if (existsSync(built)) {
      renameSync(built, resolve(dist, "index.html"));
      rmSync(resolve(dist, "shared"), { recursive: true, force: true });
    }
  },
};

export default defineConfig({
  root: src,
  plugins: [baseAsIndex],
  server: { fs: { allow: [resolve(here, "..")] }, proxy },
  preview: { proxy },
  build: {
    outDir: dist,
    emptyOutDir: true,
    rollupOptions: { input: resolve(src, "shared/base.html") },
  },
});
