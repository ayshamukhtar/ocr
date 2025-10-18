// src/app/api/analyze/route.ts
import { NextResponse } from "next/server";

/**
 * Very small demo analyzer:
 * - Looks for a few keywords in OCR text
 * - Emits red flags, healthy swaps, meal plan
 * - Emits simple macros (with numbers that let the UI show something)
 *
 * Replace this later with your model call if you want!
 */
function analyze(ocrText: string, profile: any) {
  const text = (ocrText || "").toLowerCase();
  const has = (w: string) => text.includes(w.toLowerCase());

  // --- Red flags (simple demo) ---
  const red_flags: Array<{ title: string; detail?: string }> = [];

  const allergies = (profile?.allergies || []).map((a: string) => a.toLowerCase());
  if (allergies.includes("peanut") && (has("peanut") || has("peanut butter"))) {
    red_flags.push({
      title: "Allergy Alert: Peanut",
      detail: "Detected peanut/peanut-butter while profile lists peanut allergy.",
    });
  }

  if (has("bagel") || has("cream cheese") || has("cream")) {
    red_flags.push({
      title: "High Sodium Risk",
      detail: "Bagels and cream cheese are often high in sodium.",
    });
  }

  // --- Healthy swaps (string format "A → B") ---
  const healthy_swaps: string[] = [];
  if (has("bagel")) healthy_swaps.push("Plain bagel → Whole-wheat toast");
  if (has("cream")) healthy_swaps.push("Heavy cream → Low-fat milk");

  // --- Meal plan (quick demo ideas) ---
  const meal_plan: Array<{ name: string; uses: string[] }> = [];
  if (has("yogurt") || has("cream")) {
    meal_plan.push({
      name: "Yogurt + Fruit Bowl",
      uses: ["yogurt", "fresh fruit", "nuts/granola (optional)"],
    });
  }
  if (has("bagel")) {
    meal_plan.push({
      name: "Whole-wheat toast with avocado",
      uses: ["whole-wheat bread", "avocado", "egg (optional)"],
    });
  }

  /**
   * --- Macros ---
   * Demo numbers so the UI shows units + %DV.
   * You can change these or compute from a nutrition DB later.
   */
  const macros: {
    calories?: number;
    protein_g?: number;
    carbs_g?: number;
    fat_g?: number;
    fiber_g?: number;
    sugar_g?: number;
    sodium_mg?: number;
    calcium_mg?: number;
  } = {};

  // If the text mentions “cream” assume these sample values (bagel + cream vibe)
  if (has("cream") || has("bagel")) {
    macros.calories = 245;
    macros.fat_g = 5;
    macros.carbs_g = 48;
    macros.protein_g = 9;
    macros.fiber_g = 2;
    macros.sugar_g = 6;
    macros.sodium_mg = 430;
    macros.calcium_mg = 20;
  }

  return { red_flags, healthy_swaps, meal_plan, macros };
}

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const text = String(form.get("text") ?? "").trim();

    let profile: any;
    try {
      profile = JSON.parse(String(form.get("profile") ?? "{}"));
    } catch {
      profile = {};
    }

    if (!text) {
      return NextResponse.json(
        { error: "Missing OCR text. The client must send 'text' from Tesseract." },
        { status: 400 }
      );
    }

    const analysis = analyze(text, profile);

    return NextResponse.json({
      ocr_preview: text.slice(0, 2000),
      analysis, // { red_flags, healthy_swaps, meal_plan, macros }
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message ?? "Internal server error" },
      { status: 500 }
    );
  }
}



