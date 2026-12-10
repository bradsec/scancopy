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
import { mkdirSync, readFileSync, existsSync, writeFileSync } from "node:fs";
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
const readVideoFile = join(tmpdir(), "scancopy-read-page.y4m");
const blankVideoFile = join(tmpdir(), "scancopy-read-blank.y4m");
const darkVideoFile = join(tmpdir(), "scancopy-read-dark.y4m");
execFileSync("python3", [join(root, "scripts/make-read-video.py"), readVideoFile]);
execFileSync("python3", [join(root, "scripts/make-read-video.py"), blankVideoFile, "--blank"]);
execFileSync("python3", [join(root, "scripts/make-read-video.py"), darkVideoFile, "--dark"]);

// Two codes in one frame, stacked so both stay on screen in portrait: an
// EAN-13 above the centre and a QR code below it (code chooser), and a QR
// code above a Data Matrix (type lock, the egg carton case).
const { writeBarcode } = await import("zxing-wasm/writer");
const matrixFile = async (name, text, format) => {
  const file = join(tmpdir(), `scancopy-${name}.txt`);
  const { symbol, error } = await writeBarcode(text, { format });
  if (error) throw new Error(error);
  const rows = [];
  for (let y = 0; y < symbol.height; y++) {
    let row = "";
    for (let x = 0; x < symbol.width; x++) row += symbol.data[y * symbol.width + x] === 0 ? "1" : "0";
    rows.push(row);
  }
  writeFileSync(file, rows.join("\n") + "\n");
  return file;
};
const QR_VALUE = "https://example.com/p/5012345678900";
const DM_VALUE = "LOT 2026-11-30";
const qrFile = await matrixFile("qr", QR_VALUE, "QRCode");
const dmFile = await matrixFile("dm", DM_VALUE, "DataMatrix");
const pairVideoFile = join(tmpdir(), "scancopy-ean13-qr.y4m");
execFileSync("python3", [join(root, "scripts/make-test-video.py"), pairVideoFile, "ean@300", `${qrFile}@560`]);
const eggVideoFile = join(tmpdir(), "scancopy-qr-datamatrix.y4m");
execFileSync("python3", [join(root, "scripts/make-test-video.py"), eggVideoFile, `${qrFile}@230`, `${dmFile}@520`]);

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

const fakeSpeech = () => {
  window.speechCalls = [];
  window.SpeechSynthesisUtterance = class {
    constructor(text) { this.text = text; }
  };
  Object.defineProperty(window, "speechSynthesis", { configurable: true, value: {
    getVoices: () => [{ lang: "en-AU" }],
    cancel: () => window.speechCalls.push("cancel"),
    pause: () => window.speechCalls.push("pause"),
    resume: () => window.speechCalls.push("resume"),
    speak: (utterance) => {
      window.speechCalls.push(utterance);
      queueMicrotask(() => utterance.onstart?.());
    },
  } });
  Element.prototype.scrollIntoView = function (options) { window.speechScroll = options; };
};

