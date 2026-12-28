import test from "node:test";
import assert from "node:assert/strict";

import { escapeHtml, parseMagicLink, buildMagicLink, sanitizeVideoUrl } from "../js/utils.js";
import {
  calcEpley,
  calcEpleyRpe,
  parseRestSeconds,
  parseRepsRange,
  parseRpeRange,
  evaluateRpeStatus,
  computeProgressionHint,
  calcPlates,
  getPreviousWeekRow,
  checkLumbarDeloadAlert,
  resolveExerciseVideoUrl,
  detectRowMode,
  detectAllExercises,
  computeBlockPRs,
  computeDaySessionSummary
} from "../js/metrics.js";
import { buildDefaultPlan } from "../js/defaultPlan.js";

test("escapeHtml neutralizes HTML special chars", () => {
  assert.equal(escapeHtml('<script>"a\'&b</script>'), "&lt;script&gt;&quot;a&#39;&amp;b&lt;/script&gt;");
});

test("sanitizeVideoUrl allows http/https and rejects javascript/invalid URLs", () => {
  assert.equal(sanitizeVideoUrl("https://youtu.be/abc123"), "https://youtu.be/abc123");
  assert.equal(sanitizeVideoUrl("https://www.youtube.com/shorts/xyz"), "https://www.youtube.com/shorts/xyz");
  assert.equal(sanitizeVideoUrl("javascript:alert(1)"), "");
  assert.equal(sanitizeVideoUrl("not a url"), "");
});

test("resolveExerciseVideoUrl prioritizes Col I override over Videos library with normalized matching", () => {
  const state = {
    videos: {
      "Low Bar Squat": "https://youtu.be/squat_lib",
      "Leg Press": "https://youtu.be/legpress_lib"
    }
  };

  // Coincidencia exacta
  assert.equal(resolveExerciseVideoUrl(state, "Low Bar Squat", [{}]), "https://youtu.be/squat_lib");

  // Coincidencia normalizada (ignora (kg/lado) y mayúsculas)
  assert.equal(resolveExerciseVideoUrl(state, "leg press (kg/lado)", [{}]), "https://youtu.be/legpress_lib");

  // Prioridad de Columna I sobre la pestaña Videos
  assert.equal(
    resolveExerciseVideoUrl(state, "Low Bar Squat", [{ videoUrl: "https://youtu.be/custom_override" }]),
    "https://youtu.be/custom_override"
  );

  // Sin enlace
  assert.equal(resolveExerciseVideoUrl(state, "PecDec", [{}]), "");
});

test("Magic Link build & parse roundtrip via hash fragment", () => {
  const url = buildMagicLink("https://alex.github.io/app/", {
    syncUrl: "https://script.google.com/macros/s/ABC/exec",
    token: "cli_laura_123",
    clientName: "Laura"
  });
  assert.ok(url.includes("#"));
  const parsedUrl = new URL(url);
  const res = parseMagicLink(parsedUrl);
  assert.equal(res.token, "cli_laura_123");
  assert.equal(res.url, "https://script.google.com/macros/s/ABC/exec");
  assert.equal(res.clientName, "Laura");
});

test("calcEpley and calcEpleyRpe match expected formulas", () => {
  assert.equal(Math.round(calcEpley(130, 3) * 10) / 10, 143.0);
  assert.equal(calcEpley(100, 1), 100);
  assert.equal(Math.round(calcEpleyRpe(130, 3, 6) * 10) / 10, 160.3);
});

test("parseRestSeconds ignores technical pause annotations", () => {
  assert.equal(parseRestSeconds('RPE 9–10 (RIR 0–1), 90"–2\' (pausa 1")'), 105);
  assert.equal(parseRestSeconds('RPE 9–10 (RIR 0–1), 90" (pausa 1–2")'), 90);
  assert.equal(parseRestSeconds("RPE 7,5–8,5 (RIR 1,5–2,5), 3–4'"), 210);
  assert.equal(parseRestSeconds("RPE 8–9 (RIR 1–2), 2'30\"–3'"), 165);
});

test("parseRepsRange, parseRpeRange & evaluateRpeStatus", () => {
  assert.deepEqual(parseRepsRange("3–5 reps"), { min: 3, max: 5 });
  assert.deepEqual(parseRpeRange("RPE 7,5–8,5 (RIR 1,5–2,5), 3–4'"), { min: 7.5, max: 8.5 });
  assert.equal(evaluateRpeStatus("6", "RPE 7,5–8,5"), "low");
  assert.equal(evaluateRpeStatus("8", "RPE 7,5–8,5"), "target");
  assert.equal(evaluateRpeStatus("9.5", "RPE 7,5–8,5"), "high");
});

