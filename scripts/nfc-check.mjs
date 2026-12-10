// Checks NFC mode in Chromium with a fake NDEFReader and a fake camera.
//
// Not part of the app build. Needs a built dist/ and Playwright:
//   npm run build
//   PLAYWRIGHT_MODULE=/path/to/node_modules/playwright/index.mjs \
//   CHROMIUM_PATH=/path/to/chrome node scripts/nfc-check.mjs [screenshot-dir]
//
// Served by `vite preview` with the CSP from public/_headers; CSP violations
// fail the run. Screenshots are taken only when a directory is given.

import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const shotDir = process.argv[2];
if (shotDir) mkdirSync(shotDir, { recursive: true });
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const PORT = 4174;
const URL = `http://localhost:${PORT}/`;
const csp = readFileSync(join(root, "public/_headers"), "utf8").match(/Content-Security-Policy:\s*(.+)/)[1].trim();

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

const portrait = { width: 412, height: 915 };
const pixel = (viewport) => ({
  viewport,
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent: "Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Mobile Safari/537.36",
});

// Init scripts run in the page, so each is self-contained.
const noNfc = () => {
  delete window.NDEFReader;
};
const fakeNfc = () => {
  window.__nfc = { failNext: null, reader: null };
  window.NDEFReader = class extends EventTarget {
    async scan({ signal }) {
      window.__nfc.reader = this;
      window.__nfc.signal = signal;
      const name = window.__nfc.failNext;
      window.__nfc.failNext = null;
      if (name) throw new DOMException("fake", name);
    }
  };
};
const trackCamera = () => {
  window.__streams = [];
  window.__cameraDelay = 0;
  const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async (constraints) => {
    const delay = window.__cameraDelay;
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    const stream = await get(constraints);
    window.__streams.push(stream);
    return stream;
  };
};
const promptCamera = () => {
  const query = navigator.permissions.query.bind(navigator.permissions);
  navigator.permissions.query = (d) => (d?.name === "camera" ? Promise.resolve({ state: "prompt" }) : query(d));
};
const rejectClipboard = () => {
  navigator.clipboard.writeText = () => Promise.reject(new DOMException("no", "NotAllowedError"));
};
const acceptClipboard = () => {
  navigator.clipboard.writeText = () => Promise.resolve();
};

