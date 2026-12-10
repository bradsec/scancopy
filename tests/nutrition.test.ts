import { test } from "node:test";
import assert from "node:assert/strict";
import { detectNutrition, parseNutrition } from "../src/nutrition.ts";
import type { OcrLine, ReadWord } from "../src/read-structure.ts";

const bbox = (x: number, y: number) => ({ x0: x, y0: y, x1: x + 18, y1: y + 10 });
const line = (items: [string, number][], y: number, confidence = 95): OcrLine => ({
  text: items.map(([text]) => text).join(" "), bbox: { x0: 0, y0: y, x1: 260, y1: y + 10 },
  words: items.map(([text, x]): ReadWord => ({ text, bbox: bbox(x, y), confidence })),
});
const headers = [
  line([["Nutrition", 0], ["Information", 50]], 0),
  line([["Servings", 0], ["per", 45], ["package:", 70], ["3", 115]], 12),
  line([["Serving", 0], ["size:", 45], ["30", 115], ["g", 138]], 24),
  line([["Per", 120], ["serve", 140], ["Per", 200], ["100", 220], ["g", 245]], 36),
];
const energy = line([["Energy", 0], ["480", 120], ["kJ", 145], ["1600", 200], ["kJ", 235]], 48);
const fat = line([["Fat", 0], ["3.2", 120], ["g", 145], ["10.7", 200], ["g", 235]], 60);

test("detects nutrition header but not ordinary text", () => {
  assert.ok(detectNutrition([{ bbox: bbox(0, 0), paragraphs: [{ bbox: bbox(0, 0), lines: headers }] }]));
  assert.equal(detectNutrition([{ bbox: bbox(0, 0), paragraphs: [{ bbox: bbox(0, 0), lines: [line([["Ingredients", 0], ["water", 100]], 0)] }] }]), null);
});

test("parses two columns by position and confirms consistent values", () => {
  const table = parseNutrition([...headers, energy, fat]);
  assert.ok(table);
  assert.equal(table.rows[0].perServe.state, "confirmed");
  assert.equal(table.rows[0].per100.state, "confirmed");
  assert.equal(table.rows[1].perServe.text, "3.2 g");
  assert.equal(table.servingSize.state, "confirmed");
  const swapped = parseNutrition([...headers, { ...energy, words: [...energy.words].reverse() }]);
  assert.equal(swapped?.rows[0].perServe.text, "480 kJ");
});

test("rejects missing layout, missing serving size and malformed or mismatched values", () => {
  assert.equal(parseNutrition([...headers.slice(0, 3), energy]), null);
  const noSize = parseNutrition([headers[0], headers[1], headers[3], energy]);
  assert.equal(noSize?.rows[0].perServe.state, "unclear");
  const corrupted = parseNutrition([...headers, line([["Energy", 0], ["1079", 120], ["509", 200]], 48)]);
  assert.equal(corrupted?.rows[0].perServe.state, "unclear");
  assert.equal(corrupted?.rows[0].per100.state, "unclear");
  const mismatch = parseNutrition([...headers, line([["Fat", 0], ["32g", 120], ["10.7", 200], ["g", 235]], 48)]);
  assert.equal(mismatch?.rows[0].perServe.state, "unclear");
  const blank = parseNutrition([...headers, energy, line([["Fat", 0], ["3.2", 120], ["g", 145]], 60)]);
  assert.equal(blank?.rows[1].per100.state, "not-read");
});

test("rejects hierarchy violations", () => {
  const rows = [line([["Fat", 0], ["3", 120], ["g", 145], ["10", 200], ["g", 235]], 48), line([["Saturated", 0], ["4", 120], ["g", 145], ["13", 200], ["g", 235]], 60)];
  const table = parseNutrition([...headers, ...rows]);
  assert.equal(table?.rows[1].perServe.state, "unclear");
});

test("keeps low-confidence and invalid-unit OCR raw and unconfirmed", () => {
  const low = line([["Energy", 0], ["480", 120], ["kJ", 145], ["1600", 200], ["kJ", 235]], 48);
  low.words[1].confidence = 65;
  const invalid = line([["Fat", 0], ["3.2", 120], ["mg", 145], ["10.7", 200], ["mg", 235]], 60);
  const table = parseNutrition([...headers, low, invalid]);
  assert.equal(table?.rows[0].perServe.state, "unclear");
  assert.equal(table?.rows[0].perServe.text, "480 kJ");
  assert.deepEqual(table?.rows[0].perServe.words[0].bbox, low.words[1].bbox);
  assert.equal(table?.rows[1].perServe.state, "unclear");
});

test("does not confirm subordinate value without a verified parent", () => {
  const table = parseNutrition([...headers, line([["Fat", 0], ["3", 120], ["mg", 145], ["10", 200], ["mg", 235]], 48), line([["Saturated", 0], ["2", 120], ["g", 145], ["6.7", 200], ["g", 235]], 60)]);
  assert.equal(table?.rows[1].perServe.state, "unclear");
});

test("does not confirm sugars above carbohydrate", () => {
  const table = parseNutrition([...headers, line([["Carbohydrate", 0], ["3", 120], ["g", 145], ["10", 200], ["g", 235]], 48), line([["Sugars", 0], ["4", 120], ["g", 145], ["13", 200], ["g", 235]], 60)]);
  assert.equal(table?.rows[1].perServe.state, "unclear");
});

test("accepts common Australian quantity column headings", () => {
  for (const label of ["Avg. Quantity per Serving", "Quantity per serving"]) {
    const variant = line([[label, 95], ["Quantity per 100 g", 195]], 36);
    variant.words = [
      ...label.split(" ").map((text, i) => ({ text, bbox: bbox(95 + i * 12, 36), confidence: 95 })),
      ..."Quantity per 100 g".split(" ").map((text, i) => ({ text, bbox: bbox(195 + i * 12, 36), confidence: 95 })),
    ];
    assert.ok(parseNutrition([...headers.slice(0, 3), variant, energy]), label);
  }
});

test("keeps printed nutrient variants in the table", () => {
  const rows = [
    line([["-", 0], ["Saturated", 16], ["2", 120], ["g", 145], ["6.7", 200], ["g", 235]], 48),
    line([["Dietary", 0], ["fibre", 35], ["1", 120], ["g", 145], ["3.3", 200], ["g", 235]], 60),
    line([["Carbohydrate,", 0], ["total", 60], ["3", 120], ["g", 145], ["10", 200], ["g", 235]], 72),
    line([["-saturated", 0], ["2", 120], ["g", 145], ["6.7", 200], ["g", 235]], 84),
  ];
  const table = parseNutrition([...headers, ...rows]);
  assert.deepEqual(table?.rows.map((row) => row.label), ["- Saturated", "Dietary fibre", "Carbohydrate, total", "-saturated"]);
});