test("computeProgressionHint follows double progression rules", () => {
  const hintReps = computeProgressionHint({
    prevRow: { kg: "130", reps: "3", rpe: "6" },
    targetReps: "3–5 reps",
    rpeRest: "RPE 7,5–8,5",
    exerciseName: "Low Bar Squat — Top set"
  });
  assert.equal(hintReps.type, "reps");
  assert.ok(hintReps.text.includes("4 reps"));

  const hintWeight = computeProgressionHint({
    prevRow: { kg: "130", reps: "5", rpe: "8" },
    targetReps: "3–5 reps",
    rpeRest: "RPE 7,5–8,5",
    exerciseName: "Low Bar Squat — Top set"
  });
  assert.equal(hintWeight.type, "weight");
  assert.ok(hintWeight.text.includes("132,5 kg"));
});

test("calcPlates respects custom gym plate inventory", () => {
  const full = calcPlates(130, "bar");
  assert.deepEqual(full.list, [25, 25, 5]);
  assert.equal(full.remainder, 0);

  const no25 = calcPlates(130, "bar", [20, 15, 10, 5, 2.5, 1.25]);
  assert.deepEqual(no25.list, [20, 20, 15]);
  assert.equal(no25.remainder, 0);
});

test("getPreviousWeekRow matches exact and normalized exercise names", () => {
  const state = buildDefaultPlan();
  const s1Pierna = state.sheets.S1.days[0];
  const lp = s1Pierna.rows.find((r) => r.exercise.includes("Leg Press (kg/lado) — Serie 1"));
  lp.kg = "90";
  lp.reps = "8";
  lp.rpe = "6";

  const exact = getPreviousWeekRow(state, "S2", "PIERNA", "Leg Press (kg/lado) — Serie 1");
  assert.equal(exact.text, "90×8 @6");

  const norm = getPreviousWeekRow(state, "S2", "PIERNA", "Leg Press — Serie 1");
  assert.equal(norm.text, "90×8 @6");
});

test("checkLumbarDeloadAlert triggers after 2 consecutive pain sessions", () => {
  const state = buildDefaultPlan();
  state.checkins["S1::PIERNA"] = { lumbar: "pain" };
  assert.equal(checkLumbarDeloadAlert(state).triggered, false);

  state.checkins["S1::PULL FB"] = { lumbar: "pain" };
  const alert = checkLumbarDeloadAlert(state);
  assert.equal(alert.triggered, true);
  assert.equal(alert.streak, 2);

  state.checkins["S2::PIERNA"] = { lumbar: "ok" };
  assert.equal(checkLumbarDeloadAlert(state).triggered, false);
});

test("detectRowMode identifies erg, bodyweight, and weight rows", () => {
  assert.equal(detectRowMode({ exercise: "Circuito 3 — Air bike", targetReps: '30" (20–25" pico)' }), "erg");
  assert.equal(detectRowMode({ exercise: "Circuito 1 — Push Up", targetReps: "2–3 vueltas" }), "bodyweight");
  assert.equal(detectRowMode({ exercise: "Cable Close Grip Pull Up — Top set", targetReps: "6–8 reps" }), "weight");
  assert.equal(detectRowMode({ exercise: "Low Bar Squat — Top set", targetReps: "3–5 reps" }), "weight");
});

test("detectAllExercises, computeBlockPRs, and computeDaySessionSummary compute PRs and tonnage deltas", () => {
  const state = buildDefaultPlan();
  assert.ok(detectAllExercises(state).length >= 15);

  const s1Squat = state.sheets.S1.days[0].rows.find((r) => r.exercise === "Low Bar Squat — Top set");
  s1Squat.kg = "130";
  s1Squat.reps = "3";
  s1Squat.rpe = "7";
  s1Squat.done = true;

  const s2Squat = state.sheets.S2.days[0].rows.find((r) => r.exercise === "Low Bar Squat — Top set");
  s2Squat.kg = "130";
  s2Squat.reps = "4";
  s2Squat.rpe = "7.5";
  s2Squat.done = true;

  const prs = computeBlockPRs(state);
  const squatPr = prs.find((p) => p.label === "Low Bar Squat");
  assert.equal(squatPr.week, "S2");
  assert.equal(squatPr.reps, 4);

  const summary = computeDaySessionSummary(state, "S2", state.sheets.S2.days[0]);
  assert.equal(summary.tonnage, 520);
  assert.equal(summary.prevTonnage, 390);
  assert.equal(summary.deltaKg, 130);
  assert.equal(summary.newPrs.length, 1);
  assert.equal(summary.newPrs[0].base, "Low Bar Squat");
});
