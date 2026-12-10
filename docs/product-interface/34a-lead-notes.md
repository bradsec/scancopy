# Lead notes for review (Read mode)

- N1 (nutrition.ts parseNutrition): the header must read "Per serve Per 100 g" on one line. Australian panels often print "Avg. Quantity per Serving" / "Avg. Quantity per 100 g" or "Quantity per serving". Those fall back to plain text (safe, no invented numbers) but lose the table. Widen header detection with tests before the real-photo gate.
- N2 (nutrition.ts NUTRIENT): rows labelled "- Saturated", "-saturated", "Dietary fibre", "Carbohydrate, total", "Sugars" with leading dash or extra words are skipped, so the row is missing from the table. A skipped row must still appear (as unclear or in plain text), never vanish.
- N3: speech phrases live in read-sentences.ts; move to src/strings.ts during UI integration (T7-T12).
