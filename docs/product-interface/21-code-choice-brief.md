# Barcode mode: code type lock and code chooser: feature brief

User request (2026-12-10): "sometimes there may be a QR code and normal barcode close together the user should be presented with an option which result they want. And maybe also the ability to lock to a specific code type like QR code only or bar code only." The user approved this direction: "Yeah both like you described."

Current behaviour: src/decoder.ts reads 13 formats. In src/main.ts the barcode tick takes all detections in a frame and silently picks the closest to the frame centre (pickClosestToCentre) or, when Area is reduced, the closest inside the guide (pickClosestInArea). Then confirmation, freeze, outline, beep, copy, History.

Decisions (fixed, approved by the user):
1. Type lock, Barcode mode only. Three choices: All (default, current behaviour), Barcode (linear 1D: ean_13, ean_8, upc_a, upc_e, code_128, code_39, code_93, itf, codabar), QR (qr_code only). Data Matrix, PDF417 and Aztec are read only under All. Remembered in localStorage. The detector is limited to the chosen formats (a detector per format set, or a filter on results if the platform cannot rebuild cheaply; the designer/developer decides and says why).
2. Code chooser. Only when one frame holds 2 or more distinct codes (different rawValue) inside the scan guide region (the whole view when Area is 1/1). Otherwise behaviour is unchanged. When it triggers: freeze the frame, outline every code with a number, open a sheet listing each code (number, format name, value), and the user picks one by tapping its row or its outline on the frozen frame. The picked code then follows the normal result flow (copy, History, result sheet). Dismissing the chooser resumes scanning with the usual pause.
3. Codes with the same rawValue in one frame count as one.
4. Text mode is unchanged.

Open for the designer: where the Type control lives (the camera bar has Light, History, Area, and a Zoom reset that appears only after a pinch; the mode row has Barcode|Text and, in Text mode, the Pattern control), its label, how the status pill reflects a lock, and the chooser sheet layout. Reuse existing components (sheet dialog, history row, format tag, cam-ctrl) where they fit.

Acceptance scenarios (iPhone Safari portrait first; also iPad, landscape, light and dark):
- C1: Type All, a QR code and an EAN-13 both in the guide. The frame freezes, both are outlined and numbered, the chooser lists both with format and value. Tapping the EAN-13 row copies it and shows the normal result sheet; History has only the EAN-13.
- C2: Same scene, user taps the QR outline on the frozen frame instead of a row: same result for the QR.
- C3: Same scene, user dismisses the chooser (close button, Escape, or backdrop as the existing sheets allow): nothing is copied or saved, scanning resumes after "Get ready".
- C4: Type QR, same scene: only the QR is read, no chooser.
- C5: Type Barcode, same scene: only the EAN-13 is read, no chooser.
- C6: One code in view: no chooser, result exactly as today.
- C7: Type choice persists across reload; a stored invalid value falls back to All.
- C8: Area 1/4 with one code inside the guide and another outside it: no chooser; the inside one is read.
- C9: Keyboard and screen reader: the Type control has a clear name and state; the chooser opens with focus on its first choice, each choice is announced with number, format and value, and closing returns focus sensibly. Reduced motion respected.
- C10: Egg carton case: QR and Data Matrix side by side, Type QR: only the QR is read.
