import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

const isReplit = process.env.REPL_ID !== undefined;

// On Replit, PORT and BASE_PATH are injected by the workflow runner.
// Locally, fall back to sensible defaults so `pnpm dev` just works.
const rawPort = process.env.PORT ?? "5173";
const port = Number(rawPort);
const basePath = process.env.BASE_PATH ?? "/";

const replitPlugins = isReplit
  ? [
      (await import("@replit/vite-plugin-runtime-error-modal")).default(),
      await import("@replit/vite-plugin-cartographer").then((m) =>
        m.cartographer({ root: path.resolve(import.meta.dirname, "..") })
      ),
      await import("@replit/vite-plugin-dev-banner").then((m) =>
        m.devBanner()
      ),
    ]
  : [];

export default defineConfig({
  base: basePath,
  plugins: [react(), tailwindcss(), ...replitPlugins],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "@assets": path.resolve(import.meta.dirname, "..", "..", "attached_assets"),
    },
    dedupe: ["react", "react-dom"],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    port,
    strictPort: true,
    host: "0.0.0.0",
    allowedHosts: true,
    fs: { strict: true },
    // Local proxy: forward /api/* to the Python backend running on 8090.
    // On Replit this is handled by the global reverse proxy instead.
    proxy: isReplit
      ? {}
      : {
          "/api/v1": {
            target: "http://localhost:8090",
            changeOrigin: true,
          },
          "/api": {
            target: "http://localhost:8080",
            changeOrigin: true,
          },
        },
  },
  preview: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
  },
});
