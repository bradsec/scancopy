# scancopy

Static web app that scans a barcode with the phone camera and copies its text to the clipboard. Built with Vite and vanilla TypeScript. Decoding uses the native `BarcodeDetector` where available and the `barcode-detector` ponyfill with a self-hosted `zxing-wasm` file elsewhere. Scan history stays in `localStorage` on the device (50 entries).

Text mode reads printed text instead of a barcode and copies the first word that matches a pattern: "Starts with" letters followed by digits (for example `QP` finds `QP123456789`), "Exactly N digits", or a custom regular expression (case-sensitive, no slashes). Custom patterns run in a worker with a 50 ms match limit and a 4096-character OCR input cap. Recognition runs on the device with `tesseract.js` and English LSTM data, only inside the line-shaped guide, and needs the same match on two reads in a row. The OCR files (worker, LSTM cores, `eng.traineddata.gz`, about 15 MB in `dist/ocr/`, of which a browser downloads about 7 MB) load only the first time Text mode is used, from this site, never a CDN. The last pattern and up to 8 recent patterns stay in `localStorage`.

The app name is defined once in `src/app-name.ts`; UI strings live in `src/strings.ts`.

## Scripts

- `npm run dev`: start the local development server.
- `npm run build`: typecheck and build static files into `dist/`.
- `npm run preview`: preview the build locally.
- `npm run typecheck`: typecheck without emitting files.
- `npm test`: unit tests for the Text-mode pattern logic (`node --test`, Node 22.6+ type stripping, no extra dependencies).
- `scripts/icons.sh`: regenerate icons and the social image from `public/icons/icon.svg` with Inkscape and ImageMagick.
- `node scripts/screens.mjs`: after `npm run build`, capture iPhone and tablet screenshots in both orientations, including Text mode, into `docs/product-interface/screens/`. The fake camera clips come from `scripts/make-test-video.py` and `scripts/make-text-video.py` (the second needs Python Pillow and the DejaVu Sans font). Needs Playwright with Chromium; set `PLAYWRIGHT_MODULE` and `CHROMIUM_PATH` if they are not resolvable as `playwright` and its default browser.

## Cloudflare Pages

- Build command: `npm run build`
- Output directory: `dist`
- Environment variable: `NODE_VERSION=22`

## GitHub Pages

In Settings > Pages, set Source to GitHub Actions. Push to `main` or run the workflow manually to deploy. GitHub Pages gets its CSP from the meta tag in `index.html`.

Set the custom domain in Pages settings. For `scancopy.bradsec.com`, add DNS record `CNAME scancopy -> bradsec.github.io` with DNS only.

## Library credits

- [`barcode-detector`](https://github.com/Sec-ant/barcode-detector) by Sec-ant: MIT. BarcodeDetector ponyfill used where the native API lacks formats.
- [`zxing-wasm`](https://github.com/Sec-ant/zxing-wasm) by Sec-ant: MIT. WebAssembly build of ZXing-C++, self-hosted with the app.
- [ZXing-C++](https://github.com/zxing-cpp/zxing-cpp): Apache-2.0. The barcode decoding engine inside `zxing-wasm`.
- [`tesseract.js`](https://github.com/naptha/tesseract.js) by naptha: Apache-2.0. Text recognition in a web worker, self-hosted in `dist/ocr/`.
- [`tesseract.js-core`](https://github.com/naptha/tesseract.js-core) by naptha: Apache-2.0. WebAssembly build of the Tesseract OCR engine; the LSTM-only variants ship.
- [`@tesseract.js-data/eng`](https://www.npmjs.com/package/@tesseract.js-data/eng): MIT (package license). Ships `4.0.0_best_int/eng.traineddata.gz`, the English model used here. The package does not name the data's upstream source; Tesseract's own [`tessdata`](https://github.com/tesseract-ocr/tessdata) model repositories are Apache-2.0.
