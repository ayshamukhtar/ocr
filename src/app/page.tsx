"use client";

import { useState } from "react";
import Tesseract from "tesseract.js";

type UserProfile = {
  meds: string[];
  allergies: string[];
  goals: string[];
};

type AnalysisResult = {
  redFlags: {
    severity: "info" | "warn" | "danger";
    reason: string;
    recommendation?: string;
  }[];
  healthySwaps: { from: string; to: string; why: string; estSavings?: string }[];
  mealPlan: { title: string; meals: { name: string; uses: string[] }[] };
  ocr_preview?: string;
  macros?: {
    calories?: number | string;
    protein_g?: number | string;
    carbs_g?: number | string;
    fat_g?: number | string;
    fiber_g?: number | string;
    sugar_g?: number | string;
    sodium_mg?: number | string;
    calcium_mg?: number | string;
  };
};

// FDA Daily Values (used to compute %DV)
const DV = {
  calories: 2000,
  fat_g: 78,
  carbs_g: 275,
  protein_g: 50,
  fiber_g: 28,
  sugar_g: 50, // using Added Sugars 50g as rough DV
  sodium_mg: 2300,
  calcium_mg: 1300,
};

function pct(value?: number | string, dv?: number) {
  if (value == null || dv == null) return "";
  const n = Number(value);
  if (Number.isNaN(n) || dv <= 0) return "";
  return `${Math.round((n / dv) * 100)}% DV`;
}

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [profile, setProfile] = useState<UserProfile>({
    meds: ["atorvastatin"],
    allergies: ["peanut"],
    goals: ["low-sodium"],
  });
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ocrPreview, setOcrPreview] = useState<string>("");

  async function handleIngest() {
    if (!file) return;
    setLoading(true);
    setError(null);
    setAnalysis(null);
    setOcrPreview("");

    try {
      // 1) OCR in the browser
      const { data } = await Tesseract.recognize(file, "eng", { logger: () => {} });
      const text = (data?.text || "").trim();
      if (!text) throw new Error("Could not read any text from the image.");
      setOcrPreview(text.slice(0, 1000));

      // 2) Send OCR text to backend for analysis
      const form = new FormData();
      form.append("text", text);
      form.append("profile", JSON.stringify(profile));

      const res = await fetch("/api/analyze", { method: "POST", body: form });
      const body = await res.text();

      let dataJson: any;
      try {
        dataJson = JSON.parse(body);
      } catch {
        throw new Error(`Server returned non-JSON (${res.status} ${res.statusText})`);
      }
      if (!res.ok) throw new Error(dataJson.error || "Request failed");

      const server = dataJson.analysis || {};

      // Swaps: string[] like "A → B"
      const swapsRaw: string[] = server.healthy_swaps ?? [];

      const finalResult: AnalysisResult = {
        redFlags: (server.red_flags || []).map((r: any) => ({
          severity: "danger",
          reason: r.title,
          recommendation: r.detail,
        })),
        healthySwaps: swapsRaw.map((s: string) => {
          const [from, to] = s.split("→").map((x) => x?.trim());
          return { from: from || s, to: to || "", why: "" };
        }),
        mealPlan: {
          title: "3-Day Smart Meal Plan",
          meals: (server.meal_plan || []).map((m: any) => ({
            name: m.name,
            uses: m.uses || [],
          })),
        },
        ocr_preview: dataJson.ocr_preview,
        macros: server.macros || {},
      };

      setAnalysis(finalResult);
    } catch (err: any) {
      setError(err.message || "Something went wrong");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl p-6 space-y-6">
      <h1 className="text-3xl font-bold">Receipt → Relief</h1>
      <p className="text-sm opacity-70">
        Upload a receipt → get red flags, healthy swaps, macros (%DV), and meal plan ideas.
      </p>

      {/* Upload */}
      <section className="grid gap-4 rounded-2xl border p-4">
        <input
          type="file"
          accept="image/*,application/pdf"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />

        <textarea
          className="w-full rounded-md border p-2 text-sm"
          placeholder='Profile JSON. Example: {"meds":["atorvastatin"],"allergies":["peanut"],"goals":["low-sodium"]}'
          defaultValue={JSON.stringify(profile, null, 2)}
          onBlur={(e) => {
            try {
              setProfile(JSON.parse(e.target.value));
              setError(null);
            } catch {
              setError("Invalid JSON in profile");
            }
          }}
        />

        <button
          onClick={handleIngest}
          className="rounded-xl bg-black px-4 py-2 text-white disabled:opacity-50"
          disabled={!file || loading}
        >
          {loading ? "Analyzing…" : "Analyze Receipt"}
        </button>

        <p className="text-xs text-gray-500">
          Not medical advice. For educational purposes only.
        </p>
      </section>

      {/* Errors */}
      {error && <p className="text-red-500 text-sm">{error}</p>}

      {/* OCR Preview */}
      {ocrPreview && (
        <div className="rounded-2xl border p-4">
          <h2 className="font-semibold">OCR Preview</h2>
          <pre className="whitespace-pre-wrap text-xs opacity-80">{ocrPreview}</pre>
        </div>
      )}

      {/* Results */}
      {analysis && (
        <section className="grid gap-6">
          {/* Red Flags */}
          {analysis.redFlags?.length > 0 && (
            <div className="rounded-2xl border p-4">
              <h2 className="font-semibold">Red Flags</h2>
              <ul className="mt-2 space-y-2">
                {analysis.redFlags.map((f, i) => (
                  <li key={i} className="rounded-lg border border-red-500 p-3">
                    <div className="font-medium">{f.reason}</div>
                    {f.recommendation && (
                      <div className="text-sm opacity-80">{f.recommendation}</div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Macros with Units + %DV */}
          {analysis.macros && (
            <div className="rounded-2xl border p-4">
              <h2 className="font-semibold">Macros (Estimated)</h2>

              <ul className="mt-2 grid grid-cols-2 gap-2 text-sm">
                {"calories" in analysis.macros && (
                  <li className="rounded-lg border p-2 flex items-center justify-between gap-2">
                    <span>
                      <b>CALORIES:</b> {analysis.macros.calories}
                    </span>
                    <span className="opacity-70">{pct(analysis.macros.calories, DV.calories)}</span>
                  </li>
                )}
                {"fat_g" in analysis.macros && (
                  <li className="rounded-lg border p-2 flex items-center justify-between gap-2">
                    <span>
                      <b>FAT:</b> {analysis.macros.fat_g} g
                    </span>
                    <span className="opacity-70">{pct(analysis.macros.fat_g, DV.fat_g)}</span>
                  </li>
                )}
                {"carbs_g" in analysis.macros && (
                  <li className="rounded-lg border p-2 flex items-center justify-between gap-2">
                    <span>
                      <b>CARBS:</b> {analysis.macros.carbs_g} g
                    </span>
                    <span className="opacity-70">{pct(analysis.macros.carbs_g, DV.carbs_g)}</span>
                  </li>
                )}
                {"protein_g" in analysis.macros && (
                  <li className="rounded-lg border p-2 flex items-center justify-between gap-2">
                    <span>
                      <b>PROTEIN:</b> {analysis.macros.protein_g} g
                    </span>
                    <span className="opacity-70">{pct(analysis.macros.protein_g, DV.protein_g)}</span>
                  </li>
                )}
                {"fiber_g" in analysis.macros && (
                  <li className="rounded-lg border p-2 flex items-center justify-between gap-2">
                    <span>
                      <b>FIBER:</b> {analysis.macros.fiber_g} g
                    </span>
                    <span className="opacity-70">{pct(analysis.macros.fiber_g, DV.fiber_g)}</span>
                  </li>
                )}
                {"sugar_g" in analysis.macros && (
                  <li className="rounded-lg border p-2 flex items-center justify-between gap-2">
                    <span>
                      <b>SUGAR:</b> {analysis.macros.sugar_g} g
                    </span>
                    <span className="opacity-70">{pct(analysis.macros.sugar_g, DV.sugar_g)}</span>
                  </li>
                )}
                {"sodium_mg" in analysis.macros && (
                  <li className="rounded-lg border p-2 flex items-center justify-between gap-2">
                    <span>
                      <b>SODIUM:</b> {analysis.macros.sodium_mg} mg
                    </span>
                    <span className="opacity-70">
                      {pct(analysis.macros.sodium_mg, DV.sodium_mg)}
                    </span>
                  </li>
                )}
                {"calcium_mg" in analysis.macros && (
                  <li className="rounded-lg border p-2 flex items-center justify-between gap-2">
                    <span>
                      <b>CALCIUM:</b> {analysis.macros.calcium_mg} mg
                    </span>
                    <span className="opacity-70">
                      {pct(analysis.macros.calcium_mg, DV.calcium_mg)}
                    </span>
                  </li>
                )}
              </ul>
            </div>
          )}

          {/* Healthy Swaps */}
          {analysis.healthySwaps?.length > 0 && (
            <div className="rounded-2xl border p-4">
              <h2 className="font-semibold">Healthy Swaps</h2>
              <ul className="mt-2 list-disc pl-5">
                {analysis.healthySwaps.map((s, i) => (
                  <li key={i}>
                    <b>{s.from}</b>
                    {s.to ? (
                      <>
                        {" "}
                        → <b>{s.to}</b>
                      </>
                    ) : null}
                    {s.why && <span className="opacity-70"> ({s.why})</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Meal Plan */}
          {analysis.mealPlan?.meals?.length > 0 && (
            <div className="rounded-2xl border p-4">
              <h2 className="font-semibold">{analysis.mealPlan.title}</h2>
              <ul className="mt-2 space-y-2">
                {analysis.mealPlan.meals.map((m, i) => (
                  <li key={i} className="rounded-lg border p-3">
                    <div className="font-medium">{m.name}</div>
                    <div className="text-xs opacity-70">Uses: {m.uses.join(", ")}</div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </main>
  );
}


