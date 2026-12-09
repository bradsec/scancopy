import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { defineConfig, type Plugin } from "vite";
import { APP_NAME } from "./src/app-name.ts";
import { DOC_TITLE, META_DESC } from "./src/strings.ts";

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

// Fills the document title and description from src/strings.ts, so the app
// name stays defined in one place (src/app-name.ts).
function appStrings(): Plugin {
  return {
    name: "app-strings",
    transformIndexHtml(html) {
      return html
        .replaceAll("%APP_NAME%", escapeHtml(APP_NAME))
        .replaceAll("%DOC_TITLE%", escapeHtml(DOC_TITLE))
        .replaceAll("%META_DESC%", escapeHtml(META_DESC));
    },
  };
}

const require = createRequire(import.meta.url);
const packageDir = (name: string) => dirname(require.resolve(`${name}/package.json`));

// Self-hosted OCR files, served path -> source file. The worker picks one
// LSTM core variant at run time by SIMD support, so all three ship.
// src/ocr.ts builds the matching URLs.
function ocrFiles(): Map<string, string> {
  const tesseract = packageDir("tesseract.js");
  const core = packageDir("tesseract.js-core");
  const eng = packageDir("@tesseract.js-data/eng");
  const files = new Map<string, string>([
    ["ocr/worker.min.js", join(tesseract, "dist/worker.min.js")],
    ["ocr/worker.min.js.LICENSE.txt", join(tesseract, "dist/worker.min.js.LICENSE.txt")],
    ["ocr/LICENSE-tesseract.js.txt", join(tesseract, "LICENSE.md")],
    ["ocr/core/LICENSE-tesseract.js-core.txt", join(core, "LICENSE")],
    ["ocr/lang/eng.traineddata.gz", join(eng, "4.0.0_best_int/eng.traineddata.gz")],
  ]);
  for (const variant of ["", "simd-", "relaxedsimd-"]) {
    const name = `tesseract-core-${variant}lstm.wasm.js`;
    files.set(`ocr/core/${name}`, join(core, name));
  }
  return files;
}

// Copies the OCR files into the build and serves them in dev, so Text mode
// never loads code or data from a CDN.
function ocrAssets(): Plugin {
  const files = ocrFiles();
  return {
    name: "ocr-assets",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = new URL(req.url ?? "/", "http://localhost").pathname.slice(1);
        const source = files.get(path);
        if (!source) return next();
        const type = path.endsWith(".js") ? "text/javascript" : path.endsWith(".gz") ? "application/gzip" : "text/plain";
        res.setHeader("Content-Type", type);
        res.end(readFileSync(source));
      });
    },
    generateBundle() {
      for (const [fileName, source] of files) {
        this.emitFile({ type: "asset", fileName, source: readFileSync(source) });
      }
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [appStrings(), ocrAssets()],
  build: {
    target: "es2022",
    assetsInlineLimit: 0,
  },
});