// Records each camera request so a check can tell whether a mode switch
// restarted the stream and which profile the latest stream used.
const recordStreams = () => {
  const getUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  window.cameraRequests = [];
  navigator.mediaDevices.getUserMedia = async (constraints) => {
    const request = { width: constraints?.video?.width?.ideal, stream: null };
    window.cameraRequests.push(request);
    request.stream = await getUserMedia(constraints);
    return request.stream;
  };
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
let pairCamera;
let eggCamera;
let readCamera;
let blankCamera;
let darkCamera;
try {
  readCamera = await chromium.launch({ executablePath, args: [...baseArgs, `--use-file-for-fake-video-capture=${readVideoFile}`] });
  blankCamera = await chromium.launch({ executablePath, args: [...baseArgs, `--use-file-for-fake-video-capture=${blankVideoFile}`] });
  darkCamera = await chromium.launch({ executablePath, args: [...baseArgs, `--use-file-for-fake-video-capture=${darkVideoFile}`] });
  pairCamera = await chromium.launch({
    executablePath,
    args: [...baseArgs, `--use-file-for-fake-video-capture=${pairVideoFile}`],
  });
  eggCamera = await chromium.launch({
    executablePath,
    args: [...baseArgs, `--use-file-for-fake-video-capture=${eggVideoFile}`],
  });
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
    {
      const { context, page } = await newPage(readCamera, scheme, { device: iphone, clipboard: true, init: [fakeSpeech, recordStreams] });
      await startCamera(page);
      await page.locator("#mode-read").click();
      if (await page.locator("#ctrl-area").isVisible() || await page.locator("#ctrl-type").isVisible()) problems.push(`${scheme}: Read shows Area or Type`);
      if (await page.evaluate(() => localStorage.getItem("scan-mode-v1")) !== "read") problems.push(`${scheme}: Read mode not persisted`);
      await shot(page, `13-read-camera-${scheme}.png`);
      await page.waitForTimeout(2000);
      if (await page.locator("#read-result[open], #read-processing[open]").count()) problems.push(`${scheme}: Read captured without shutter`);
      await page.locator("#read-shutter").click();
      await page.locator("#read-result[open]").waitFor({ timeout: 30000 });
      await shot(page, `14-read-result-${scheme}.png`);
      const readText = await page.locator("#read-result-text").textContent();
      if (!readText.includes("Read every word") || !readText.includes("Open the pack")) problems.push(`${scheme}: Read text ${JSON.stringify(readText)}`);
      if (!await page.locator("#read-result-title:focus").count()) problems.push(`${scheme}: reader title lacks focus`);
      if (!await page.locator("#read-result-text p, #read-result-text h2, #read-result-text ol").count()) problems.push(`${scheme}: reader lacks semantic text`);
      if (await page.locator("#read-aloud").textContent() !== "Read aloud") problems.push(`${scheme}: Read aloud label missing`);
      // Every visible dock control fits its label, at phone widths, in each speech state.
      const dockFits = async (state) => {
        const original = page.viewportSize();
        for (const width of [320, 375, 390]) {
          await page.setViewportSize({ width, height: original.height });
          const overflow = await page.evaluate(() => [...document.querySelectorAll(".reader-dock button")]
            .filter((button) => button.offsetParent && button.scrollWidth > button.clientWidth).map((button) => button.id));
          if (overflow.length) problems.push(`${scheme}: dock labels overflow at ${width}px while ${state}: ${overflow.join(", ")}`);
        }
        await page.setViewportSize(original);
      };
      await dockFits("idle");
      await page.locator("#read-aloud").click();
      await page.waitForFunction(() => document.querySelector("#read-aloud").textContent === "Pause");
      await dockFits("speaking");
      if (await page.locator(".reader-sentence-current").count() !== 1 || !await page.locator("#read-larger").isHidden() || await page.locator("#read-stop").isHidden()) problems.push(`${scheme}: speech start controls or highlight`);
      if (await page.evaluate(() => window.speechScroll?.behavior) !== "instant") problems.push(`${scheme}: reduced motion speech scroll`);
      const firstSentence = await page.locator(".reader-sentence-current").textContent();
      await page.locator("#read-aloud").click();
      if (await page.locator("#read-aloud").textContent() !== "Resume") problems.push(`${scheme}: Pause label`);
      await dockFits("paused");
      await page.locator("#read-aloud").click();
      await page.evaluate(() => window.speechCalls.find((call) => typeof call === "object").onend());
      await page.waitForFunction((first) => document.querySelector(".reader-sentence-current")?.textContent !== first, firstSentence);
      if (await page.locator("#read-aloud").textContent() !== "Pause") problems.push(`${scheme}: Resume label or sentence advance`);
      await page.locator("#read-stop").click();
      if (await page.locator("#read-aloud").textContent() !== "Read aloud" || await page.locator(".reader-sentence-current").count()) problems.push(`${scheme}: Stop did not reset`);
      if (await page.locator("#read-result-text").evaluate((node) => getComputedStyle(node).fontSize) !== "24px") problems.push(`${scheme}: reader default is not 24px`);
      for (let i = 0; i < 5; i++) await page.locator("#read-larger").click({ force: true });
      if (await page.locator("#read-result").getAttribute("data-size") !== "5" || !await page.locator("#read-larger").isDisabled()) problems.push(`${scheme}: reader upper size bound`);
      await dockFits("at the largest size");
      await page.setViewportSize({ width: 320, height: 700 });
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth || document.querySelector("#read-result-scroll").scrollWidth > document.querySelector("#read-result-scroll").clientWidth)) problems.push(`${scheme}: reader scrolls horizontally at 320px`);
      await page.locator("#read-copy").click();
      await page.waitForFunction(() => document.querySelector("#read-copy-status").textContent.length > 0);
      if (await page.locator("#read-copy-status").textContent() !== "Copied to clipboard") problems.push(`${scheme}: reader Copy failed`);
      if (!await page.evaluate(async () => (await navigator.clipboard.readText()).includes("Open the pack"))) problems.push(`${scheme}: reader copied wrong text`);
      await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw new Error("blocked"); }; });
      await page.locator("#read-copy").click();
      await page.waitForFunction(() => document.querySelector("#read-copy-status").textContent.includes("Select the text"));
      if (await page.locator("#read-copy-fallback").isHidden() || !await page.locator("#read-copy-fallback:focus").count()) problems.push(`${scheme}: reader manual copy fallback missing`);
      for (let i = 0; i < 5; i++) await page.locator("#read-smaller").click({ force: true });
      if (await page.locator("#read-result").getAttribute("data-size") !== "1" || !await page.locator("#read-smaller").isDisabled()) problems.push(`${scheme}: reader lower size bound`);
      if (await page.evaluate(() => localStorage.getItem("read-size-v1")) !== "1") problems.push(`${scheme}: reader size not persisted`);
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) problems.push(`${scheme}: reader scrolls horizontally at smallest size`);
      await page.locator("#read-result-text").evaluate((node) => { node.textContent = "<script>alert(1)</script>"; });
      if (await page.locator("#read-result-text script").count() || await page.locator("#read-result-text").textContent() !== "<script>alert(1)</script>") problems.push(`${scheme}: OCR script became markup`);
      // Add more: the camera takes part 2 with Back to text in place of the mode switch.
      const addPart = async () => {
        await page.locator("#read-add-more").click();
        await page.locator("#read-back").waitFor();
        await page.waitForFunction(() => document.querySelector("#pill").textContent === "Part 2: point at the next part", null, { timeout: 30000 })
          .catch(() => problems.push(`${scheme}: Add more pill`));
        if (await page.locator("#mode-switch").isVisible() || await page.locator("#read-shutter-label").textContent() !== "Take photo of part 2") problems.push(`${scheme}: Add more camera chrome`);
        if (await page.locator("#read-shutter").isDisabled()) problems.push(`${scheme}: shutter disabled in Add more`);
      };
      await addPart();
      if (!await page.locator("#read-shutter:focus").count()) problems.push(`${scheme}: Add more did not focus the shutter`);
      await shot(page, `16-read-add-more-${scheme}.png`);
      await page.locator("#read-shutter").click();
      await page.locator("#read-result[open]").waitFor({ timeout: 30000 });
      if (JSON.stringify(await page.locator("#read-result-text h2.reader-part").allTextContents()) !== JSON.stringify(["Part 1", "Part 2"])) problems.push(`${scheme}: part labels`);
      if (await page.evaluate(() => document.activeElement?.textContent) !== "Part 2") problems.push(`${scheme}: new part heading lacks focus`);
      if (await page.locator("#read-result-text h3").count() < 2) problems.push(`${scheme}: headings under parts are not h3`);
      if (await page.locator("#read-retake-part").textContent() !== "Retake part 2") problems.push(`${scheme}: Retake part label`);
      await page.waitForFunction(() => document.querySelector("#read-result-live").textContent === "Part 2 added.", null, { timeout: 2000 })
        .catch(() => problems.push(`${scheme}: part added not announced`));
      await shot(page, `17-read-two-parts-${scheme}.png`);
      // Retake part 2 keeps part 1; Back to text returns to it.
      await page.locator("#read-retake-part").click();
      await page.locator("#read-back").waitFor();
      if (await page.locator("#read-shutter-label").textContent() !== "Take photo of part 2") problems.push(`${scheme}: Retake part did not return to part 2`);
      await page.locator("#read-back").click();
      await page.locator("#read-result[open]").waitFor();
      if (await page.locator("#read-result-text .reader-part").count() || !(await page.locator("#read-result-text").textContent()).includes("Open the pack")) problems.push(`${scheme}: Back to text lost part 1`);
      if (await page.locator("#read-retake-part").textContent() !== "Retake") problems.push(`${scheme}: single part Retake label`);
      await addPart();
      await page.locator("#read-shutter").click();
      await page.locator("#read-result[open]").waitFor({ timeout: 30000 });
      // Done with 2 unsaved parts asks first; Escape keeps reading.
      await page.locator("#read-done").click();
      if (await page.locator("#read-confirm").isHidden() || !await page.locator("#read-keep:focus").count() || await page.locator("#read-actions").isVisible()) problems.push(`${scheme}: Done confirmation`);
      await shot(page, `18-read-done-confirm-${scheme}.png`);
      await page.keyboard.press("Escape");
      if (!await page.locator("#read-result[open]").count() || await page.locator("#read-confirm").isVisible() || !await page.locator("#read-done:focus").count()) problems.push(`${scheme}: Escape on the confirmation`);
      await page.locator("#read-done").click();
      await page.locator("#read-discard").click();
      // The camera view is still restarting here, so check the chrome state, not visibility.
      if (await page.locator("#read-result[open]").count() || !await page.locator("#read-back[hidden]").count() || await page.locator("#mode-switch[hidden]").count()) problems.push(`${scheme}: Discard did not return to the camera`);
      // Barcode while the Read restart from Done is still pending: the start
      // settles with the Read profile and must restart once at the scan profile.
      await page.locator("#mode-barcode").click();
      if (!await page.locator("#ctrl-type").isVisible()) problems.push(`${scheme}: Barcode Type missing after Read`);
      const scanLive = () => {
        const last = window.cameraRequests.at(-1);
        return last?.width === 1280 && last.stream?.active && document.querySelector("#video").srcObject === last.stream;
      };
      await page.waitForFunction(scanLive, null, { timeout: 10000 }).catch(() => problems.push(`${scheme}: Barcode after Read did not settle on the scan profile`));
      const requestsBefore = await page.evaluate(() => window.cameraRequests.length);
      await page.locator("#mode-text").click();
      await page.waitForTimeout(1000);
      if (await page.evaluate(() => window.cameraRequests.length) !== requestsBefore || !await page.evaluate(scanLive)) problems.push(`${scheme}: Barcode to Text restarted the camera`);
      if (!await page.locator("#ctrl-pattern").isVisible()) problems.push(`${scheme}: Text Pattern missing after Read`);
      await closeContext(context);
    }
    // Saved reads: no autosave, Save and its failure, Done confirmation Save,
    // merged History, reopen, Delete, and Clear all across both stores.
    {
      const { context, page } = await newPage(readCamera, scheme, { device: iphone, init: [seedHistory] });
      const savedCount = () => page.evaluate(() => JSON.parse(localStorage.getItem("read-history-v1") ?? "[]").length);
      const failStore = (on) => page.evaluate((fail) => {
        const proto = Object.getPrototypeOf(localStorage);
        window.realSet ??= proto.setItem;
        window.realRemove ??= proto.removeItem;
        proto.setItem = fail ? function (key, value) { if (key === "read-history-v1") throw new Error("quota"); return window.realSet.call(this, key, value); } : window.realSet;
        proto.removeItem = fail ? function (key) { if (key === "read-history-v1") throw new Error("blocked"); return window.realRemove.call(this, key); } : window.realRemove;
      }, on);
      const capture = async () => {
        await page.locator("#read-shutter").click();
        await page.locator("#read-result[open]").waitFor({ timeout: 30000 });
      };
      await startCamera(page);
      await page.locator("#mode-read").click();
      await capture();
      if (await savedCount() !== 0) problems.push(`${scheme}: a read was saved without Save`);
      if (await page.locator("#read-save").textContent() !== "Save" || await page.locator("#read-delete").isVisible()) problems.push(`${scheme}: reader Save control`);
      await failStore(true);
      await page.locator("#read-save").click();
      if (await page.locator("#read-copy-status").textContent() !== "Couldn't save. Storage on this device is full or turned off." || await page.locator("#read-save").isDisabled()) problems.push(`${scheme}: Save failure not reported honestly`);
      await failStore(false);
      await page.locator("#read-save").click();
      if (await page.locator("#read-save").textContent() !== "Saved" || !await page.locator("#read-save").isDisabled() || await page.locator("#read-copy-status").textContent() !== "Saved to History" || await savedCount() !== 1) problems.push(`${scheme}: Save did not save`);
      await shot(page, `20-read-saved-${scheme}.png`);
      // A new part makes the read unsaved again; Done offers Save and close.
      await page.locator("#read-add-more").click();
      await page.locator("#read-back").waitFor();
      await capture();
      if (await page.locator("#read-save").isDisabled()) problems.push(`${scheme}: Save stayed disabled after Add more`);
      await page.locator("#read-done").click();
      if (await page.locator("#read-save-close").isHidden() || await page.locator("#read-save-close").textContent() !== "Save and close") problems.push(`${scheme}: Done confirmation lacks Save and close`);
      await page.locator("#read-save-close").click();
      if (await page.locator("#read-result[open]").count() || await savedCount() !== 2) problems.push(`${scheme}: Save and close`);
      await page.locator("#camera:not([hidden])").waitFor();
      // History merges both stores newest first.
      await page.locator("#ctrl-history").click();
      await page.locator("#history[open]").waitFor();
      const expected = await page.evaluate(() => [
        ...JSON.parse(localStorage.getItem("read-history-v1")).map((read) => ({ time: read.time, text: read.title, read: 1 })),
        ...JSON.parse(localStorage.getItem("scan-history-v1")).map((scan) => ({ time: scan.time, text: scan.value, read: 0 })),
      ].sort((a, b) => b.time - a.time || b.read - a.read).map((row) => row.text));
      if (JSON.stringify(await page.locator("#history-list .row-value").allTextContents()) !== JSON.stringify(expected)) problems.push(`${scheme}: History is not merged by time`);
      const scanTotal = await page.evaluate(() => JSON.parse(localStorage.getItem("scan-history-v1")).length);
      if (await page.locator("#history-count").textContent() !== `${scanTotal} scans, 2 saved reads on this device`) problems.push(`${scheme}: mixed History count`);
      if (await page.locator("#history-list [data-read-id]").count() !== 2 || await page.locator("#read-row-hint").textContent() !== "Opens the text" || await page.locator("#history-list [data-read-id] .row-tag").first().textContent() !== "Read") problems.push(`${scheme}: Read rows`);
      await shot(page, `21-history-mixed-${scheme}.png`);
      // Reopen, then Delete with its confirmation.
      await page.locator("#history-list [data-read-id]").first().click();
      await page.locator("#read-result[open]").waitFor();
      if (!await page.locator("#read-delete").isVisible() || await page.locator("#read-save").isVisible() || await page.locator("#read-add-more").isVisible() || await page.locator("#read-result-title").textContent() !== "DIRECTIONS" || !(await page.locator("#read-result-text").textContent()).includes("Open the pack")) problems.push(`${scheme}: saved read did not reopen`);
      await page.locator("#read-done").click();
      if (await page.locator("#read-result[open]").count() || !await page.locator("#history[open]").count() || !await page.evaluate(() => document.activeElement?.dataset.readId)) problems.push(`${scheme}: Done from a saved read did not return to its row`);
      await page.locator("#history-list [data-read-id]").first().click();
      await page.locator("#read-delete").click();
      if (await page.locator("#read-confirm-text").textContent() !== "Delete this read? This can't be undone." || await page.locator("#read-save-close").isVisible() || !await page.locator("#read-keep:focus").count()) problems.push(`${scheme}: Delete confirmation`);
      await shot(page, `22-read-delete-confirm-${scheme}.png`);
      await page.locator("#read-keep").click();
      if (!await page.locator("#read-delete:focus").count() || await savedCount() !== 2) problems.push(`${scheme}: Delete Cancel`);
      await page.locator("#read-delete").click();
      await page.locator("#read-discard").click();
      if (await page.locator("#read-result[open]").count() || await savedCount() !== 1 || await page.locator("#history-list [data-read-id]").count() !== 1) problems.push(`${scheme}: Delete did not remove the read`);
      await page.waitForFunction(() => document.querySelector("#history-live").textContent === "Read deleted.", null, { timeout: 2000 })
        .catch(() => problems.push(`${scheme}: Delete not announced`));
      // Clear all names both counts; a refused removal is reported, not hidden.
      await page.locator("#btn-clear-all").click();
      if (await page.locator("#confirm-text").textContent() !== `Clear all ${scanTotal} scans and 1 saved read? This can't be undone.`) problems.push(`${scheme}: mixed Clear all question`);
      await shot(page, `23-history-clear-mixed-${scheme}.png`);
      await failStore(true);
      await page.locator("#btn-confirm-clear").click();
      if (await page.locator("#confirm-text").textContent() !== "Couldn't clear history. Try again." || await savedCount() !== 1 || await page.locator("#history-list [data-read-id]").count() !== 1) problems.push(`${scheme}: Clear all failure not honest`);
      await failStore(false);
      await page.locator("#btn-confirm-clear").click();
      if (await savedCount() !== 0 || await page.evaluate(() => localStorage.getItem("scan-history-v1")) !== null || await page.locator("#history-empty").isHidden()) problems.push(`${scheme}: Clear all did not clear both stores`);
      await closeContext(context);
    }
    {
      const { context, page } = await newPage(blankCamera, scheme, { device: iphone });
      await startCamera(page);
      await page.locator("#mode-read").click();
      await page.locator("#read-shutter").click();
      await page.locator("#read-processing[open]").waitFor();
      await page.locator("#read-cancel").click();
      if (await page.locator("#read-result[open], #read-failure[open]").count()) problems.push(`${scheme}: canceled Read opened a sheet`);
      await page.locator("#read-shutter").click();
      await page.locator("#read-failure[open]").waitFor({ timeout: 30000 });
      await shot(page, `15-read-failure-${scheme}.png`);
      if (!await page.locator("#read-failure-reason").textContent()) problems.push(`${scheme}: Read failure has no reason`);
      await page.locator("#read-retake").click();
      if (!await page.locator("#read-shutter").isVisible()) problems.push(`${scheme}: Retake did not return to camera`);
      await page.locator("#read-shutter").click();
      await page.locator("#read-failure[open]").waitFor({ timeout: 30000 });
      await page.keyboard.press("Escape");
      const live = await page.evaluate(() => !document.querySelector("#read-failure").open &&
        !document.querySelector("#video").hidden && !document.querySelector("#video").paused &&
        document.querySelector("#frame").hidden && !document.querySelector("#viewfinder").classList.contains("locked"));
      if (!live) problems.push(`${scheme}: Escape on the Read failure sheet left the frame frozen`);
      if (!await page.locator("#read-shutter:focus").count()) problems.push(`${scheme}: Escape on the Read failure sheet did not focus the shutter`);
      await closeContext(context);
    }
    {
      const { context, page } = await newPage(darkCamera, scheme, { device: iphone });
      await startCamera(page);
      await page.locator("#mode-read").click();
      await page.waitForFunction(() => document.querySelector("#pill").textContent === "Too dark: find more light", null, { timeout: 30000 })
        .catch(() => problems.push(`${scheme}: dark hint missing`));
      await page.waitForFunction(() => document.querySelector("#live").textContent === "Too dark: find more light", null, { timeout: 5000 })
        .catch(() => problems.push(`${scheme}: dark hint not announced`));
      if (await page.locator("#read-shutter").isDisabled()) problems.push(`${scheme}: hint disabled the shutter`);
      await shot(page, `19-read-hint-dark-${scheme}.png`);
      await closeContext(context);
    }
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
  {
    const { context, page } = await newPage(barcodeCamera, "light", { clipboard: true, device: smallPhone });
    await startCamera(page);
    await page.locator("#result-status[data-state='copied']").waitFor({ timeout: 15000 });
    await shot(page, "tablet-iphone-320-result-copied-light.png");
    await closeContext(context);
  }
  {
    const { context, page } = await newPage(plainCamera, "light", { init: [seedPatterns, seedActivePattern], device: smallPhone });
    await startCamera(page);
    await page.locator("#mode-text").click();
    await shot(page, "tablet-iphone-320-text-scanning-light.png");
    await page.locator("#ctrl-pattern").click();
    await page.locator("#patterns[open]").waitFor();
    await shot(page, "tablet-iphone-320-text-patterns-light.png");
    await closeContext(context);
  }
  {
    const { context, page } = await newPage(readCamera, "light", { clipboard: true, device: smallPhone, init: [fakeSpeech] });
    await startCamera(page);
    await page.locator("#mode-read").click();
    await shot(page, "tablet-iphone-320-read-camera-light.png");
    await page.locator("#read-shutter").click();
    await page.locator("#read-result[open]").waitFor({ timeout: 30000 });
    await shot(page, "tablet-iphone-320-read-result-light.png");
    await page.locator("#read-aloud").click();
    await page.waitForFunction(() => document.querySelector("#read-aloud").textContent === "Pause");
    await shot(page, "tablet-iphone-320-read-speaking-light.png");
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

  // Barcode type lock (C4, C5, C7, C10) and the code chooser (C1 to C3, C8,
  // C9). EAN_VALUE is code 1 in the pair clip: nearest the frame centre.
  const EAN_VALUE = "4006381333931";
  // Init scripts are sent as source, so each stored value is its own function.
  const seedTypeQr = () => localStorage.setItem("code-type-v1", "qr");
  const seedTypeLinear = () => localStorage.setItem("code-type-v1", "linear");
  const seedTypeInvalid = () => localStorage.setItem("code-type-v1", "barcode");
  const seedQuarterArea = () => localStorage.setItem("scan-area-v1", JSON.stringify({ barcode: "1/4", text: "1/4" }));
  // Records every modal opened, so a run can prove the chooser never opened.
  const recordModals = () => {
    const showModal = HTMLDialogElement.prototype.showModal;
    window.__modals = [];
    HTMLDialogElement.prototype.showModal = function () {
      window.__modals.push(this.id);
      return showModal.call(this);
    };
  };
  const historyValues = (page) => page.evaluate(() =>
    JSON.parse(localStorage.getItem("scan-history-v1") ?? "[]").map((entry) => entry.value));
  const typeState = (page) => page.evaluate(() => {
    const control = document.querySelector("#ctrl-type");
    return {
      label: control.textContent.trim(),
      name: control.getAttribute("aria-label"),
      locked: control.hasAttribute("data-locked"),
      hidden: control.hidden,
      stored: localStorage.getItem("code-type-v1"),
      pill: document.querySelector("#pill").textContent,
    };
  });
  const expectEqual = (label, actual, expected) => {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      problems.push(`${label}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
    }
  };
  const lockedResult = async (browser, scheme, device, init, expected, label) => {
    const { context, page } = await newPage(browser, scheme, { clipboard: true, device, init: [recordModals, ...init] });
    await startCamera(page);
    await page.locator("#result[open]").waitFor({ timeout: 15000 });
    expectEqual(`${label} value`, await page.locator("#result-value").inputValue(), expected);
    expectEqual(`${label} modals`, await page.evaluate(() => window.__modals), ["result"]);
    await closeContext(context);
  };

  const typeLockShots = async (scheme, device, prefix) => {
    const { context, page } = await newPage(plainCamera, scheme, { device });
    await startCamera(page);
    await page.locator("#pill", { hasText: "Point at a barcode" }).waitFor();
    expectEqual(`${prefix}${scheme} type default`, await typeState(page), {
      label: "Type: All", name: "Type: All, reads every code", locked: false, hidden: false, stored: null, pill: "Point at a barcode",
    });
    await page.locator("#ctrl-type").click();
    if (await page.locator("#pill").textContent() !== "Get ready") problems.push(`${prefix}${scheme}: Type change did not pause`);
    await page.locator("#pill", { hasText: "Point at a barcode. QR is off." }).waitFor();
    expectEqual(`${prefix}${scheme} type barcode`, await typeState(page), {
      label: "Type: Barcode", name: "Type: Barcode, reads barcodes only, not QR codes", locked: true, hidden: false,
      stored: "linear", pill: "Point at a barcode. QR is off.",
    });
    await shot(page, `11-type-lock-${prefix}barcode-${scheme}.png`);
    await page.locator("#ctrl-type").click();
    await page.locator("#pill", { hasText: "Point at a QR code" }).waitFor();
    expectEqual(`${prefix}${scheme} live`, await page.locator("#live").textContent(), "Reading QR codes only.");
    await checkLayout(page, "scanning");
    await shot(page, `11-type-lock-${prefix}qr-${scheme}.png`);
    // C7: the lock survives a reload.
    await page.reload();
    await startCamera(page);
    await page.locator("#pill", { hasText: "Point at a QR code" }).waitFor();
    expectEqual(`${prefix}${scheme} type after reload`, (await typeState(page)).label, "Type: QR");
    await page.locator("#ctrl-area").click();
    await page.locator("#pill", { hasText: "Line up one QR code in the frame" }).waitFor();
    // The 8-second hint names the lock.
    await page.locator("#pill", { hasText: "Only QR codes are read. Tap Type to change." }).waitFor({ timeout: 12000 });
    // Text mode shows Pattern in the slot, never Type.
    await page.locator("#mode-text").click();
    if (!(await typeState(page)).hidden) problems.push(`${prefix}${scheme}: Type visible in Text mode`);
    await closeContext(context);
  };

  const chooserShots = async (scheme, device, prefix) => {
    {
      const { context, page } = await newPage(pairCamera, scheme, { clipboard: true, device });
      await startCamera(page);
      await page.locator("#chooser[open]").waitFor({ timeout: 15000 });
      const state = await page.evaluate(() => {
        const sheet = document.querySelector("#chooser-sheet").getBoundingClientRect();
        const badges = [...document.querySelectorAll(".marker-badge")].map((node) => node.getBoundingClientRect());
        return {
          title: document.querySelector("#chooser-title").textContent,
          body: document.querySelector("#chooser-body").textContent,
          rows: [...document.querySelectorAll("#chooser-list button")].map((b) => b.getAttribute("aria-label")),
          focus: document.activeElement?.getAttribute("aria-label"),
          markers: badges.length,
          outlines: document.querySelectorAll(".outline-line").length,
          focusable: document.querySelectorAll("#chooser-markers button, #chooser-markers [tabindex], #chooser-markers a").length,
          badgesClear: badges.every((b) => b.width >= 48 && b.height >= 48 && b.left >= -1 && b.right <= innerWidth + 1 &&
            (sheet.top <= 1 ? b.right <= sheet.left + 1 : b.bottom <= sheet.top + 1)),
          pill: document.querySelector("#pill").textContent,
          dimmed: getComputedStyle(document.querySelector("#chooser"), "::backdrop").backgroundColor,
          history: localStorage.getItem("scan-history-v1"),
        };
      });
      expectEqual(`${prefix}${scheme} chooser`, state, {
        title: "2 codes found",
        body: "Choose the one to copy.",
        rows: [`1, EAN-13, ${EAN_VALUE}`, `2, QR code, ${QR_VALUE}`],
        focus: `1, EAN-13, ${EAN_VALUE}`,
        markers: 2,
        outlines: 2,
        focusable: 0,
        badgesClear: true,
        pill: "",
        dimmed: "rgba(0, 0, 0, 0)",
        history: null,
      });
      await shot(page, `12-chooser-${prefix}${scheme}.png`);
      // C9: keyboard order is row 1, row 2, Scan again.
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      expectEqual(`${prefix}${scheme} chooser tab order`, await page.evaluate(() => document.activeElement?.id), "btn-chooser-again");
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Shift+Tab");
      // C1: pick the EAN-13 row.
      await page.keyboard.press("Enter");
      await page.locator("#result[open]").waitFor();
      await page.locator("#result-status[data-state='copied']").waitFor();
      expectEqual(`${prefix}${scheme} C1 value`, await page.locator("#result-value").inputValue(), EAN_VALUE);
      expectEqual(`${prefix}${scheme} C1 clipboard`, await page.evaluate(() => navigator.clipboard.readText()), EAN_VALUE);
      expectEqual(`${prefix}${scheme} C1 history`, await historyValues(page), [EAN_VALUE]);
      expectEqual(`${prefix}${scheme} C1 chooser closed`, await page.evaluate(() => document.querySelector("#chooser").open), false);
      await shot(page, `12-chooser-${prefix}picked-${scheme}.png`);
      // F5: Scan again ignores both listed codes for the cooldown.
      await page.locator("#btn-scan-again").click();
      await page.locator("#pill", { hasText: "Get ready" }).waitFor();
      await page.waitForTimeout(1900);
      if (await page.evaluate(() => document.querySelector("#chooser").open || document.querySelector("#result").open)) {
        problems.push(`${prefix}${scheme}: a listed code was read again inside the cooldown`);
      }
      await closeContext(context);
    }
    {
      // C2: tap the QR marker on the frozen frame.
      const { context, page } = await newPage(pairCamera, scheme, { clipboard: true, device });
      await startCamera(page);
      await page.locator("#chooser[open]").waitFor({ timeout: 15000 });
      await page.locator(".marker-badge").nth(1).click();
      await page.locator("#result-status[data-state='copied']").waitFor();
      expectEqual(`${prefix}${scheme} C2 value`, await page.locator("#result-value").inputValue(), QR_VALUE);
      expectEqual(`${prefix}${scheme} C2 history`, await historyValues(page), [QR_VALUE]);
      await closeContext(context);
    }
    {
      // C2 by the code's own box, and C3: Escape dismisses without saving.
      const { context, page } = await newPage(pairCamera, scheme, { clipboard: true, device });
      await startCamera(page);
      await page.locator("#chooser[open]").waitFor({ timeout: 15000 });
      await page.keyboard.press("Escape");
      await page.locator("#chooser:not([open])").waitFor({ state: "attached" });
      expectEqual(`${prefix}${scheme} C3 state`, await page.evaluate(() => ({
        focus: document.activeElement?.id,
        pill: document.querySelector("#pill").textContent,
        history: localStorage.getItem("scan-history-v1"),
        result: document.querySelector("#result").open,
      })), { focus: "ctrl-type", pill: "Get ready", history: null, result: false });
      // The listed codes stay ignored for 2 s after closing, then the
      // chooser comes back.
      await page.waitForTimeout(1700);
      if (await page.evaluate(() => document.querySelector("#chooser").open)) problems.push(`${prefix}${scheme}: chooser reopened inside the cooldown`);
      await page.locator("#chooser[open]").waitFor({ timeout: 15000 });
      // Tap the middle of a code's box (not its badge) that the sheet leaves
      // in view; a code under the sheet is still reachable by its row.
      const tap = await page.evaluate(() => {
        const sheet = document.querySelector("#chooser-sheet").getBoundingClientRect();
        const badges = [...document.querySelectorAll(".marker-badge")].map((node) => node.getBoundingClientRect());
        for (const node of document.querySelectorAll(".marker-box")) {
          const r = node.getBoundingClientRect();
          const x = r.left + r.width / 2;
          const y = r.top + r.height / 2;
          const underBadge = badges.some((b) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom);
          if (document.elementFromPoint(x, y) === node && !underBadge && (sheet.top <= 1 ? x < sheet.left : y < sheet.top)) return { x, y };
        }
        return null;
      });
      if (!tap) problems.push(`${prefix}${scheme}: no code box in view`);
      else {
        await page.mouse.click(tap.x, tap.y);
        await page.locator("#result[open]").waitFor();
        expectEqual(`${prefix}${scheme} box tap`, await page.locator("#result-value").inputValue(), EAN_VALUE);
      }
      await closeContext(context);
    }
  };

  for (const scheme of ["light", "dark"]) {
    await typeLockShots(scheme, iphone, "");
    await chooserShots(scheme, iphone, "");
    await typeLockShots(scheme, { ...ipad, viewport: { width: 820, height: 1180 } }, "ipad-");
    await chooserShots(scheme, ipad, "ipad-");
  }
  await chooserShots("dark", phoneLandscape, "iphone-landscape-");
  // C4, C5: a lock reads only its own type, with no chooser.
  await lockedResult(pairCamera, "light", iphone, [seedTypeQr], QR_VALUE, "C4 Type QR");
  await lockedResult(pairCamera, "dark", iphone, [seedTypeLinear], EAN_VALUE, "C5 Type Barcode");
  // C7: an invalid stored value reads as All, so the chooser opens.
  {
    const { context, page } = await newPage(pairCamera, "light", { device: iphone, init: [seedTypeInvalid] });
    await startCamera(page);
    expectEqual("C7 invalid stored type", (await typeState(page)).label, "Type: All");
    await page.locator("#chooser[open]").waitFor({ timeout: 15000 });
    await closeContext(context);
  }
  // C8: Area 1/4 holds only the EAN-13; the QR code is outside the guide.
  await lockedResult(pairCamera, "light", iphone, [seedQuarterArea], EAN_VALUE, "C8 Area 1/4");
  // C10: QR and Data Matrix side by side; Type QR reads only the QR code.
  await lockedResult(eggCamera, "dark", iphone, [seedTypeQr], QR_VALUE, "C10 Type QR");
  {
    const { context, page } = await newPage(eggCamera, "dark", { device: iphone });
    await startCamera(page);
    await page.locator("#chooser[open]").waitFor({ timeout: 15000 });
    expectEqual("C10 Type All lists both", await page.locator("#chooser-list button").evaluateAll((rows) => rows.map((b) => b.getAttribute("aria-label"))),
      [`1, QR code, ${QR_VALUE}`, `2, Data Matrix, ${DM_VALUE}`]);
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
  await readCamera?.close();
  await blankCamera?.close();
  await darkCamera?.close();
  await textCamera?.close();
  await pairCamera?.close();
  await eggCamera?.close();
  await plainCamera?.close();
  await barcodeCamera?.close();
  server.kill();
}

if (problems.length) {
  console.error("Problems:\n" + problems.join("\n"));
  process.exitCode = 1;
} else {
  console.log("Screens: passed, including Read capture, Add more, Done confirmation, saved reads and mixed History, dark hint, cancel, blank failure, and Barcode/Text checks");
}
