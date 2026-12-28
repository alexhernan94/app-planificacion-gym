// ============================================================================
// Capa DataProvider desacoplada (Etapa 1: Google Sheets Router v3 / v2 fallback)
// En Etapa 2 basta con sustituir este adaptador por Firebase/Supabase sin tocar la UI.
// ============================================================================

import { appState, ui, saveState, notifyStateChange, dirtyKey } from "./state.js";
import { toPayloadNum, formatNowES } from "./utils.js";

/**
 * Si un entrenador aloja su propia copia en GitHub Pages, puede fijar aquí la URL
 * de su Apps Script Router para que los Magic Links solo necesiten #t=TOKEN.
 * Dejar vacío en el repositorio público genérico.
 */
export const DEFAULT_ROUTER_URL = "";

let autoSyncTimer = null;

export function getEffectiveSyncUrl() {
  return (appState.settings.syncUrl || DEFAULT_ROUTER_URL || "").trim();
}

export function getEffectiveToken() {
  return (appState.settings.syncToken || "").trim();
}

async function postJson(url, payload) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload)
  });
  return res.json();
}

async function getJson(url) {
  const res = await fetch(url);
  return res.json();
}

/**
 * Ping: prueba POST v3 (token en body) y cae a GET v2 si el script aún es v2.
 */
export async function pingBackend() {
  const url = getEffectiveSyncUrl();
  const token = getEffectiveToken();
  if (!url) throw new Error("Configura la URL /exec en Sync o usa un Magic Link");
  if (!navigator.onLine) throw new Error("Sin conexión a internet");

  try {
    const data = await postJson(url, { token, action: "ping" });
    if (data && data.ok) {
      appState.apiVersion = data.version || 3;
      if (data.client) appState.client = { ...appState.client, ...data.client };
      if (data.branding) appState.branding = { ...appState.branding, ...data.branding };
      saveState();
      return data;
    }
    if (data && /no soportada/i.test(data.error || "")) {
      // Fallback a Apps Script v2 (solo soporta ping por GET)
      const v2 = await getJson(`${url}?action=ping&token=${encodeURIComponent(token)}`);
      if (!v2.ok) throw new Error(v2.error || "Token inválido");
      appState.apiVersion = v2.version || 2;
      saveState();
      return v2;
    }
    throw new Error(data?.error || "Error de conexión");
  } catch (err) {
    throw err;
  }
}

/**
 * Descarga estructura y datos completos del cliente desde Sheets (v3 POST o v2 GET fallback).
 */
export async function pullPlanFromBackend() {
  const url = getEffectiveSyncUrl();
  const token = getEffectiveToken();
  if (!url) throw new Error("Configura la URL /exec primero");
  if (!navigator.onLine) throw new Error("Sin conexión a internet");

  ui.isSyncing = true;
  notifyStateChange();

  try {
    let data = await postJson(url, { token, action: "pull" });
    if (data && !data.ok && /no soportada/i.test(data.error || "")) {
      data = await getJson(`${url}?action=pull&token=${encodeURIComponent(token)}`);
    }
    if (!data || !data.ok) throw new Error(data?.error || "Error al descargar plan");

    const firstSheetKey = data.sheetOrder?.[0] || Object.keys(data.sheets || {})[0];
    if ((data.version || 0) < 2 || !Array.isArray(data.sheetOrder) || !data.sheets || Array.isArray(data.sheets[firstSheetKey])) {
      const err = new Error("APPS_SCRIPT_V1");
      err.code = "APPS_SCRIPT_V1";
      throw err;
    }

    const cleanSheets = {};
    data.sheetOrder.forEach((sName) => {
      const sh = data.sheets[sName];
      if (!sh || !Array.isArray(sh.days)) return;
      cleanSheets[sName] = {
        title: sh.title || sName,
        subtitle: sh.subtitle || "",
        days: sh.days.map((d) => ({
          name: String(d.name || "DÍA"),
          note: String(d.note || ""),
          rows: (d.rows || []).map((r) => ({
            row: r.row || null,
            day: String(r.day || d.name || ""),
            exercise: String(r.exercise || ""),
            targetReps: String(r.targetReps || ""),
            rpeRest: String(r.rpeRest || ""),
            kg: r.kg !== "" && r.kg !== null && r.kg !== undefined ? String(r.kg) : "",
            reps: r.reps !== "" && r.reps !== null && r.reps !== undefined ? String(r.reps) : "",
            rpe: r.rpe !== "" && r.rpe !== null && r.rpe !== undefined ? String(r.rpe) : "",
            done: Boolean(r.done),
            note: String(r.note || ""),
            videoUrl: String(r.videoUrl || "").trim()
          }))
        }))
      };
    });

    appState.sheetOrder = data.sheetOrder.filter((s) => Boolean(cleanSheets[s]));
    appState.sheets = cleanSheets;
    appState.videos = data.videos && typeof data.videos === "object" ? data.videos : {};
    appState.sourceMode = "sheets";
    appState.apiVersion = data.version || 2;
    if (data.client) {
      appState.client = { ...appState.client, ...data.client };
    }
    if (data.branding) {
      appState.branding = { ...appState.branding, ...data.branding };
    }
    if (data.checkins && typeof data.checkins === "object") {
      appState.checkins = { ...appState.checkins, ...data.checkins };
    }
    appState.dirtyRows = {};
    appState.dirtyCheckins = {};
    appState.settings.lastPull = formatNowES();

    if (!appState.sheets[ui.week]) ui.week = appState.sheetOrder[0] || "S1";
    if (ui.dayIdx >= (appState.sheets[ui.week]?.days?.length || 1)) ui.dayIdx = 0;

    saveState();
    return {
      weeksCount: appState.sheetOrder.length,
      client: appState.client,
      version: appState.apiVersion
    };
  } finally {
    ui.isSyncing = false;
    notifyStateChange();
  }
}

