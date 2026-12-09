# barcoda

Static web app that scans a barcode with the phone camera and copies its text to the clipboard. Built with Vite and vanilla TypeScript. Decoding uses the native `BarcodeDetector` where available and the `barcode-detector` ponyfill with a self-hosted `zxing-wasm` file elsewhere. Scan history stays in `localStorage` on the device (50 entries).

The app name is defined once in `src/app-name.ts`; UI strings live in `src/strings.ts`.

## Scripts

- `npm run dev`: start the local development server.
- `npm run build`: typecheck and build static files into `dist/`.
- `npm run preview`: preview the build locally.
- `npm run typecheck`: typecheck without emitting files.
- `scripts/icons.sh`: regenerate icons and the social image from `public/icons/icon.svg` with Inkscape and ImageMagick.
- `node scripts/screens.mjs`: after `npm run build`, capture iPhone and tablet screenshots in both orientations into `docs/product-interface/screens/`. Needs Playwright with Chromium; set `PLAYWRIGHT_MODULE` and `CHROMIUM_PATH` if they are not resolvable as `playwright` and its default browser.

## Cloudflare Pages

- Build command: `npm run build`
- Output directory: `dist`
- Environment variable: `NODE_VERSION=22`

## GitHub Pages

In Settings > Pages, set Source to GitHub Actions. Push to `main` or run the workflow manually to deploy. GitHub Pages gets its CSP from the meta tag in `index.html`.

Set the custom domain in Pages settings. For `barcoda.bradsec.com`, add DNS record `CNAME barcoda -> bradsec.github.io` with DNS only.

## Library credits

- [`barcode-detector`](https://github.com/Sec-ant/barcode-detector) by Sec-ant: MIT. BarcodeDetector ponyfill used where the native API lacks formats.
- [`zxing-wasm`](https://github.com/Sec-ant/zxing-wasm) by Sec-ant: MIT. WebAssembly build of ZXing-C++, self-hosted with the app.
- [ZXing-C++](https://github.com/zxing-cpp/zxing-cpp): Apache-2.0. The barcode decoding engine inside `zxing-wasm`.
