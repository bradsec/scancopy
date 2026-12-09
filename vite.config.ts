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

export default defineConfig({
  base: "./",
  plugins: [appStrings()],
  build: {
    target: "es2022",
    assetsInlineLimit: 0,
  },
});