/**
 * Sube filas y check-ins pendientes. Usa syncBatch (v3, 1 sola petición HTTP) y
 * cae automáticamente a syncRows por pestaña si el backend es v2.
 */
export async function pushPendingToBackend() {
  const url = getEffectiveSyncUrl();
  const token = getEffectiveToken();
  if (!url) return { ok: false, reason: "no_url", message: "Configura la URL de Apps Script en Sync" };
  if (!navigator.onLine) return { ok: false, reason: "offline", message: "Sin cobertura: cambios guardados en cola offline" };
  if (ui.isSyncing) return { ok: false, reason: "busy", message: "Sincronización en curso..." };

  const rowEntries = Object.entries(appState.dirtyRows || {});
  const checkinEntries = Object.entries(appState.dirtyCheckins || {});
  if (rowEntries.length === 0 && checkinEntries.length === 0) {
    return { ok: true, updated: 0, message: "No hay cambios locales pendientes" };
  }

  const bySheet = {};
  rowEntries.forEach(([key, item]) => {
    if (!bySheet[item.sheet]) bySheet[item.sheet] = [];
    bySheet[item.sheet].push({
      key,
      payload: {
        row: item.row || null,
        day: item.day,
        exercise: item.exercise,
        kg: toPayloadNum(item.kg),
        reps: toPayloadNum(item.reps),
        rpe: toPayloadNum(item.rpe),
        done: Boolean(item.done),
        note: item.note || ""
      }
    });
  });

  ui.isSyncing = true;
  notifyStateChange();

  try {
    // 1) Intentar syncBatch v3 en una sola llamada si no sabemos que sea v2
    if (appState.apiVersion !== 2) {
      const batchSheets = {};
      Object.keys(bySheet).forEach((s) => {
        batchSheets[s] = bySheet[s].map((x) => x.payload);
      });
      const checkinsPayload = checkinEntries.map(([, val]) => val);

      const batchRes = await postJson(url, {
        token,
        action: "syncBatch",
        sheets: batchSheets,
        checkins: checkinsPayload
      });

      if (batchRes && batchRes.ok) {
        rowEntries.forEach(([key]) => delete appState.dirtyRows[key]);
        checkinEntries.forEach(([key]) => delete appState.dirtyCheckins[key]);
        appState.apiVersion = batchRes.version || 3;
        appState.settings.lastPush = formatNowES();
        saveState();
        return {
          ok: true,
          updated: Number(batchRes.updated || rowEntries.length),
          message: `Subido a Sheets (${batchRes.updated || rowEntries.length} filas)`
        };
      }

      if (batchRes && !/no soportada/i.test(batchRes.error || "")) {
        throw new Error(batchRes.error || "Error al escribir en Sheets");
      }
      // Si devolvió "Acción no soportada", marcamos como v2 y usamos syncRows por pestaña
      appState.apiVersion = 2;
    }

    // 2) Fallback v2: syncRows pestaña por pestaña
    let totalUpdated = 0;
    let allOk = true;
    let lastError = "";

    for (const sheetName of Object.keys(bySheet)) {
      const group = bySheet[sheetName];
      try {
        const res = await postJson(url, {
          token,
          action: "syncRows",
          sheet: sheetName,
          rows: group.map((x) => x.payload)
        });
        if (!res.ok) throw new Error(res.error || "Error al guardar");
        totalUpdated += Number(res.updated || 0);
        group.forEach(({ key }) => delete appState.dirtyRows[key]);
      } catch (err) {
        allOk = false;
        lastError = `${sheetName}: ${err.message}`;
      }
    }

    // En v2 no existe hoja de checkins remota; los mantenemos en local y limpiamos cola dirtyCheckins si todo subió
    if (allOk) {
      appState.dirtyCheckins = {};
      appState.settings.lastPush = formatNowES();
    }
    saveState();

    if (!allOk) {
      return { ok: false, reason: "partial", message: `Error parcial: ${lastError}` };
    }
    return {
      ok: true,
      updated: totalUpdated,
      message: `Subido a Sheets (${totalUpdated} filas actualizadas)`
    };
  } catch (err) {
    return { ok: false, reason: "error", message: `Error al subir: ${err.message}` };
  } finally {
    ui.isSyncing = false;
    notifyStateChange();
  }
}

export async function pushCurrentDayRows() {
  const sh = appState.sheets[ui.week];
  const dayObj = sh?.days?.[ui.dayIdx];
  if (!dayObj) return { ok: false, message: "No hay sesión activa" };

  dayObj.rows.forEach((r) => {
    const k = dirtyKey(ui.week, dayObj.name, r.exercise);
    appState.dirtyRows[k] = {
      sheet: ui.week,
      day: dayObj.name,
      row: r.row || null,
      exercise: r.exercise,
      kg: r.kg,
      reps: r.reps,
      rpe: r.rpe,
      done: Boolean(r.done),
      note: r.note || ""
    };
  });
  saveState();
  return pushPendingToBackend();
}

/**
 * Auto-sync con debounce de 2,2 s para agrupar ráfagas de clics y evitar carreras.
 */
export function scheduleAutoSync(onDone) {
  if (!appState.settings.autoSync || !getEffectiveSyncUrl()) return;
  if (autoSyncTimer) clearTimeout(autoSyncTimer);
  autoSyncTimer = setTimeout(async () => {
    autoSyncTimer = null;
    if (!navigator.onLine || ui.isSyncing) return;
    const res = await pushPendingToBackend();
    if (typeof onDone === "function") onDone(res);
  }, 2200);
}
