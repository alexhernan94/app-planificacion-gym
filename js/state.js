import { buildDefaultPlan } from "./defaultPlan.js";
import { ALL_PLATES } from "./metrics.js";

export const STORAGE_KEY = "bloque_fuerza_8s_v3";
const LEGACY_STORAGE_KEY = "bloque_fuerza_8s_v2";

const listeners = new Set();

function hydrateState(parsed) {
  const base = buildDefaultPlan();
  if (!parsed || !Array.isArray(parsed.sheetOrder) || !parsed.sheets) {
    return base;
  }

  // Asegurar campos note y videoUrl en filas antiguas migradas
  Object.values(parsed.sheets).forEach((sh) => {
    (sh?.days || []).forEach((d) => {
      (d.rows || []).forEach((r) => {
        if (r.note === undefined) r.note = "";
        if (r.videoUrl === undefined) r.videoUrl = "";
      });
    });
  });

  return {
    ...base,
    ...parsed,
    schemaVersion: 3,
    client: { ...base.client, ...(parsed.client || {}) },
    branding: { ...base.branding, ...(parsed.branding || {}) },
    videos: parsed.videos && typeof parsed.videos === "object" ? parsed.videos : {},
    dirtyRows: parsed.dirtyRows || {},
    dirtyCheckins: parsed.dirtyCheckins || {},
    checkins: parsed.checkins || {},
    settings: {
      ...base.settings,
      ...(parsed.settings || {}),
      availablePlates: Array.isArray(parsed.settings?.availablePlates) && parsed.settings.availablePlates.length
        ? parsed.settings.availablePlates
        : [...ALL_PLATES]
    }
  };
}

export function loadInitialState() {
  try {
    const rawV3 = localStorage.getItem(STORAGE_KEY);
    if (rawV3) return hydrateState(JSON.parse(rawV3));

    // Migración transparente desde v2 si el usuario ya tenía datos/configuración
    const rawV2 = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (rawV2) {
      const migrated = hydrateState(JSON.parse(rawV2));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    }
  } catch (e) {
    // fallback limpio
  }
  return buildDefaultPlan();
}

export let appState = loadInitialState();

export const ui = {
  tab: "entreno",
  week: appState.sheetOrder[0] || "S1",
  dayIdx: 0,
  noteOpen: false,
  collapsedCards: {},    // { "S1::PIERNA::Low Bar Squat": true }
  progressBasicKey: "",
  progressChartMode: "tonnage", // "tonnage" | "adherence"
  selectedChartIdx: null,
  plateMode: "bar",      // "bar" | "side"
  plateWeight: "130",
  rmKg: "130",
  rmReps: "3",
  rmRpe: "7",
  advancedSyncOpen: false,
  isSyncing: false
};

export function replaceAppState(nextState) {
  appState = hydrateState(nextState);
  if (!appState.sheets[ui.week]) ui.week = appState.sheetOrder[0] || "S1";
  if (ui.dayIdx >= (appState.sheets[ui.week]?.days?.length || 1)) ui.dayIdx = 0;
  saveState();
}

export function onStateChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notifyStateChange() {
  listeners.forEach((fn) => {
    try { fn(); } catch (e) {}
  });
}

export function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
  } catch (e) {
    console.error("Error guardando localStorage:", e);
  }
  notifyStateChange();
}

export function dirtyKey(sheet, day, exercise) {
  return `${sheet}::${day}::${exercise}`;
}

export function getDirtyCount() {
  return Object.keys(appState.dirtyRows || {}).length + Object.keys(appState.dirtyCheckins || {}).length;
}

export function markRowDirty(sheetName, dayName, row) {
  const k = dirtyKey(sheetName, dayName, row.exercise);
  appState.dirtyRows[k] = {
    sheet: sheetName,
    day: dayName,
    row: row.row || null,
    exercise: row.exercise,
    kg: row.kg,
    reps: row.reps,
    rpe: row.rpe,
    done: Boolean(row.done),
    note: row.note || ""
  };
}

export function setSessionCheckin(weekName, dayName, patch) {
  const key = `${weekName}::${dayName}`;
  const prev = appState.checkins[key] || { lumbar: "", note: "" };
  const next = {
    ...prev,
    ...patch,
    week: weekName,
    day: dayName,
    updatedAt: new Date().toISOString()
  };
  appState.checkins[key] = next;
  appState.dirtyCheckins[key] = next;
  saveState();
  return next;
}

export function getCurrentSheet() {
  return appState.sheets[ui.week] || null;
}

export function getCurrentDay() {
  const sh = getCurrentSheet();
  if (!sh || !Array.isArray(sh.days) || sh.days.length === 0) return null;
  if (ui.dayIdx >= sh.days.length) ui.dayIdx = 0;
  return sh.days[ui.dayIdx];
}
