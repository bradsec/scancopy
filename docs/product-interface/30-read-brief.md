# Read modes: full text and label reading: design brief

User request (2026-12-10): "we currently have barcode and text patterns, I would like to make an option to capture and convert any text scanned not just the single string like an entire block of text, I would also like a label type scan where it can scan like food packaging labels and return the results, sometimes the labels may contain nutritional information tables or directions how to cook or use product. It doesn't have to be specific to food products it could be anything. This could help people having difficulty reading small text labels and instructions etc. what's the best way to do this."

This step is design only: no app code changes. The user will approve a direction before any build.

Context:
- The app today: Barcode mode, and Text mode that OCRs the viewfinder region with tesseract.js 7.0.0 (self-hosted, offline, English best_int data, lazy loaded) and accepts one string matching a user pattern after repeated reads. See docs/product-interface/10-text-mode-brief.md, 11-text-mode-design.md, src/ocr.ts, src/ocr-preprocess.ts, src/main.ts (textTick), PRODUCT.md, DESIGN.md.
- Product principles so far: on-device, offline, no data leaves the device, no accounts, static hosting on GitHub Pages, strict CSP.
- Primary new audience: people who find small print hard to read (low vision, older users, poor light), reading packaging, medicine leaflets, appliance labels, instructions. Read-aloud and large adjustable text are likely central.

Questions to answer:
1. Engine options and the recommendation: on-device tesseract.js (page segmentation modes, layout blocks/lines/words with boxes, confidence), platform APIs (Shape Detection TextDetector, iOS Live Text in Safari, any others actually available in browsers now), and a cloud vision model (for example a multimodal LLM) as an optional, explicit opt-in. Accuracy on small, curved, glossy, low-contrast print; speed on an iPhone; download size; privacy and cost; what works offline. Use current official docs; mark what is unverified.
2. Capture flow: a still photo (tap to capture, full camera resolution via ImageCapture or a higher-res frame) versus live frames; multi-frame or multi-shot for long labels; guidance for focus, glare and distance.
3. Structure: how to turn OCR output into readable blocks (paragraphs, headings, numbered steps) and tables (nutrition information panels: rows of nutrient, per serve, per 100 g), with honest handling of low-confidence words.
4. Output: large reflowable text view, adjustable size, read aloud (speechSynthesis), copy and share, save to History, what History stores.
5. How the two new capabilities fit the mode model (Barcode | Text today), naming, and whether "Label" is a separate mode or a "Read all" option of Text.

Acceptance scenarios to design against (iPhone Safari first):
- R1: A paragraph of printed instructions on a box. The user captures it and sees the full text as large readable paragraphs, can enlarge it, copy it, and have it read aloud.
- R2: An Australian nutrition information panel (Servings per package, Serving size, then Energy, Protein, Fat total, Saturated, Carbohydrate, Sugars, Sodium with Per serve and Per 100 g columns). The result shows a table with correct rows and columns, or clearly marks values it is unsure of; it never invents a number.
- R3: Cooking directions with numbered steps: the steps come back in order as a list.
- R4: Small print on a curved bottle or glossy pack: the app guides the user (move closer, steady, avoid glare, try the light) and still gives a usable result or says plainly it could not read it.
- R5: Offline after first load: reading still works if the chosen engine is on-device.
- R6: Screen reader and large-text users can do the whole flow; results are real text, not an image.
