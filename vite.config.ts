import { copyFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const LEGACY_HTML_ROUTES = ["ranking.html", "about.html", "terms.html", "privacy.html", "location.html"];

function spaLegacyHtmlPlugin() {
  return {
    name: "spa-legacy-html",
    closeBundle() {
      const dist = resolve(import.meta.dirname, "dist");
      const idx = resolve(dist, "index.html");
      if (!existsSync(idx)) return;
      for (const file of LEGACY_HTML_ROUTES) {
        copyFileSync(idx, resolve(dist, file));
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), spaLegacyHtmlPlugin()],
  build: { target: "es2022", chunkSizeWarningLimit: 1200 },
  test: { include: ["tests/**/*.test.ts"] },
});
