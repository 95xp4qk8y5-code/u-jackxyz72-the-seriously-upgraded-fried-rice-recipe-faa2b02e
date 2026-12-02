import { createHash } from "node:crypto";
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

interface CheckResult {
  readonly name: string;
  readonly passed: boolean;
}

interface ValidationReport {
  readonly codePoints: number;
  readonly utf16Length: number;
  readonly utf8Bytes: number;
  readonly lineCount: number;
  readonly asciiOnly: boolean;
  readonly sha256: string;
  readonly checks: readonly CheckResult[];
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

function inspectAndValidate(spec: RecipeSpec, text: string): ValidationReport {
  const codePoints = Array.from(text).length;
  const utf16Length = text.length;
  const utf8Bytes = Buffer.byteLength(text, "utf8");
  const lineCount = text.split("\n").length;
  const asciiOnly = /^[\x0a\x20-\x7e]+$/.test(text);
  const sha256 = createHash("sha256").update(text, "utf8").digest("hex");

  if (codePoints < MIN_CHARS || codePoints > MAX_CHARS) {
    throw new Error(
      `Entry length ${codePoints} code points outside [${MIN_CHARS}, ${MAX_CHARS}]`,
    );
  }
  if (utf16Length < MIN_CHARS || utf16Length > MAX_CHARS) {
    throw new Error(
      `Entry length ${utf16Length} UTF-16 units outside [${MIN_CHARS}, ${MAX_CHARS}]`,
    );
  }
  if (utf8Bytes < MIN_CHARS || utf8Bytes > MAX_BYTES) {
    throw new Error(
      `Entry size ${utf8Bytes} UTF-8 bytes outside [${MIN_CHARS}, ${MAX_BYTES}]`,
    );
  }
  if (!asciiOnly) {
    throw new Error("Entry must contain printable ASCII and LF newlines only");
  }
  if (text.trim().length === 0) {
    throw new Error("Entry must not be only whitespace");
  }
  if (text !== text.trim()) {
    throw new Error("Entry must not have leading or trailing whitespace");
  }

  const stepOrderOk = spec.steps.every((step, idx) =>
    step.startsWith(`${idx + 1}. `),
  );
  const cookingStepsHaveHeatAndTime = spec.steps
    .slice(1)
    .every(
      (step) =>
        /\b(Med|High|smoking-high|off heat)\b/i.test(step) &&
        /\b\d+[ms]\b/i.test(step),
    );
  const variationItems = spec.variations.match(/\b[1-9]\)/g) ?? [];
  const tipItems = spec.tips.match(/\b[1-9]\)/g) ?? [];

  const checks: CheckResult[] = [
    { name: "cooked_rice_base", passed: /\b1 bowl \(2c\) cold cooked jasmine rice\b/i.test(text) },
    { name: "egg_measurement", passed: /\b2 split eggs\b/i.test(text) },
    { name: "protein_measurement", passed: /\b150g peeled shrimp\b/i.test(text) },
    { name: "vegetables_measurements", passed: /\b1\/2c corn\b.*\b1\/2c diced snap peas\b/i.test(text) },
    { name: "aromatics_measurements", passed: /\b2 sliced shallots\b.*\b3 garlic cloves\b.*\b1 tsp ginger\b.*\b3 scallions\b/i.test(text) },
    { name: "sauce_and_glaze_measurements", passed: /\b1 tbsp each butter, white miso\b.*\b1 tbsp each soy, Shaoxing wine\b.*\b1 tsp black vinegar\b.*\b1\/4 tsp white pepper\b/i.test(text) },
    { name: "sequential_steps", passed: stepOrderOk && spec.steps.length === 6 },
    { name: "heat_and_time_per_cooking_step", passed: cookingStepsHaveHeatAndTime },
    { name: "explicit_heat_progression", passed: /\bMed\b.*\bHigh\b.*\bsmoking-high\b.*\boff heat\b/is.test(text) },
    { name: "exact_two_variations", passed: variationItems.length === 2 && /Variations:\s*1\).*2\)/i.test(spec.variations) },
    {
      name: "exact_three_separate_smoky_never_soggy_tips",
      passed:
        tipItems.length === 3 &&
        /Tips:\s*1\)\s*Separate:.*2\)\s*Smoky:.*3\)\s*Never soggy:/i.test(spec.tips),
    },
  ];

  const failed = checks.filter((c) => !c.passed);
  if (failed.length > 0) {
    throw new Error(
      `Recipe validation failed: ${failed.map((c) => c.name).join(", ")}`,
    );
  }

  return {
    codePoints,
    utf16Length,
    utf8Bytes,
    lineCount,
    asciiOnly,
    sha256,
    checks,
  };
}

function main(): void {
  const entryText = renderRecipe(RECIPE_SPEC);
  const report = inspectAndValidate(RECIPE_SPEC, entryText);

  if (process.argv.includes("--inspect")) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return;
  }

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
