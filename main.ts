import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const MIN_CHARS = 1;
const MAX_CHARS = 1000;
const MAX_BYTES = 1000;

interface RecipeSpec {
  readonly title: string;
  readonly ingredients: readonly string[];
  readonly steps: readonly string[];
  readonly variations: string;
  readonly tips: string;
}

const RECIPE_SPEC: RecipeSpec = {
  title: "BROWN-BUTTER MISO GOLDEN FRIED RICE",
  ingredients: [
    "Base: 1 bowl (2c) cold cooked jasmine rice, 2 split eggs, 1/4 tsp salt",
    "Protein/Veg: 150g peeled shrimp, 1/2c corn, 1/2c diced snap peas",
    "Aromatics: 2 sliced shallots, 3 garlic cloves, 1 tsp ginger (minced), 3 scallions (split)",
    "Sauce: 1 tbsp each butter, white miso; Glaze: 1 tbsp each soy, Shaoxing wine; 1 tsp black vinegar; 1/4 tsp white pepper",
  ],
  steps: [
    "1. Coat rice in yolks+salt; mix Glaze.",
    "2. Med 3m: crisp shallots in 2 tbsp oil; lift out.",
    "3. High: sear shrimp 90s, plate; char corn+peas 1m, plate.",
    "4. High: fry egg whites 30s lacy; stir garlic/ginger/scallion whites 15s; smoking-high 2m, toss rice.",
    "5. Med 20s: brown butter+miso in center; return shrimp+veg.",
    "6. High 20s: pour Glaze on rim to smoke; off heat, add shallots+greens.",
  ],
  variations:
    "Variations: 1) Sub 80g lap cheong, render 2m. 2) Veg: sub 120g shiitake, 1 tsp chili crisp.",
  tips:
    "Tips: 1) Separate: chill rice dry overnight, yolk-coat. 2) Smoky: smoking-hot wok, rim Glaze. 3) Never soggy: pat shrimp dry, sear in batches.",
};

function renderRecipe(spec: RecipeSpec): string {
  return [
    spec.title,
    ...spec.ingredients,
    ...spec.steps,
    spec.variations,
    spec.tips,
  ].join("\n");
}

function validateRecipe(text: string): void {
  const codePoints = Array.from(text).length;
  const utf8Bytes = Buffer.byteLength(text, "utf8");

  if (codePoints < MIN_CHARS || codePoints > MAX_CHARS) {
    throw new Error(
      `Entry length ${codePoints} code points outside [${MIN_CHARS}, ${MAX_CHARS}]`,
    );
  }
  if (utf8Bytes < MIN_CHARS || utf8Bytes > MAX_BYTES) {
    throw new Error(
      `Entry size ${utf8Bytes} UTF-8 bytes outside [${MIN_CHARS}, ${MAX_BYTES}]`,
    );
  }
  if (text.trim().length === 0) {
    throw new Error("Entry must not be only whitespace");
  }
  if (text !== text.trim()) {
    throw new Error("Entry must not have leading or trailing whitespace");
  }
  if (text.includes("\r")) {
    throw new Error("Entry must use LF line endings only");
  }

  const requiredChecks: ReadonlyArray<readonly [string, RegExp]> = [
    ["cooked rice base", /\bcooked\b.*\brice\b/i],
    ["egg measurement", /\b2 split eggs\b/i],
    ["protein measurement", /\b150g\b.*\bshrimp\b/i],
    ["vegetables measurements", /\bcorn\b.*\bsnap peas\b/i],
    ["aromatics measurements", /\bshallots\b.*\bgarlic\b.*\bginger\b.*\bscallions\b/i],
    ["sauce measurements", /\bbutter\b.*\bwhite miso\b.*\bsoy\b.*\bblack vinegar\b/i],
    ["heat levels", /\bMed\b.*\bHigh\b.*\bsmoking-high\b.*\boff heat\b/is],
    ["cooking times", /\b3m\b.*\b90s\b.*\b1m\b.*\b30s\b.*\b15s\b.*\b2m\b.*\b20s\b/is],
    ["two variations", /Variations:\s*1\).*2\)/i],
    [
      "three tips for separate, smoky, never soggy",
      /Tips:\s*1\)\s*Separate:.*2\)\s*Smoky:.*3\)\s*Never soggy:/i,
    ],
  ];

  for (const [label, pattern] of requiredChecks) {
    if (!pattern.test(text)) {
      throw new Error(`Recipe validation failed for: ${label}`);
    }
  }
}

function main(): void {
  const entryText = renderRecipe(RECIPE_SPEC);
  validateRecipe(entryText);

  const envOutDir = process.env.MAKEFUN_OUTPUT_DIR?.trim();
  const outputDir = envOutDir && envOutDir.length > 0 ? envOutDir : "/output";
  mkdirSync(outputDir, { recursive: true });

  const outputPath = join(outputDir, "entry.txt");
  writeFileSync(outputPath, entryText, { encoding: "utf8" });

  const verified = readFileSync(outputPath, { encoding: "utf8" });
  if (verified !== entryText) {
    throw new Error("Read-back verification of entry.txt failed");
  }
}

main();
