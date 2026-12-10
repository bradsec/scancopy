# scancopy

Scan barcodes and printed text with your camera, then copy the result. Live at https://bradsec.github.io/scancopy/. Built with Vite and vanilla TypeScript.

Barcode mode reads product codes, QR codes, and other barcode formats. It uses the native `BarcodeDetector` where available and the `barcode-detector` ponyfill with a self-hosted `zxing-wasm` file elsewhere. Text mode reads printed text that matches a pattern. The camera starts with the rear camera preference. Camera controls are Light (when supported), History, and Scan area in both modes. Scan area cycles through 1/1, 2/3, 1/2, and 1/4 guide heights; each mode saves its size in `localStorage`. Barcode reads the full frame at 1/1 and only the guide area at smaller sizes. Text always reads the guide area. The Barcode and Text mode buttons sit above the controls. Scan history stays in `localStorage` on the device (50 entries).

In Text mode, choose "Code", "Exactly N digits", or a custom regular expression (case-sensitive, no slashes). Code combines optional case-sensitive starts with and ends with rules, total length, and Letters, Numbers, and Symbols switches. With all switches off, a start or end is required. The switches apply only to the non-empty middle between the literal start and end. Letters and Numbers each require at least one of their kind when enabled. Symbols are allowed when enabled, but are not required, except when Symbols is the only enabled switch. Disabled kinds cannot appear. Symbols are non-whitespace characters other than ASCII letters and digits. The form summarizes the selected switches as they change. All characters, including symbols, count toward length. Literal starts and ends allow `- _ /`. Matching uses whitespace-delimited chunks, trims surrounding sentence punctuation and unmatched edge brackets, and keeps internal symbols. The app copies a matching value near the centre of the guide. Custom patterns run in a worker with a 50 ms match limit and a 4096-character OCR input cap. Recognition runs on the device with `tesseract.js` and English LSTM data, only inside the guide (1/4 height by default), and accepts confident matches repeated on three consecutive reads. The OCR files (worker, LSTM cores, `eng.traineddata.gz`, about 15 MB in `dist/ocr/`, of which a browser downloads about 7 MB) load only the first time Text mode is used, from this site, never a CDN. The last pattern and up to 8 recent patterns stay in `localStorage`; saved Starts with patterns and old Code character classes load as boolean Code patterns.

The app name is defined once in `src/app-name.ts`; UI strings live in `src/strings.ts`.

The camera preview stays live during a 1.5-second pause in detection after Scan again, a mode or Scan area change, closing History or Patterns back to the camera, or returning to the page. Scan again also ignores the previous value for 2 seconds.

## Scripts

- `npm run dev`: start the local development server.
- `npm run build`: typecheck and build static files into `dist/`.
- `npm run preview`: preview the build locally.
- `npm run typecheck`: typecheck without emitting files.
- `npm test`: unit tests for the Text-mode pattern logic (`node --test`, Node 22.6+ type stripping, no extra dependencies).
- `scripts/icons.sh`: regenerate icons and the social image from `public/icons/icon.svg` with Inkscape and ImageMagick.
- `node scripts/screens.mjs`: after `npm run build`, capture iPhone and tablet screenshots in both orientations, including Text mode, into `docs/product-interface/screens/`. The fake camera clips come from `scripts/make-test-video.py` and `scripts/make-text-video.py` (the second needs Python Pillow and the DejaVu Sans font). Needs Playwright with Chromium; set `PLAYWRIGHT_MODULE` and `CHROMIUM_PATH` if they are not resolvable as `playwright` and its default browser.

## GitHub Pages

GitHub Pages is the primary deployment. In Settings > Pages, set Source to GitHub Actions. Push to `main` or run the workflow manually to deploy. GitHub Pages gets its CSP from the meta tag in `index.html`.

## Cloudflare Pages

For a Cloudflare Pages build, use `npm run build`, output directory `dist`, and `NODE_VERSION=22`.

## Library credits

- [`barcode-detector`](https://github.com/Sec-ant/barcode-detector) by Sec-ant: MIT. BarcodeDetector ponyfill used where the native API lacks formats.
- [`zxing-wasm`](https://github.com/Sec-ant/zxing-wasm) by Sec-ant: MIT. WebAssembly build of ZXing-C++, self-hosted with the app.
- [ZXing-C++](https://github.com/zxing-cpp/zxing-cpp): Apache-2.0. The barcode decoding engine inside `zxing-wasm`.
- [`tesseract.js`](https://github.com/naptha/tesseract.js) by naptha: Apache-2.0. Text recognition in a web worker, self-hosted in `dist/ocr/`.
- [`tesseract.js-core`](https://github.com/naptha/tesseract.js-core) by naptha: Apache-2.0. WebAssembly build of the Tesseract OCR engine; the LSTM-only variants ship.
- [`@tesseract.js-data/eng`](https://www.npmjs.com/package/@tesseract.js-data/eng): MIT (package license). Ships `4.0.0_best_int/eng.traineddata.gz`, the English model used here. The package does not name the data's upstream source; Tesseract's own [`tessdata`](https://github.com/tesseract-ocr/tessdata) model repositories are Apache-2.0.
