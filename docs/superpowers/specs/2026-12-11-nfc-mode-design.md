# NFC mode: design

Status: approved 2026-12-11. Size: small feature.

## Intent

Let people read an NFC tag and copy its content, beside the existing Barcode
and Text modes.

## Constraints

- Everything local: no CDN, server, third-party request, or new dependency.
- The same build runs on GitHub Pages and Cloudflare Pages. No CSP change.
- Existing project constraints in PRODUCT.md apply (WCAG 2.2 AA, plain voice,
  "Copied" only after a confirmed clipboard write).

## Approaches

- **Web NFC (chosen)**: built into Chrome on Android. No library, and works on
  a static host. Not available on iPhone or in other browsers.
- **Native app**: would cover iPhone, but cannot be hosted on Pages.
- **USB or Bluetooth reader**: needs extra hardware.

## Design

- **Availability**: show the NFC button only when `NDEFReader` exists. Other
  browsers see no change. If the phone has no NFC, or NFC is off or denied,
  say so.
- **Scan**: choosing NFC turns the camera off and shows "Hold phone to tag".
  Scanning starts from that tap, as Web NFC requires a user gesture, and stops
  on leaving the mode.
- **Result**: one text or URL record goes through the existing copy, result
  sheet, and History. Several records show a list to pick from. Empty or
  unsupported tags get a clear message. Automatic copy may be refused because
  touching a tag may not count as a user gesture; the Copy button covers that.
- **Security**: read-only, never writes tags. Tag content is untrusted: cap its
  size, show it as plain text, never open links. Do not read or store tag
  serial numbers.

## Non-goals

Writing tags, iPhone support, bank, transit, access, or passport cards.

## Verification

Unit tests for record parsing. Real scanning needs a manual check on an Android
phone with Chrome.

## Assumption

Tags hold ordinary text and link records.

## Left to the builder

Size cap, wording, icon, layout within DESIGN.md, and whether the mode is
remembered. A remembered NFC mode cannot start scanning without a tap.
