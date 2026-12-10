# scancopy

Scan barcodes and printed text with your phone camera, then copy the result. Everything runs on your device: no accounts, no tracking, and scans never leave the browser.

Live at https://bradsec.github.io/scancopy/. Built with Vite and vanilla TypeScript, hosted on GitHub Pages. Works on iPhone, Android, and tablets, in the browser or added to the home screen.

## Using the app

Tap Start camera. Barcode and Text modes copy a recognized value to the clipboard. A short beep (and a vibration where supported) confirms the scan. The result sheet shows the value with Copy and Scan again. If the browser blocks the automatic copy, the sheet says so and Copy still works. Read mode uses a manual photo shutter.

### Camera controls

- **Barcode / Text / Read**: switch between scanning a code, matching a text pattern, and reading a photographed page. The last mode is remembered.
- **Light**: turns the torch on or off, when the camera supports it.
- **History**: the last 50 scans and up to 20 saved reads on this device, newest first. Tap a scan row to copy it again, or a Read row to open the saved text. Clear all removes both.
- **Area** (Barcode and Text): cycles the scan guide height through 1/1, 2/3, 1/2, and 1/4 of its width. Each mode remembers its own size. Use a small area to pick one code out of a tightly packed list.
- **Type** (Barcode mode): cycles All, Barcode, and QR. Barcode reads linear barcodes only, QR reads QR codes only, and All reads every format. The choice is remembered, and the status pill names an active lock.
- **Pattern** (Text mode): choose what text to look for.
- **Pinch**: zoom the camera. Uses the camera's own zoom when the browser offers it, otherwise a digital zoom up to 4x. The level shows briefly at the bottom of the scan guide. The page itself does not zoom.
- **Zoom** (after a pinch): shows the zoom level, such as 1.5x. Tap it to go back to the default zoom.

After Scan again, a mode, Type, or Area change, or closing a panel, detection pauses for 1.5 seconds ("Get ready") so you can re-aim. Scan again also ignores the code you just scanned for 2 seconds; after the code chooser, every code it listed is ignored for 2 seconds.

### Barcode mode

Reads EAN-13, EAN-8, UPC-A, UPC-E, Code 128, Code 39, Code 93, ITF, Codabar, QR, Data Matrix, PDF417, and Aztec. At Area 1/1 every code visible in the camera view counts; at smaller sizes only codes inside the guide count. When one frame holds two or more different codes, the frame freezes, each code gets a numbered outline, and a sheet lists them nearest the centre first. Tap a row or an outline to copy that code, or Scan again to copy nothing. Type Barcode reads EAN-13, EAN-8, UPC-A, UPC-E, Code 128, Code 39, Code 93, ITF, and Codabar; Type QR reads QR codes only; Data Matrix, PDF417, and Aztec are read only under All. URLs are shown and copied as text, never opened.

### Text mode

Reads printed text inside the guide (1/4 height by default) and copies the value that matches your pattern. A match must be read with good confidence on three reads in a row. The text recognizer (about 7 MB) downloads the first time you use Text mode, from this site only.

### Read mode

Frame printed text in the guide and tap Take photo. While you aim, the status pill suggests holding steady, tilting away from glare, or adding light; the shutter always works. Read shows processing progress, then opens a large-text reader with headings, paragraphs and printed step numbers. Smaller and Larger offer five remembered text sizes, starting at 24px. Read aloud speaks one sentence at a time and highlights it; Pause, Resume and Stop control playback when speech is available. Copy copies the recognized text; if clipboard access fails, the text is selected for manual copying. Add more takes another photo and appends its text as Part 2, Part 3 and so on, dropping lines at the start that repeat the end of the previous part exactly; Back to text returns without a new photo, and Retake replaces the last part. Save keeps the text (never the photo) in History; reads are saved only when you tap Save. Done returns to the camera; with 2 or more unsaved parts it first offers Save and close, Keep reading, or Discard. A read opened from History shows Delete, with a confirmation, in place of Save. Cancel returns to the camera during processing. If no text is found, the text is too small, or most words are unclear, the failure sheet says which and suggests a fix. If recognition fails, Try again uses the captured photo.

Pattern types:

- **Code**: combine any of these rules.
  - **Starts with**, **Contains**, **Ends with**: case-sensitive text, 1-16 letters, digits, or `- _ /`. Contains can appear anywhere in the code.
  - **Length**: the exact number of characters, counting symbols.
  - **Letters / Numbers / Symbols** switches describe the rest of the code. Letters and Numbers each require at least one of that kind. Symbols (characters such as `- _ / ( )`) are allowed when on but not required. A line under the switches says what will match. With all switches off, any characters match, so a Starts with, Contains, or Ends with rule is required.
