import { parseNum, fmtNum, stripDayDeload, sanitizeVideoUrl } from "./utils.js";

export const ALL_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];

export function calcEpley(kg, reps) {
  if (!Number.isFinite(kg) || !Number.isFinite(reps) || kg <= 0 || reps <= 0) return NaN;
  if (reps === 1) return kg;
  return kg * (1 + reps / 30);
}

export function calcEpleyRpe(kg, reps, rpe) {
  if (!Number.isFinite(kg) || !Number.isFinite(reps) || kg <= 0 || reps <= 0) return NaN;
  const clampedRpe = Number.isFinite(rpe) ? Math.max(4, Math.min(10, rpe)) : NaN;
  const rir = Number.isFinite(clampedRpe) ? Math.max(0, Math.min(6, 10 - clampedRpe)) : 0;
  const eff = reps + rir;
  if (eff <= 1) return kg;
  return kg * (1 + eff / 30);
}

export function splitExerciseName(fullName) {
  const str = String(fullName || "").trim();
  const idx = str.indexOf(" — ");
  if (idx === -1) return { base: str, setLabel: "Serie" };
  return {
    base: str.slice(0, idx).trim(),
    setLabel: str.slice(idx + 3).trim()
  };
}

export function isOptionalRow(exerciseName) {
  return /\(opc\.?\)/i.test(String(exerciseName || ""));
}

export function isPerSideExercise(name) {
  return /(kg\/lado|por lado)/i.test(String(name || ""));
}