const problems = [];
const expectEqual = (label, actual, expected) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    problems.push(`${label}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
  }
};

const tag = (page, ...records) =>
  page.evaluate((list) => {
    const built = list.map(({ recordType, value, bytes }) => ({
      recordType,
      data: new DataView((bytes ? new Uint8Array(bytes) : new TextEncoder().encode(value ?? "")).buffer),
    }));
    window.__nfc.reader.dispatchEvent(Object.assign(new Event("reading"), { message: { records: built } }));
  }, records);
const text = (value) => ({ recordType: "text", value });
const liveTracks = (page) =>
  page.evaluate(() => window.__streams.flatMap((s) => s.getTracks()).filter((t) => t.readyState === "live").length);
const status = (page) => page.locator("#nfc-text").textContent();
const waitStatus = (page, value) => page.locator("#nfc-text", { hasText: value }).waitFor({ timeout: 5000 });
const open = (page) => page.evaluate(() => [...document.querySelectorAll("dialog[open]")].map((d) => d.id));
const shot = async (page, name) => {
  if (!shotDir) return;
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(shotDir, name) });
};

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
});

async function run(label, { init = [fakeNfc, acceptClipboard], viewport = portrait, scheme = "dark" } = {}, body) {
  const context = await browser.newContext({ ...pixel(viewport), colorScheme: scheme, reducedMotion: "reduce" });
  for (const script of [promptCamera, trackCamera, ...init]) await context.addInitScript(script);
  await context.route("**/*", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), "content-security-policy": csp } });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("console", (msg) => msg.type() === "error" && problems.push(`${label}: ${msg.text()}`));
  page.on("pageerror", (error) => problems.push(`${label}: ${error.message}`));
  try {
    await page.goto(URL);
    await page.getByRole("button", { name: "Start camera" }).click();
    await page.locator("#camera:not([hidden])").waitFor();
    await body(page);
    console.log(`ran ${label}`);
  } catch (error) {
    problems.push(`${label}: ${error.message.split("\n")[0]}`);
  }
  await context.unrouteAll({ behavior: "ignoreErrors" });
  await context.close();
}

const enter = async (page) => {
  await page.locator("#mode-nfc").click();
  await waitStatus(page, "Hold phone to tag");
};

try {
  await run("unsupported", { init: [noNfc] }, async (page) => {
    expectEqual("hidden without NDEFReader", await page.locator("#mode-nfc").isVisible(), false);
  });

  for (const scheme of ["light", "dark"]) {
    await run(`enter ${scheme}`, { scheme }, async (page) => {
      expectEqual("visible with NDEFReader", await page.locator("#mode-nfc").isVisible(), true);
      await enter(page);
      expectEqual("camera tracks in NFC", await liveTracks(page), 0);
      expectEqual("pressed", await page.locator("#mode-nfc").getAttribute("aria-pressed"), "true");
      for (const id of ["ctrl-light", "ctrl-area", "ctrl-type", "ctrl-pattern", "ctrl-zoom", "viewfinder", "video", "btn-nfc-retry", "pill"]) {
        expectEqual(`${id} in NFC`, await page.locator(`#${id}`).isVisible(), false);
      }
      await page.waitForTimeout(150);
      expectEqual("announced", await page.locator("#live").textContent(), "Hold phone to tag");
      await shot(page, `nfc-${scheme}.png`);
      await page.locator("#mode-barcode").click();
      await page.locator("#pill", { hasText: "Point at a barcode" }).waitFor();
      expectEqual("camera tracks after NFC", await liveTracks(page), 1);
      expectEqual("scan aborted", await page.evaluate(() => window.__nfc.signal.aborted), true);
      expectEqual("panel after NFC", await page.locator("#nfc-panel").isVisible(), false);
      expectEqual("area after NFC", await page.locator("#ctrl-area").isVisible(), true);
    });
  }

  for (const [name, viewport] of [["320", { width: 320, height: 640 }], ["landscape", { width: 844, height: 390 }]]) {
    await run(name, { viewport }, async (page) => {
      await enter(page);
      for (const failure of [null, "NotAllowedError"]) {
        if (failure) {
          await page.locator("#mode-barcode").click();
          await page.evaluate((n) => { window.__nfc.failNext = n; }, failure);
          await page.locator("#mode-nfc").click();
          await waitStatus(page, "NFC access is off");
        }
        const fits = await page.evaluate(() => {
          const panel = document.querySelector("#nfc-panel").getBoundingClientRect();
          const bottom = document.querySelector("#camera-bottom").getBoundingClientRect();
          const labels = [...document.querySelectorAll(".mode-btn")];
          return panel.top >= 0 && panel.left >= 0 && panel.right <= innerWidth && panel.bottom <= bottom.top + 1 &&
            labels.every((b) => b.scrollWidth <= b.clientWidth);
        });
        expectEqual(`${name} ${failure} fits`, fits, true);
        await shot(page, `nfc-${name}-${failure ?? "ready"}.png`);
      }
    });
  }

  await run("one record", {}, async (page) => {
    await enter(page);
    await tag(page, text("SN-12"));
    await page.locator("#result[open]").waitFor();
    expectEqual("value", await page.locator("#result-value").inputValue(), "SN-12");
    expectEqual("format", await page.locator("#result-format").textContent(), "NFC text");
    expectEqual("copied", await page.locator("#result-status-text").textContent(), "Copied to clipboard");
    await tag(page, text("OTHER"));
    expectEqual("tag under result", await page.locator("#result-value").inputValue(), "SN-12");
    await shot(page, "nfc-result.png");
    await page.locator("#btn-scan-again").click();
    await page.locator("#result:not([open])").waitFor({ state: "attached" });
    await tag(page, text("SN-12"));
    expectEqual("same tag in cooldown", await open(page), []);
    expectEqual("camera after scan again", await liveTracks(page), 0);
    await tag(page, { recordType: "url", value: "https://example.com/x" });
    await page.locator("#result[open]").waitFor();
    expectEqual("link format", await page.locator("#result-format").textContent(), "NFC link");
    expectEqual("not navigated", page.url(), URL);
    await page.locator("#btn-scan-again").click();
    await page.locator("#result:not([open])").waitFor({ state: "attached" });
    await page.locator("#ctrl-history").click();
    await page.locator("#history[open]").waitFor();
    expectEqual("history tags", await page.locator(".row-tag").allTextContents(), ["NFC link", "NFC text"]);
    await tag(page, text("OTHER"));
    expectEqual("tag under history", await open(page), ["history"]);
    await page.locator("#btn-close-history").click();
    await waitStatus(page, "Hold phone to tag");
    expectEqual("camera after history", await liveTracks(page), 0);
  });

  await run("copy refused", { init: [fakeNfc, rejectClipboard] }, async (page) => {
    await enter(page);
    await tag(page, text("SN-12"));
    await page.locator("#result[open]").waitFor();
    expectEqual("refused", await page.locator("#result-status-text").textContent(), "Not copied yet. Tap Copy.");
  });

  await run("several records", {}, async (page) => {
    await enter(page);
    await tag(page, text("ONE"), text("TWO"));
    await page.locator("#chooser[open]").waitFor();
    expectEqual("title", await page.locator("#chooser-title").textContent(), "2 records found");
    expectEqual("markers", await page.locator(".marker-badge").count(), 0);
    await tag(page, text("OTHER"));
    expectEqual("tag under chooser", await open(page), ["chooser"]);
    await shot(page, "nfc-chooser.png");
    await page.keyboard.press("Escape");
    await page.locator("#chooser:not([open])").waitFor({ state: "attached" });
    expectEqual("focus after dismiss", await page.evaluate(() => document.activeElement?.id), "ctrl-history");
    await tag(page, text("ONE"), text("TWO"));
    expectEqual("dismissed tag in cooldown", await open(page), []);
    await page.waitForTimeout(2100);
    await tag(page, text("ONE"), text("TWO"));
    await page.locator("#chooser-list button").nth(1).click();
    await page.locator("#result[open]").waitFor();
    expectEqual("picked", await page.locator("#result-value").inputValue(), "TWO");
  });

  await run("bad tags", {}, async (page) => {
    await enter(page);
    await tag(page, { recordType: "empty" });
    expectEqual("empty", await status(page), "This tag is empty.");
    await tag(page, { recordType: "text", bytes: [0xff] });
    expectEqual("invalid", await status(page), "This tag has no text or link to copy.");
    await tag(page, text("a".repeat(9000)));
    expectEqual("large", await status(page), "This tag holds too much text to copy.");
    await page.evaluate(() => window.__nfc.reader.dispatchEvent(new Event("readingerror")));
    expectEqual("read error", await status(page), "Couldn't read the tag. Hold it still and try again.");
    await tag(page, text("OK"));
    await page.locator("#result[open]").waitFor();
  });

  for (const [error, message] of [["NotReadableError", "NFC is off."], ["NotAllowedError", "NFC access is off."]]) {
    await run(error, {}, async (page) => {
      await page.evaluate((n) => { window.__nfc.failNext = n; }, error);
      await page.locator("#mode-nfc").click();
      await waitStatus(page, message);
      await page.locator("#btn-nfc-retry").click();
      await waitStatus(page, "Hold phone to tag");
      expectEqual("retry hidden", await page.locator("#btn-nfc-retry").isVisible(), false);
      expectEqual("focus after retry", await page.evaluate(() => document.activeElement?.id), "mode-nfc");
    });
  }
  await run("no hardware", {}, async (page) => {
    await page.evaluate(() => { window.__nfc.failNext = "NotSupportedError"; });
    await page.locator("#mode-nfc").click();
    await waitStatus(page, "This phone can't read NFC tags.");
    expectEqual("no retry", await page.locator("#btn-nfc-retry").isVisible(), false);
  });

  for (const last of ["barcode", "nfc"]) {
    await run(`quick flips to ${last}`, {}, async (page) => {
      await enter(page);
      await page.evaluate((end) => {
        window.__cameraDelay = 500;
        const clicks = ["barcode", "nfc", ...(end === "barcode" ? ["barcode"] : [])];
        for (const mode of clicks) document.querySelector(`#mode-${mode}`).click();
      }, last);
      await page.waitForTimeout(3000);
      expectEqual("live tracks", await liveTracks(page), last === "barcode" ? 1 : 0);
      expectEqual("camera view", await page.locator("#camera").isVisible(), true);
      if (last === "nfc") expectEqual("status", await status(page), "Hold phone to tag");
    });
  }

  await run("page hidden", {}, async (page) => {
    await enter(page);
    await page.evaluate(() => {
      for (const hidden of [true, false]) {
        Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
        document.dispatchEvent(new Event("visibilitychange"));
      }
    });
    await page.waitForTimeout(500);
    expectEqual("camera after return", await liveTracks(page), 0);
    await tag(page, text("OK"));
    await page.locator("#result[open]").waitFor();
  });
} finally {
  await browser.close();
  server.kill();
}

if (problems.length) {
  console.error("Problems:\n" + problems.join("\n"));
  process.exitCode = 1;
} else {
  console.log("NFC checks passed");
}
