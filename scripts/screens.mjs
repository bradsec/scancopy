// Captures iPhone-sized screenshots of each app state in light and dark mode.
//
// Not part of the app build. Needs a built dist/ and Playwright:
//   npm run build
//   PLAYWRIGHT_MODULE=/path/to/node_modules/playwright \
//   CHROMIUM_PATH=/path/to/chrome node scripts/screens.mjs
//
// The page is served by `vite preview` with the CSP from public/_headers
// added to every response, and CSP violations fail the run. All test
// doubles (seeded history, a rejecting clipboard, a denied camera) are
// injected from here; the app has no test hooks.

import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "docs/product-interface/screens");
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const executablePath = process.env.CHROMIUM_PATH || undefined;
const PORT = 4173;
const URL = `http://localhost:${PORT}/`;

const csp = readFileSync(join(root, "public/_headers"), "utf8")
  .split("\n")
  .find((line) => line.trim().startsWith("Content-Security-Policy:"))
  .split(":")
  .slice(1)
  .join(":")
  .trim();

const videoFile = join(tmpdir(), "barcoda-ean13.y4m");
if (!existsSync(videoFile)) {
  execFileSync("python3", [join(root, "scripts/make-test-video.py"), videoFile]);
}

mkdirSync(outDir, { recursive: true });

const server = spawn(join(root, "node_modules/.bin/vite"), ["preview", "--port", String(PORT), "--strictPort"], {
  cwd: root,
  stdio: ["ignore", "pipe", "inherit"],
});
await new Promise((resolve, reject) => {
  server.stdout.on("data", (chunk) => {
    if (String(chunk).includes(String(PORT))) resolve();
  });
  server.on("exit", (code) => reject(new Error(`vite preview exited ${code}`)));
});

const iphone = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
};

const seedHistory = () => {
  const now = new Date();
  const at = (daysAgo, h, m) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, h, m).getTime();
  localStorage.setItem(
    "scan-history-v1",
    JSON.stringify([
      { value: "4006381333931", format: "ean_13", time: at(0, 14, 2) },
      { value: "https://example.org/menu?table=4", format: "qr_code", time: at(0, 13, 40) },
      { value: "SN-7731-04-AX-55902", format: "code_128", time: at(1, 9, 15) },
      { value: "036000291452", format: "upc_a", time: at(1, 8, 51) },
      {
        value: "WMS|LOC:B-14-03|SKU:88213|QTY:24|LOT:2026-11-30|EXP:2027-05-30",
        format: "data_matrix",
        time: at(9, 17, 30),
      },
      { value: "96385074", format: "ean_8", time: at(12, 11, 5) },
    ]),
  );
};

const rejectClipboard = () => {
  navigator.clipboard.writeText = () =>
    Promise.reject(new DOMException("Write permission denied.", "NotAllowedError"));
};

const denyCamera = () => {
  navigator.mediaDevices.getUserMedia = () =>
    Promise.reject(new DOMException("Permission denied", "NotAllowedError"));
};

// Chromium's fake media UI reports camera permission as granted, which makes
// the app start the camera on load (the return-visit path). Report "prompt"
// so each run begins at the Start screen like a first visit.
const firstVisit = () => {
  const query = navigator.permissions.query.bind(navigator.permissions);
  navigator.permissions.query = (descriptor) =>
    descriptor?.name === "camera"
      ? Promise.resolve({ state: "prompt", name: "camera", onchange: null })
      : query(descriptor);
};

const problems = [];

async function newPage(browser, scheme, { init = [], clipboard = false } = {}) {
  const context = await browser.newContext({ ...iphone, colorScheme: scheme, reducedMotion: "reduce" });
  if (clipboard) await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: URL });
  for (const script of [firstVisit, ...init]) await context.addInitScript(script);
  await context.route("**/*", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), "content-security-policy": csp } });
  });
  const page = await context.newPage();
  page.on("console", (msg) => {
    if (msg.type() === "error") problems.push(`${scheme}: ${msg.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`${scheme}: ${error.message}`));
  await page.goto(URL);
  return { context, page };
}

async function shot(page, name) {
  // Let dialog and status transitions settle.
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(outDir, name) });
  console.log(`wrote ${name}`);
}

async function startCamera(page) {
  await page.getByRole("button", { name: "Start camera" }).click();
  await page.locator("#camera:not([hidden])").waitFor();
}

const baseArgs = ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"];
let plainCamera;
let barcodeCamera;
try {
  plainCamera = await chromium.launch({ executablePath, args: baseArgs });
  barcodeCamera = await chromium.launch({
    executablePath,
    args: [...baseArgs, `--use-file-for-fake-video-capture=${videoFile}`],
  });

  for (const scheme of ["light", "dark"]) {
    // 01 Start screen, with history so the History link shows.
    {
      const { context, page } = await newPage(plainCamera, scheme, { init: [seedHistory] });
      await page.getByRole("button", { name: "Start camera" }).waitFor();
      await shot(page, `01-start-${scheme}.png`);
      await context.close();
    }

    // 02 Scanning, 06 history with entries.
    {
      const { context, page } = await newPage(plainCamera, scheme, { init: [seedHistory] });
      await startCamera(page);
      await page.locator("#pill", { hasText: "Point at a barcode" }).waitFor();
      await shot(page, `02-scanning-${scheme}.png`);
      await page.locator("#ctrl-history").click();
      await page.locator("#history[open]").waitFor();
      await shot(page, `06-history-${scheme}.png`);
      await context.close();
    }

    // 03 Result, copied.
    {
      const { context, page } = await newPage(barcodeCamera, scheme, { clipboard: true });
      await startCamera(page);
      await page.locator("#result[open]").waitFor({ timeout: 15000 });
      await page.locator("#result-status[data-state='copied']").waitFor();
      const clip = await page.evaluate(() => navigator.clipboard.readText());
      if (clip !== "4006381333931") problems.push(`${scheme}: clipboard holds ${JSON.stringify(clip)}`);
      await shot(page, `03-result-copied-${scheme}.png`);
      await context.close();
    }

    // 04 Result, auto-copy rejected; 05 Copy tapped and rejected again.
    {
      const { context, page } = await newPage(barcodeCamera, scheme, { init: [rejectClipboard] });
      await startCamera(page);
      await page.locator("#result-status[data-state='not-copied']").waitFor({ timeout: 15000 });
      await shot(page, `04-result-not-copied-${scheme}.png`);
      await page.locator("#btn-copy").click();
      await page.locator("#result-status[data-state='failed']").waitFor();
      await shot(page, `05-result-copy-failed-${scheme}.png`);
      await context.close();
    }

    // 07 History empty.
    {
      const { context, page } = await newPage(plainCamera, scheme);
      await startCamera(page);
      await page.locator("#ctrl-history").click();
      await page.locator("#history[open]").waitFor();
      await shot(page, `07-history-empty-${scheme}.png`);
      await context.close();
    }

    // 08 Camera permission denied.
    {
      const { context, page } = await newPage(plainCamera, scheme, { init: [denyCamera] });
      await page.getByRole("button", { name: "Start camera" }).click();
      await page.getByRole("heading", { name: "Camera access is off" }).waitFor();
      await shot(page, `08-permission-denied-${scheme}.png`);
      await context.close();
    }
  }
} finally {
  await plainCamera?.close();
  await barcodeCamera?.close();
  server.kill();
}

if (problems.length) {
  console.error("Problems:\n" + problems.join("\n"));
  process.exitCode = 1;
}
