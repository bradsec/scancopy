# barcoda

Static web app that scans a barcode with the phone camera and copies its text to the clipboard. Built with Vite and vanilla TypeScript. Decoding uses the native `BarcodeDetector` where available and the `barcode-detector` ponyfill with a self-hosted `zxing-wasm` file elsewhere. Scan history stays in `localStorage` on the device (50 entries).

The app name is defined once in `src/app-name.ts`; UI strings live in `src/strings.ts`.

## Scripts

- `npm run dev`: start the local development server.
- `npm run build`: typecheck and build static files into `dist/`.
- `npm run preview`: preview the build locally.
- `npm run typecheck`: typecheck without emitting files.
- `node scripts/screens.mjs`: after `npm run build`, capture iPhone-sized screenshots of each state into `docs/product-interface/screens/`. Needs Playwright with Chromium; set `PLAYWRIGHT_MODULE` and `CHROMIUM_PATH` if they are not resolvable as `playwright` and its default browser.

## Cloudflare Pages

- Build command: `npm run build`
- Output directory: `dist`
- Environment variable: `NODE_VERSION=22`

## Library credits

- `barcode-detector`: MIT
- `zxing-wasm`: MIT
- ZXing-C++: Apache-2.0