export function normalizeTextKey(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\(kg\/lado\)|\(por lado\)|\(opc\.?\)/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Parsea el descanso recomendado desde la columna C ("RPE 8-9 (RIR 1-2), 3-4'").
 * Ignora anotaciones técnicas tipo "(pausa 1\")" o "(pausa 1-2\")".
 */
export function parseRestSeconds(rpeRest) {
  const raw = String(rpeRest || "");
  if (!raw) return 120;
  const s = raw.replace(/\(\s*pausa[^)]*\)/gi, "").trim();

  if (/3\s*[–-]\s*4\s*'/.test(s)) return 210;
  if (/2\s*'\s*30\s*"?\s*[–-]\s*3\s*'/.test(s)) return 165;
  if (/2\s*[–-]\s*2\s*'\s*30/.test(s)) return 135;
  if (/2\s*'\s*30/.test(s)) return 150;
  if (/3\s*'/.test(s)) return 180;
  if (/90\s*"\s*[–-]\s*2\s*'/.test(s)) return 105;
  if (/2\s*'/.test(s)) return 120;
  if (/60\s*[–-]\s*90\s*"/.test(s)) return 75;
  if (/90\s*"/.test(s)) return 90;
  if (/60\s*"/.test(s)) return 60;
  if (/30\s*"/.test(s)) return 30;

  const mMin = s.match(/(\d+)\s*'\s*(\d+)?/);
  if (mMin) return parseInt(mMin[1], 10) * 60 + (mMin[2] ? parseInt(mMin[2], 10) : 0);
  const mSec = s.match(/(\d+)\s*"/);
  if (mSec) return parseInt(mSec[1], 10);
  return 120;
}

export function formatRestChip(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m === 0) return `${s}"`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * Extrae rango de repeticiones objetivo (ej. "3–5 reps" -> { min: 3, max: 5 }).
 */
export function parseRepsRange(targetReps) {
  const s = String(targetReps || "");
  if (!s || /vuelta|"/i.test(s)) return null;
  const range = s.match(/(\d+)\s*[–-]\s*(\d+)/);
  if (range) {
    return { min: parseInt(range[1], 10), max: parseInt(range[2], 10) };
  }
  const single = s.match(/(\d+)\s*reps?/i);
  if (single) {
    const v = parseInt(single[1], 10);
    return { min: v, max: v };
  }
  return null;
}

/**
 * Extrae rango RPE objetivo (ej. "RPE 7,5–8,5 (RIR ...)" -> { min: 7.5, max: 8.5 }).
 */
export function parseRpeRange(rpeRest) {
  const s = String(rpeRest || "");
  const m = s.match(/RPE\s*(\d+(?:[.,]\d+)?)(?:\s*[–-]\s*(\d+(?:[.,]\d+)?))?/i);
  if (!m) return null;
  const min = parseNum(m[1]);
  const max = m[2] ? parseNum(m[2]) : min;
  if (!Number.isFinite(min)) return null;
  return { min, max: Number.isFinite(max) ? max : min };
}

/**
 * Evalúa si el RPE registrado está por debajo, en objetivo o por encima del rango objetivo.
 */
export function evaluateRpeStatus(rpeVal, rpeRest) {
  const val = parseNum(rpeVal);
  if (!Number.isFinite(val)) return "neutral";
  const range = parseRpeRange(rpeRest);
  if (!range) return "neutral";
  if (val < range.min - 0.25) return "low";
  if (val > range.max + 0.25) return "high";
  return "target";
}

/**
 * Calcula sugerencia accionable según las reglas de Doble Progresión Controlada (Opción B).
 */
export function computeProgressionHint({ prevRow, targetReps, rpeRest, exerciseName }) {
  if (!prevRow) return null;
  const prevKg = parseNum(prevRow.kg);
  const prevReps = parseNum(prevRow.reps);
  const prevRpe = parseNum(prevRow.rpe);
  const repRange = parseRepsRange(targetReps);
  if (!Number.isFinite(prevKg) || !Number.isFinite(prevReps) || !repRange) return null;

  const perSide = isPerSideExercise(exerciseName);
  const unit = perSide ? "kg/lado" : "kg";
  const rpeRange = parseRpeRange(rpeRest);
  const maxAllowedRpe = rpeRange ? rpeRange.max : 9;

  // Si alcanzó o superó el techo con RIR suficiente (RPE <= 9)
  if (prevReps >= repRange.max && (!Number.isFinite(prevRpe) || prevRpe <= Math.max(9, maxAllowedRpe))) {
    const inc = perSide
      ? (prevKg >= 60 ? 2.5 : 1.25)
      : (/(squat|deadlift)/i.test(exerciseName) ? 2.5 : 2.5);
    const nextKg = fmtNum(prevKg + inc, 2);
    return {
      type: "weight",
      text: `Techo cumplido (${prevReps} reps) → sube a ${nextKg} ${unit} × ${repRange.min}`
    };
  }

  // Si el RPE previo fue demasiado alto (> maxAllowedRpe + 0.5), consolidar peso
  if (Number.isFinite(prevRpe) && prevRpe > maxAllowedRpe + 0.5) {
    return {
      type: "maintain",
      text: `RPE previo alto (${fmtNum(prevRpe, 1)}) → consolida ${fmtNum(prevKg, 1)} ${unit} × ${prevReps}`
    };
  }

  // Si está dentro del rango pero debajo del techo -> intentar +1 rep
  const nextReps = Math.min(repRange.max, prevReps + 1);
  return {
    type: "reps",
    text: `Objetivo hoy: intenta ${fmtNum(prevKg, 1)} ${unit} × ${nextReps} reps`
  };
}

/**
 * Busca la fila equivalente en la semana anterior (exacta primero, normalizada como fallback).
 */
export function getPreviousWeekRow(state, weekName, dayName, exerciseName) {
  const order = state.sheetOrder || [];
  const wIdx = order.indexOf(weekName);
  if (wIdx <= 0) return null;

  const prevSheet = state.sheets?.[order[wIdx - 1]];
  if (!prevSheet || !Array.isArray(prevSheet.days)) return null;

  const normDay = stripDayDeload(dayName);
  const prevDay = prevSheet.days.find((d) => stripDayDeload(d.name) === normDay);
  if (!prevDay || !Array.isArray(prevDay.rows)) return null;

  let match = prevDay.rows.find((r) => r.exercise === exerciseName);
  if (!match) {
    const normEx = normalizeTextKey(exerciseName);
    match = prevDay.rows.find((r) => normalizeTextKey(r.exercise) === normEx);
  }
  if (!match || (match.kg === "" && match.reps === "")) return null;

  const kgTxt = match.kg !== "" ? String(match.kg).replace(".", ",") : "?";
  const repsTxt = match.reps !== "" ? String(match.reps) : "?";
  const rpeTxt = match.rpe !== "" ? ` @${String(match.rpe).replace(".", ",")}` : "";
  return {
    ...match,
    text: `${kgTxt}×${repsTxt}${rpeTxt}`
  };
}

/**
 * Calculadora de discos por lado respetando el inventario disponible del gimnasio.
 */
export function calcPlates(targetKg, mode = "bar", availablePlates = ALL_PLATES) {
  const sorted = [...(availablePlates && availablePlates.length ? availablePlates : ALL_PLATES)]
    .map(Number)
    .filter((n) => Number.isFinite(n) && n > 0)
    .sort((a, b) => b - a);

  const perSide = mode === "bar" ? (targetKg - 20) / 2 : targetKg;
  if (!Number.isFinite(perSide) || perSide <= 0) {
    return { list: [], remainder: 0, perSide: 0 };
  }

  const list = [];
  let rem = Math.round(perSide * 100) / 100;
  for (const p of sorted) {
    while (rem >= p - 0.001) {
      list.push(p);
      rem = Math.round((rem - p) * 100) / 100;
    }
  }
  return { list, remainder: rem, perSide };
}

export function detectTopSets(state) {
  const found = [];
  const seen = new Set();
  (state.sheetOrder || []).forEach((w) => {
    const sh = state.sheets?.[w];
    if (!sh || !Array.isArray(sh.days)) return;
    sh.days.forEach((d) => {
      (d.rows || []).forEach((r) => {
        if (/top set/i.test(r.exercise) && !seen.has(r.exercise)) {
          seen.add(r.exercise);
          found.push({
            key: r.exercise,
            label: splitExerciseName(r.exercise).base,
            day: stripDayDeload(d.name),
            perSide: isPerSideExercise(r.exercise)
          });
        }
      });
    });
  });
  return found;
}

export function computeWeekStats(sheet) {
  let total = 0;
  let done = 0;
  let tonnage = 0;
  (sheet?.days || []).forEach((d) => {
    (d.rows || []).forEach((r) => {
      if (isOptionalRow(r.exercise)) return;
      total++;
      if (r.done) {
        done++;
        const k = parseNum(r.kg);
        const rp = parseNum(r.reps);
        if (Number.isFinite(k) && Number.isFinite(rp)) {
          tonnage += k * rp;
        }
      }
    });
  });
  return {
    total,
    done,
    pct: total ? Math.round((done / total) * 100) : 0,
    tonnage: Math.round(tonnage)
  };
}

export function computeBlockRpeSummary(state) {
  let sum = 0;
  let count = 0;
  let low = 0;
  let target = 0;
  let high = 0;
  let underSeven = 0;

  (state.sheetOrder || []).forEach((w) => {
    const sh = state.sheets?.[w];
    (sh?.days || []).forEach((d) => {
      (d.rows || []).forEach((r) => {
        if (!r.done) return;
        const rpe = parseNum(r.rpe);
        if (!Number.isFinite(rpe)) return;
        sum += rpe;
        count++;
        if (rpe <= 6.5) underSeven++;
        const status = evaluateRpeStatus(rpe, r.rpeRest);
        if (status === "low") low++;
        else if (status === "high") high++;
        else target++;
      });
    });
  });

  return {
    count,
    avgRpe: count ? sum / count : NaN,
    low,
    target,
    high,
    underSevenPct: count ? Math.round((underSeven / count) * 100) : 0
  };
}

/**
 * Revisa la regla preventiva de descarga: 2 o más sesiones consecutivas de
 * PIERNA / PULL con fatiga o dolor lumbar registrado.
 */
export function checkLumbarDeloadAlert(state) {
  const checkins = state.checkins || {};
  const timeline = [];
  (state.sheetOrder || []).forEach((w) => {
    if (/descarga/i.test(w)) return;
    const sh = state.sheets?.[w];
    (sh?.days || []).forEach((d) => {
      const norm = stripDayDeload(d.name);
      if (!/(PIERNA|PULL)/i.test(norm)) return;
      const key = `${w}::${d.name}`;
      const entry = checkins[key];
      if (entry && entry.lumbar) {
        timeline.push({ key, week: w, day: d.name, status: entry.lumbar });
      }
    });
  });

  let streak = 0;
  for (let i = timeline.length - 1; i >= 0; i--) {
    if (timeline[i].status === "pain") streak++;
    else break;
  }

  return {
    triggered: streak >= 2,
    streak
  };
}

/**
 * Resuelve el enlace de vídeo de YouTube para un ejercicio con esta prioridad:
 *  1) Enlace directo en Columna I de alguna de sus series en la semana actual.
 *  2) Biblioteca de pestaña "Videos" (coincidencia exacta o normalizada sin acentos/(kg/lado)).
 */
export function resolveExerciseVideoUrl(state, groupBase, rows = []) {
  for (const r of rows) {
    const direct = sanitizeVideoUrl(r?.videoUrl);
    if (direct) return direct;
  }

  const videos = state?.videos;
  if (!videos || typeof videos !== "object") return "";

  if (videos[groupBase]) {
    const exact = sanitizeVideoUrl(videos[groupBase]);
    if (exact) return exact;
  }

  const targetNorm = normalizeTextKey(groupBase);
  if (!targetNorm) return "";

  for (const [key, url] of Object.entries(videos)) {
    if (normalizeTextKey(key) === targetNorm) {
      const clean = sanitizeVideoUrl(url);
      if (clean) return clean;
    }
  }
  return "";
}
