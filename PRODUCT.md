# PRODUCT

Working name: scancopy (all lowercase; defined once, see DESIGN.md
token `app-name`).

## Audience

People holding a phone who need the text inside a barcode somewhere else:
a product number for a search or a spreadsheet, a serial number for a form,
a code from a shipping label or ticket. They stand at a shelf, desk, or
loading table, often with one hand free. iPhone (Safari, iOS 17+) and
Android (Chrome) first; desktop with a webcam is secondary.

## Job

Point the camera at a barcode and get its decoded text on the clipboard,
in as few taps as possible. On Android, do the same for the text or link on an
NFC tag. Secondary: copy a recent scan again from a
short on-device history.

## Voice

Plain, short, direct. Say what happened and what to do next. No jokes, no
exclamation marks, no marketing. Never claim an action succeeded unless it
did ("Copied" only after a confirmed clipboard write).

## Constraints

- Static site on GitHub Pages. No accounts, analytics, trackers, or
  third-party runtime requests. Scans and history never leave the device.
- Formats: EAN-13, EAN-8, UPC-A, UPC-E, Code 128, Code 39, Code 93, ITF,
  Codabar, QR, Data Matrix, PDF417, Aztec.
- NFC is an extra for browsers with Web NFC (Chrome on Android); elsewhere its
  control does not show. Read-only: no tag writing, no serial numbers.
- Decoded URLs are shown and copied as text, never opened automatically.
- iOS Safari may reject clipboard writes not tied to a user gesture; the
  result screen must work whether auto-copy succeeded or failed.
- WCAG 2.2 AA; light and dark mode; safe areas; one-handed portrait;
  reduced motion respected.
- Acceptance scenarios 1 to 15: docs/product-interface/00-brief.md.
