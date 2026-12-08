import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { readFileSync } from "node:fs";

// Publishes the release notes next to the app, so that a running (older)
// version can fetch them when it learns an update is ready. JSON is not in
// the service worker's precache list, and the server sends it with no-cache.
const whatsNew = () => ({
  name: "spartacus-whats-new",
  generateBundle(this: {
    emitFile: (file: {
      type: "asset";
      fileName: string;
      source: string;
    }) => string;
  }) {
    this.emitFile({
      type: "asset",
      fileName: "whats-new.json",
      source: readFileSync("src/client/whats-new.json", "utf8"),
    });
  },
});
export default defineConfig({
  plugins: [
    react(),
    whatsNew(),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["icon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "I AM SPARTACUS — Daily Tracker",
        short_name: "Spartacus",
        description: "Your private health and activity tracker",
        start_url: "/",
        scope: "/",
        display: "standalone",
        theme_color: "#333333",
        background_color: "#ffffff",
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
          {
            src: "/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,png,svg,woff2}"],
        navigateFallbackDenylist: [
          /^\/api\//,
          /^\/health\//,
          /^\/(privacy|terms)$/,
        ],
        cleanupOutdatedCaches: true,
        runtimeCaching: [],
      },
    }),
  ],
  build: {
    outDir: "dist/client",
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "dates", test: /node_modules\/@js-temporal\// },
            { name: "validation", test: /node_modules\/zod\// },
          ],
        },
      },
    },
  },
  server: {
    proxy: {
      "/api": "http://localhost:3000",
      "/privacy": "http://localhost:3000",
      "/terms": "http://localhost:3000",
      "/health": "http://localhost:3000",
    },
  },
});