- **Exactly digits**: a number with a set count of digits, for example 9 digits.
- **Custom pattern** (under Advanced): a case-sensitive regular expression, without slashes.

Examples:

| Pattern | Matches | Does not match |
|---|---|---|
| Starts with `QP` | `QP123456789` | `qp123` |
| Starts with `SN`, Numbers on | `SN12345` | `SN12A45` |
| Letters and Numbers on, Length 10 | `AB12CD34EF` | `ABCDEFGHIJ`, `1234567890` |
| Letters, Numbers, Symbols on | `EXAMPLE_1234(ABC)`, `AB12CD` | `ABCDEF` |
| Ends with `-X` | `AB12-X` | `AB12X` |
| Contains `12` | `AB12CD` | `ABCD` |

Codes are read as whitespace-separated words. Sentence punctuation and stray brackets at the edges are trimmed; symbols inside a code are kept. For number-only rules, common look-alikes are corrected (O to 0, I or l to 1, S to 5, B to 8); your Starts with, Contains, and Ends with text is never changed.

The last pattern and up to 8 recent patterns are saved on the device.

## Privacy and storage

All decoding and text recognition run in the browser. The app makes no third-party requests; every library and model file is served from this site. History, saved reads, patterns, and settings live in `localStorage` on the device and are lost if you clear site data. A Content Security Policy in `index.html` restricts the page to its own files.

## Development

Requires Node 22.12 or later and npm.

- `npm run dev`: start the local development server.
- `npm run build`: typecheck and build static files into `dist/`.
- `npm run preview`: preview the build locally.
- `npm run typecheck`: typecheck without emitting files.
- `npm test`: unit tests for pattern matching, scan-area decoding, code type and chooser logic, OCR preprocessing, and read confirmation (`node --test`, no extra dependencies).
- `scripts/icons.sh`: regenerate icons and the social image from `public/icons/icon.svg` with Inkscape and ImageMagick.
- `node scripts/screens.mjs`: after `npm run build`, capture iPhone and tablet screenshots in both themes into `docs/product-interface/screens/`, with layout checks (no overlap, nothing scrolled, decoding still works). The fake camera clips come from `scripts/make-test-video.py` and `scripts/make-text-video.py` (the second needs Python Pillow and the DejaVu Sans font). Needs Playwright with Chromium; set `PLAYWRIGHT_MODULE` and `CHROMIUM_PATH` if they are not resolvable as `playwright` and its default browser.

The app name is defined once in `src/app-name.ts`; UI strings live in `src/strings.ts`. Design tokens and rules are in `DESIGN.md`; product goals are in `PRODUCT.md`. Design, review, and accessibility notes are in `docs/`.

## Deployment

GitHub Actions builds and deploys to GitHub Pages on every push to `main` (`.github/workflows/pages.yml`), running the tests first. In the repository's Settings > Pages, set Source to GitHub Actions.

`public/_headers` holds security headers for hosts that support that file, such as Cloudflare Pages. GitHub Pages ignores it. To deploy on Cloudflare Pages instead, use `npm run build`, output directory `dist`, and `NODE_VERSION=22`.

## Library credits

- [`barcode-detector`](https://github.com/Sec-ant/barcode-detector) by Sec-ant: MIT. BarcodeDetector ponyfill used where the native API lacks formats.
- [`zxing-wasm`](https://github.com/Sec-ant/zxing-wasm) by Sec-ant: MIT. WebAssembly build of ZXing-C++, self-hosted with the app.
- [ZXing-C++](https://github.com/zxing-cpp/zxing-cpp): Apache-2.0. The barcode decoding engine inside `zxing-wasm`.
- [`tesseract.js`](https://github.com/naptha/tesseract.js) by naptha: Apache-2.0. Text recognition in a web worker, self-hosted in `dist/ocr/`.
- [`tesseract.js-core`](https://github.com/naptha/tesseract.js-core) by naptha: Apache-2.0. WebAssembly build of the Tesseract OCR engine; the LSTM-only variants ship.
- [`@tesseract.js-data/eng`](https://www.npmjs.com/package/@tesseract.js-data/eng): MIT (package license). Ships `4.0.0_best_int/eng.traineddata.gz`, the English model used here. The package does not name the data's upstream source; Tesseract's own [`tessdata`](https://github.com/tesseract-ocr/tessdata) model repositories are Apache-2.0.
