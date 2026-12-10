// Captures iPhone states in light and dark, plus tablet and landscape views.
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

const videoFile = join(tmpdir(), "scancopy-ean13.y4m");
if (!existsSync(videoFile)) {
  execFileSync("python3", [join(root, "scripts/make-test-video.py"), videoFile]);
}

// Text mode reads a printed line, "Report QP123456789 ref 55".
const textVideoFile = join(tmpdir(), "scancopy-text-line.y4m");
if (!existsSync(textVideoFile)) {
  execFileSync("python3", [join(root, "scripts/make-text-video.py"), textVideoFile]);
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

// Recent Text-mode patterns. With no last pattern, entering Text mode opens
// the pattern panel; seedActivePattern makes "Starts QP" active.
const seedPatterns = () => {
  localStorage.setItem(
    "text-patterns-v1",
    JSON.stringify({
      recent: [
        { kind: "code", prefix: "QP", letters: false, numbers: false, symbols: false },
        { kind: "digits", count: 9 },
        { kind: "starts", letters: "PN", length: 10 },
        { kind: "code", suffix: "-X", letters: true, numbers: true, symbols: true },
        { kind: "custom", source: "INV-[0-9]{6}" },
      ],
      last: null,
    }),
  );
};
const seedActivePattern = () => {
  const data = JSON.parse(localStorage.getItem("text-patterns-v1"));
  data.last = data.recent[0];
  localStorage.setItem("text-patterns-v1", JSON.stringify(data));
};
const seedHalfBarcodeArea = () => {
  localStorage.setItem("scan-area-v1", JSON.stringify({ barcode: "1/2", text: "1/4" }));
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

async function newPage(browser, scheme, { init = [], clipboard = false, device = iphone } = {}) {
  const context = await browser.newContext({ ...device, colorScheme: scheme, reducedMotion: "reduce" });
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

async function closeContext(context) {
  await context.unrouteAll({ behavior: "wait" });
  await context.close();
}

async function shot(page, name) {
  // Let dialog and status transitions settle.
  await page.waitForTimeout(400);
  const scroll = await page.evaluate(() => ({ height: innerHeight, document: document.scrollingElement.scrollHeight }));
  if (scroll.document > scroll.height) problems.push(`${name}: document scroll ${scroll.document} > ${scroll.height}`);
  const scrolled = await page.evaluate(() =>
    [document.scrollingElement, ...document.querySelectorAll("body *")]
      .filter((node) => node.scrollLeft || (node !== document.scrollingElement && node.scrollTop && !node.closest("dialog")))
      .map((node) => `${node.tagName.toLowerCase()}${node.id ? "#" + node.id : ""}.${node.className} ${node.scrollLeft},${node.scrollTop}`));
  if (scrolled.length) problems.push(`${name}: scrolled ${scrolled.join("; ")}`);
  const guideClear = await page.evaluate(() => {
    if (document.querySelector("#camera").hidden) return true;
    const guide = document.querySelector("#viewfinder").getBoundingClientRect();
    const top = document.querySelector("#camera-top").getBoundingClientRect();
    const bottom = document.querySelector("#camera-bottom").getBoundingClientRect();
    return guide.height === 0 || (guide.bottom <= bottom.top && guide.top >= top.bottom);
  });
  if (!guideClear) problems.push(`${name}: guide intersects status or controls`);
  await page.screenshot({ path: join(outDir, name) });
  console.log(`wrote ${name}`);
}

async function startCamera(page) {
  await page.getByRole("button", { name: "Start camera" }).click();
  await page.locator("#camera:not([hidden])").waitFor();
}

async function checkLayout(page, kind) {
  const layout = await page.evaluate((view) => {
    const bounds = (selector) => document.querySelector(selector).getBoundingClientRect();
    const width = innerWidth;
    const height = innerHeight;
    if (view === "scanning") {
      const video = bounds("#video");
      const bar = bounds(".camera-bar");
      const control = bounds("#ctrl-history");
      const filled = (selector) => !["transparent", "rgba(0, 0, 0, 0)"].includes(getComputedStyle(document.querySelector(selector)).backgroundColor);
      return video.left <= 1 && video.top <= 1 && video.right >= width - 1 && video.bottom >= height - 1 &&
        filled("#pill") && filled(".cam-ctrl-circle") && filled(".mode-switch") &&
        bar.width <= 480 && control.height >= 64 && control.bottom <= height;
    }
    const sheet = bounds("#result");
    const copy = bounds("#btn-copy");
    const again = bounds("#btn-scan-again");
    const value = document.querySelector("#result-value");
    return sheet.width <= 480 && sheet.height <= height * 0.85 + 1 &&
      copy.height >= 48 && again.height >= 48 &&
      copy.bottom <= height && again.bottom <= height &&
      value.scrollWidth <= value.clientWidth + 1;
  }, kind);
  if (!layout) problems.push(`${kind}: layout bounds failed at ${page.viewportSize().width}x${page.viewportSize().height}`);
}

const baseArgs = ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"];
let plainCamera;
let barcodeCamera;
let textCamera;
try {
  textCamera = await chromium.launch({
    executablePath,
    args: [...baseArgs, `--use-file-for-fake-video-capture=${textVideoFile}`],
  });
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
      await closeContext(context);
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
      await page.locator("#btn-clear-all").click();
      if (await page.evaluate(() => document.activeElement?.id) !== "btn-cancel-clear") problems.push(`${scheme}: clear confirmation focus`);
      await shot(page, `06-history-clear-confirm-${scheme}.png`);
      await closeContext(context);
    }

    // Scan area at half height.
    {
      const { context, page } = await newPage(plainCamera, scheme);
      await startCamera(page);
      await page.locator("#ctrl-area").click();
      await page.locator("#ctrl-area").click();
      await page.locator("#pill", { hasText: "Line up one code in the frame" }).waitFor();
      const area = await page.evaluate(() => {
        const guide = document.querySelector("#viewfinder").getBoundingClientRect();
        const control = document.querySelector("#ctrl-area");
        return control.getAttribute("aria-label") === "Area 1/2, half height" &&
          control.textContent.trim() === "Area 1/2" &&
          JSON.parse(localStorage.getItem("scan-area-v1")).barcode === "1/2" &&
          Math.abs(guide.height - guide.width / 2) < 1;
      });
      if (!area) problems.push(`${scheme}: Scan area control, storage, or guide failed`);
      await shot(page, `02-barcode-area-half-${scheme}.png`);
      await closeContext(context);
    }

    // The fake barcode remains decodable through the half-height crop.
    {
      const { context, page } = await newPage(barcodeCamera, scheme, { clipboard: true, init: [seedHalfBarcodeArea] });
      await startCamera(page);
      await page.locator("#result[open]").waitFor({ timeout: 15000 });
      const value = await page.locator("#result-value").inputValue();
      if (value !== "4006381333931") problems.push(`${scheme}: Scan area decoded ${JSON.stringify(value)}`);
      await closeContext(context);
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
      await closeContext(context);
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
      await closeContext(context);
    }

    // 07 History empty.
    {
      const { context, page } = await newPage(plainCamera, scheme);
      await startCamera(page);
      await page.locator("#ctrl-history").click();
      await page.locator("#history[open]").waitFor();
      await shot(page, `07-history-empty-${scheme}.png`);
      await closeContext(context);
    }

    // 08 Camera permission denied.
    {
      const { context, page } = await newPage(plainCamera, scheme, { init: [denyCamera] });
      await page.getByRole("button", { name: "Start camera" }).click();
      await page.getByRole("heading", { name: "Camera access is off" }).waitFor();
      await shot(page, `08-permission-denied-${scheme}.png`);
      await closeContext(context);
    }
  }

  const ipad = {
    viewport: { width: 820, height: 1180 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15",
  };
  const ipadTouch = () => Object.defineProperty(navigator, "maxTouchPoints", { get: () => 5 });
  const landscape = { width: 1180, height: 820 };
  const phoneLandscape = { ...iphone, viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 };
  const smallPhone = { ...iphone, viewport: { width: 320, height: 640 }, deviceScaleFactor: 2 };

  {
    const { context, page } = await newPage(plainCamera, "light", { device: smallPhone });
    await shot(page, "tablet-iphone-320-start-light.png");
    await startCamera(page);
    await shot(page, "tablet-iphone-320-scanning-light.png");
    await page.locator("#ctrl-history").click();
    await shot(page, "tablet-iphone-320-history-light.png");
    await closeContext(context);
  }

  // A standalone webview may already exclude the opaque status bar while
  // still reporting an inset. Serve the CSS from this script to satisfy CSP.
  const standalone = { ...ipad, viewport: { width: 1180, height: 788 } };
  {
    const { context, page } = await newPage(plainCamera, "light", { init: [ipadTouch], device: standalone });
    await page.route("**/standalone-test.css", (route) => route.fulfill({
      contentType: "text/css", body: ":root { --safe-top: 32px; }",
    }));
    await page.addStyleTag({ url: `${URL}standalone-test.css` });
    await startCamera(page);
    await shot(page, "tablet-ipad-standalone-scanning-light.png");
    const controlLayout = await page.evaluate(() => {
      const light = document.querySelector("#ctrl-light");
      const bar = document.querySelector(".camera-bar");
      const center = () => {
        const visible = [...bar.querySelectorAll(".cam-ctrl")].filter((button) => !button.hidden);
        const edges = visible.map((button) => button.getBoundingClientRect());
        return Math.abs((edges[0].left + edges.at(-1).right) / 2 - innerWidth / 2) <= 1;
      };
      const one = center();
      light.hidden = false;
      const two = center();
      light.hidden = true;
      return one && two;
    });
    if (!controlLayout) problems.push("standalone scanning: controls not centered for 1 or 2 buttons");
    await page.locator("#ctrl-history").click();
    await shot(page, "tablet-ipad-standalone-history-light.png");
    const topVisible = await page.evaluate(() =>
      document.querySelector("#pill").getBoundingClientRect().top >= 0 &&
      document.querySelector("#history-title").getBoundingClientRect().top >= 0);
    if (!topVisible) problems.push("standalone: top content clipped");
    const noPointerRing = await page.locator("#history-title").evaluate((node) => getComputedStyle(node).outlineStyle === "none");
    if (!noPointerRing) problems.push("standalone history: pointer focus ring visible");
    await page.keyboard.press("Tab");
    const keyboardRing = await page.evaluate(() => document.documentElement.classList.contains("keyboard-input") &&
      getComputedStyle(document.activeElement).outlineStyle !== "none");
    if (!keyboardRing) problems.push("standalone history: keyboard focus ring missing");
    await closeContext(context);
  }

  // Keep each iPad state alive during rotation so resizing exercises the live app.
  {
    const { context, page } = await newPage(plainCamera, "dark", { init: [ipadTouch, seedHistory], device: ipad });
    await shot(page, "tablet-ipad-portrait-start-dark.png");
    await page.setViewportSize(landscape);
    await shot(page, "tablet-ipad-landscape-start-dark.png");
    await closeContext(context);
  }
  {
    const { context, page } = await newPage(plainCamera, "dark", { init: [ipadTouch, seedHistory], device: ipad });
    await startCamera(page);
    await page.locator("#pill", { hasText: "Point at a barcode" }).waitFor();
    await shot(page, "tablet-ipad-portrait-scanning-dark.png");
    await checkLayout(page, "scanning");
    await page.locator("#ctrl-history").click();
    await shot(page, "tablet-ipad-portrait-history-dark.png");
    await page.locator("#btn-close-history").click();
    await page.locator("#history:not([open])").waitFor({ state: "attached" });
    await page.setViewportSize(landscape);
    await shot(page, "tablet-ipad-landscape-scanning-dark.png");
    await checkLayout(page, "scanning");
    await page.locator("#ctrl-history").click();
    await shot(page, "tablet-ipad-landscape-history-dark.png");
    await page.locator("#btn-clear-all").click();
    await shot(page, "tablet-ipad-landscape-history-clear-confirm-dark.png");
    await closeContext(context);
  }
  {
    const { context, page } = await newPage(barcodeCamera, "dark", { init: [ipadTouch], clipboard: true, device: ipad });
    await startCamera(page);
    await page.locator("#result-status[data-state='copied']").waitFor({ timeout: 15000 });
    await shot(page, "tablet-ipad-portrait-result-copied-dark.png");
    await checkLayout(page, "result");
    await page.setViewportSize(landscape);
    await shot(page, "tablet-ipad-landscape-result-copied-dark.png");
    await checkLayout(page, "result");
    await closeContext(context);
  }
  {
    const { context, page } = await newPage(plainCamera, "dark", { init: [ipadTouch, denyCamera], device: ipad });
    await page.getByRole("button", { name: "Start camera" }).click();
    await page.getByRole("heading", { name: "Camera access is off" }).waitFor();
    if (!(await page.locator("#message-platform").textContent()).includes("iPhone or iPad")) {
      problems.push("iPadOS permission guidance missing");
    }
    await closeContext(context);
  }
  {
    const { context, page } = await newPage(plainCamera, "dark", { device: phoneLandscape });
    await startCamera(page);
    await page.locator("#pill", { hasText: "Point at a barcode" }).waitFor();
    await shot(page, "tablet-iphone-landscape-scanning-dark.png");
    await checkLayout(page, "scanning");
    await page.locator("#ctrl-area").click();
    await page.locator("#ctrl-area").click();
    const areaClearsControls = await page.evaluate(() => {
      const area = document.querySelector("#viewfinder").getBoundingClientRect();
      const bar = document.querySelector(".mode-row").getBoundingClientRect();
      const pill = document.querySelector("#pill").getBoundingClientRect();
      return area.bottom < bar.top && area.top > pill.bottom;
    });
    if (!areaClearsControls) problems.push("landscape Scan area overlaps pill or controls");
    await closeContext(context);
  }
  {
    const { context, page } = await newPage(barcodeCamera, "dark", { clipboard: true, device: phoneLandscape });
    await startCamera(page);
    await page.locator("#result-status[data-state='copied']").waitFor({ timeout: 15000 });
    await shot(page, "tablet-iphone-landscape-result-copied-dark.png");
    await checkLayout(page, "result");
    await page.locator("#result-value").evaluate((value) => {
      value.value = "WMS|LOC:B-14-03|SKU:88213|QTY:24|LOT:2026-11-30|EXP:2027-05-30|".repeat(8);
      window.dispatchEvent(new Event("resize"));
    });
    await checkLayout(page, "result");
    await closeContext(context);
  }

  // Text mode: pattern panel, scanning, a match, and History with a Text row.
  const textShots = async (scheme, device, prefix) => {
    const name = (n, state) => (prefix ? `${prefix}text-${state}-${scheme}.png` : `${n}-text-${state}-${scheme}.png`);
    {
      const { context, page } = await newPage(plainCamera, scheme, { init: [seedPatterns, seedActivePattern], device });
      await startCamera(page);
      await page.locator("#mode-text").click();
      await page.locator("#ctrl-pattern").click();
      await page.locator("#patterns[open]").waitFor();
      if (await page.locator("#pill").textContent() !== "") problems.push(`${prefix || "iphone-"}${scheme}: pill visible over patterns`);
      await shot(page, name("09", "patterns"));
      await page.locator("#choose-code").scrollIntoViewIfNeeded();
      await shot(page, name("09", "patterns-choices"));
      await page.locator("#choose-code").click();
      if (await page.locator("#summary-chars").textContent() !== "Matches any characters.") problems.push(`${scheme}: default Code summary`);
      await page.locator("#btn-pattern-use").click();
      if (await page.locator("#error-prefix").textContent() !== "Add a start, contains, end, or character rule.") problems.push(`${scheme}: empty Code rule accepted`);
      await page.locator("#input-contains").fill("12");
      await page.locator("#input-suffix").fill("-X");
      await page.getByRole("switch", { name: "Letters" }).check();
      await page.getByRole("switch", { name: "Numbers" }).check();
      await page.getByRole("switch", { name: "Symbols" }).check();
      if (await page.locator("#summary-chars").textContent() !== "Letters and numbers, at least one of each. Symbols allowed.") problems.push(`${scheme}: changed Code summary`);
      await page.locator("#input-length").fill("6");
      await page.locator("#summary-chars").scrollIntoViewIfNeeded();
      await shot(page, name("09", "code-form"));
      await page.locator("#btn-pattern-use").click();
      await page.locator("#ctrl-pattern").click();
      if (await page.getByRole("button", { name: "Use Contains 12, Ends -X, 6 chars, Letters + numbers + symbols, active" }).count() !== 1) problems.push(`${scheme}: Code form did not save rules`);
      await page.getByRole("button", { name: "Edit Contains 12, Ends -X, 6 chars, Letters + numbers + symbols" }).click();
      if (await page.locator("#input-contains").inputValue() !== "12") problems.push(`${scheme}: Contains edit not prefilled`);
      await page.locator("#btn-patterns-cancel").click();
      await page.getByRole("button", { name: "Edit Starts PN, 10 chars" }).click();
      if (await page.locator("#input-prefix").inputValue() !== "PN" || await page.locator("#input-length").inputValue() !== "10") problems.push(`${scheme}: migrated Code edit not prefilled`);
      if (await page.locator("#summary-chars").textContent() !== "Matches any characters.") problems.push(`${scheme}: prefilled Code summary`);
      await page.locator("#btn-patterns-cancel").click();
      if (await page.getByRole("button", { name: "Use Starts PN, 10 chars" }).count() !== 1) problems.push(`${scheme}: old Starts pattern did not migrate`);
      await page.getByRole("button", { name: "Remove Starts QP" }).click();
      if (await page.evaluate(() => document.activeElement?.textContent?.trim()) !== "Cancel") problems.push(`${prefix || "iphone-"}${scheme}: pattern confirmation focus`);
      await shot(page, name("09", "patterns-remove-confirm"));
      await page.keyboard.press("Escape");
      if (await page.evaluate(() => document.activeElement?.getAttribute("aria-label")) !== "Remove Starts QP") {
        problems.push(`${prefix || "iphone-"}${scheme}: Escape did not restore Remove focus`);
      }
      await page.getByRole("button", { name: "Use Starts QP" }).click();
      await page.locator("#pill", { hasText: "Point at text" }).waitFor({ timeout: 30000 });
      await shot(page, name("10", "scanning"));
      await checkLayout(page, "scanning");
      if (!prefix) {
        const defaultArea = await page.locator("#ctrl-area").getAttribute("aria-label");
        if (defaultArea !== "Area 1/4, quarter height") problems.push(`${scheme}: Text default area ${defaultArea}`);
        await page.locator("#ctrl-area").click();
        await page.locator("#pill", { hasText: "Point at text" }).waitFor({ timeout: 30000 });
        const fullArea = await page.evaluate(() => {
          const guide = document.querySelector("#viewfinder").getBoundingClientRect();
          return document.querySelector("#ctrl-area").getAttribute("aria-label") === "Area 1/1, full height" &&
            Math.abs(guide.height - guide.width) < 1;
        });
        if (!fullArea) problems.push(`${scheme}: Text full Scan area failed`);
        await shot(page, `10-text-area-full-${scheme}.png`);
      }
      const chrome = await page.evaluate(() => ({
        summary: document.querySelector("#pattern-summary").textContent,
        pattern: document.querySelector("#ctrl-pattern").getAttribute("aria-label"),
        pressed: document.querySelector("#mode-text").getAttribute("aria-pressed"),
        areaVisible: !document.querySelector("#ctrl-area").hidden,
        targets: [...document.querySelectorAll(".mode-btn, #ctrl-pattern")].every(
          (b) => b.getBoundingClientRect().height >= 48,
        ),
        bottom: document.querySelector("#ctrl-history").getBoundingClientRect().bottom <= innerHeight,
      }));
      if (chrome.summary !== "Looking for codes starting with QP" || chrome.pressed !== "true" || !chrome.areaVisible || !chrome.targets || !chrome.bottom ||
        chrome.pattern !== "Pattern: Starts QP. Change pattern") {
        problems.push(`${prefix || "iphone-"}${scheme} text chrome: ${JSON.stringify(chrome)}`);
      }
      // An empty-matching custom pattern is refused inline.
      await page.locator("#ctrl-pattern").click();
      await page.locator("#advanced-summary").click();
      await page.locator("#choose-custom").click();
      await page.locator("#input-regex").fill("[0-9]*");
      await page.locator("#btn-pattern-use").click();
      const error = await page.locator("#error-regex").textContent();
      const focused = await page.evaluate(() => document.activeElement?.id);
      if (!error.includes("matches empty") || focused !== "input-regex") {
        problems.push(`${prefix || "iphone-"}${scheme}: regex error ${JSON.stringify(error)}, focus ${focused}`);
      }
      await closeContext(context);
    }
    {
      const { context, page } = await newPage(textCamera, scheme, {
        init: [seedHistory, seedPatterns, seedActivePattern],
        clipboard: true,
        device,
      });
      await startCamera(page);
      await page.locator("#mode-text").click();
      await page.locator("#result[open]").waitFor({ timeout: 60000 });
      await page.locator("#result-status[data-state='copied']").waitFor();
      const value = await page.locator("#result-value").inputValue();
      const clip = await page.evaluate(() => navigator.clipboard.readText());
      if (value !== "QP123456789" || clip !== value) problems.push(`${prefix || "iphone-"}${scheme}: text result ${value}, clipboard ${clip}`);
      await shot(page, name("11", "result"));
      await checkLayout(page, "result");
      await page.locator("#btn-scan-again").click();
      await page.locator("#result:not([open])").waitFor({ state: "attached" });
      await page.locator("#ctrl-history").click();
      await page.locator("#history[open]").waitFor();
      if (await page.locator("#pill").textContent() !== "") problems.push(`${prefix || "iphone-"}${scheme}: pill visible over history`);
      const meta = await page.locator(".row-meta").first().textContent();
      if (!meta.startsWith("Starts QP · ") || await page.locator(".row-tag").first().textContent() !== "Text") {
        problems.push(`${prefix || "iphone-"}${scheme}: history tag or meta ${meta}`);
      }
      await shot(page, name("12", "history"));
      await closeContext(context);
    }
  };
  for (const scheme of ["light", "dark"]) await textShots(scheme, iphone, "");
  for (const scheme of ["light", "dark"]) {
    const device = { ...iphone, viewport: { width: 390, height: 664 } };
    const { context, page } = await newPage(plainCamera, scheme, { init: [seedPatterns, seedActivePattern], device });
    await startCamera(page);
    await page.locator("#mode-text").click();
    await checkLayout(page, "scanning");
    await page.setViewportSize({ width: 390, height: 744 });
    await page.waitForFunction(() => document.querySelector("#video").getBoundingClientRect().height >= innerHeight - 1);
    await checkLayout(page, "scanning");
    await page.setViewportSize({ width: 390, height: 664 });
    await page.waitForFunction(() => document.querySelector("#video").getBoundingClientRect().height >= innerHeight - 1);
    await page.locator("#ctrl-area").click();
    if (await page.locator("#ctrl-area").getAttribute("aria-label") !== "Area 1/1, full height") {
      problems.push(`${scheme}: short iPhone Text area did not reach 1/1`);
    }
    const patternLines = await page.locator("#ctrl-pattern-label").evaluate((label) =>
      label.getBoundingClientRect().height / parseFloat(getComputedStyle(label).lineHeight));
    if (patternLines > 1.05) problems.push(`${scheme}: Pattern label wraps`);
    await shot(page, `10-text-area-full-iphone-browser-${scheme}.png`);
    await closeContext(context);
  }
  await textShots("dark", { ...ipad, viewport: landscape }, "tablet-ipad-landscape-");

  // A custom pattern that backtracks past the match budget on the test line
  // must leave both Pattern and Try again available, without reloading OCR.
  {
    const slow = () => {
      const pattern = { kind: "custom", source: "((\\w|\\d|[0-9])+)+!" };
      localStorage.setItem("text-patterns-v1", JSON.stringify({ recent: [pattern], last: pattern }));
    };
    const { context, page } = await newPage(textCamera, "light", { init: [slow] });
    await startCamera(page);
    await page.locator("#mode-text").click();
    await page.waitForFunction(() => document.querySelector("#pill").textContent.startsWith("Pattern too slow"), null, { timeout: 60000 });
    const controls = await page.evaluate(() => [
      document.querySelector("#ctrl-pattern").hidden,
      document.querySelector("#btn-ocr-retry").hidden,
    ]);
    if (controls[0] || controls[1]) problems.push(`slow pattern: Pattern hidden ${controls[0]}, Try again hidden ${controls[1]}`);
    await page.locator("#btn-ocr-retry").click();
    const pill = await page.locator("#pill").textContent();
    if (pill !== "Get ready") problems.push(`slow pattern: Try again shows "${pill}"`);
    await closeContext(context);
  }
} finally {
  await textCamera?.close();
  await plainCamera?.close();
  await barcodeCamera?.close();
  server.kill();
}

if (problems.length) {
  console.error("Problems:\n" + problems.join("\n"));
  process.exitCode = 1;
}
