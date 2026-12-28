/**
 * ============================================================================
 * App Planificación Gym — Google Apps Script v3.1 (Router Multi-Cliente + Telemetría)
 * ============================================================================
 * Funciona automáticamente en DOS modos:
 *
 * 1) MODO ROUTER MULTI-CLIENTE (Recomendado para entrenadores):
 *    Crea una pestaña llamada "Panel_Clientes" en la hoja maestra con columnas:
 *    A: clientId | B: nombre | C: token | D: sheetId | E: activo | F: bloqueActual
 *    Y columnas automáticas de telemetría (rellenadas solas por este script):
 *    G: ultimoSync | H: ultimaSesion | I: estadoLumbar | J: ultimaNota
 *    (Columna K libre para la fórmula de Magic Link).
 *
 * 2) MODO DIRECTO (1 hoja personal, reemplazo directo de v2):
 *    Si no existe "Panel_Clientes", valida contra SECRET_TOKEN y usa la hoja activa.
 *
 * Mejoras v3.1:
 *  - Soporta POST para ping, pull, syncRows y syncBatch (el token ya no viaja en la URL).
 *  - Mantiene doGet para retrocompatibilidad con clientes antiguos.
 *  - Clave compuesta "día::ejercicio" para evitar colisiones (ej. Leg Curls en S8_Descarga).
 *  - Escritura en bloque (1 solo setValues por pestaña) + LockService para concurrencia.
 *  - Soporte opcional de Columna H (Nota del cliente) y pestaña "Checkins" (estado lumbar).
 *  - Telemetría automática en Panel_Clientes (último sync, última sesión, alerta lumbar y última nota).
 */

const SECRET_TOKEN = "CAMBIAR_CLAVE_SECRETA";
const CLIENTS_SHEET_NAME = "Panel_Clientes";
const CHECKINS_SHEET_NAME = "Checkins";
const VIDEOS_SHEET_NAME = "Videos";
const IGNORE_SHEETS = ["Resumen", CLIENTS_SHEET_NAME, CHECKINS_SHEET_NAME, VIDEOS_SHEET_NAME];
const API_VERSION = 3;

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function isDayHeaderRow(colA, colB, colC) {
  return (
    !colB &&
    !colC &&
    /^[A-ZÁÉÍÓÚÑ0-9\s()\/-]+$/.test(colA) &&
    colA === colA.toUpperCase() &&
    colA.length <= 35 &&
    colA !== "EJERCICIO"
  );
}

/**
 * Resuelve el Spreadsheet destino según el token recibido.
 * Si existe Panel_Clientes, enruta al Spreadsheet del cliente correspondiente.
 */
function resolveTargetContext(token) {
  const cleanToken = String(token || "").trim();
  if (!cleanToken) return { ok: false, error: "Token vacío" };

  const hostSs = SpreadsheetApp.getActiveSpreadsheet();
  const panel = hostSs.getSheetByName(CLIENTS_SHEET_NAME);

  // Modo Router Multi-Cliente
  if (panel) {
    const values = panel.getDataRange().getValues();
    for (let i = 1; i < values.length; i++) {
      const rowClientId = String(values[i][0] || "").trim();
      const rowName = String(values[i][1] || "").trim();
      const rowToken = String(values[i][2] || "").trim();
      const rowSheetId = String(values[i][3] || "").trim();
      const rowActive = values[i][4];
      const rowBlock = String(values[i][5] || "").trim();

      if (rowToken && rowToken === cleanToken) {
        const isActive = rowActive === true || String(rowActive).toUpperCase() === "TRUE" || String(rowActive) === "1";
        if (!isActive) {
          return { ok: false, error: "Acceso desactivado por tu entrenador" };
        }
        if (!rowSheetId) {
          return { ok: false, error: "Falta sheetId en Panel_Clientes" };
        }
        const clientSs = SpreadsheetApp.openById(rowSheetId);
        return {
          ok: true,
          mode: "router",
          hostSs: hostSs,
          ss: clientSs,
          panelSheet: panel,
          panelRow: i + 1,
          client: {
            id: rowClientId || ("cli_" + i),
            name: rowName || "Cliente",
            block: rowBlock || clientSs.getName()
          }
        };
      }
    }
    return { ok: false, error: "Token inválido" };
  }

  // Modo Directo (1 hoja personal)
  if (cleanToken !== SECRET_TOKEN) {
    return { ok: false, error: "Token inválido" };
  }
  return {
    ok: true,
    mode: "direct",
    hostSs: hostSs,
    ss: hostSs,
    panelSheet: null,
    panelRow: null,
    client: {
      id: "direct",
      name: "",
      block: hostSs.getName()
    }
  };
}

function getWeekSheetNames(ss) {
  return ss.getSheets()
    .map(function (sh) { return sh.getName(); })
    .filter(function (name) {
      return IGNORE_SHEETS.indexOf(name) === -1 && /^S\d+/i.test(name);
    });
}

function readCheckins(ss) {
  const sh = ss.getSheetByName(CHECKINS_SHEET_NAME);
  if (!sh) return {};
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return {};
  const values = sh.getRange(2, 1, lastRow - 1, 6).getValues();
  const out = {};
  for (let i = 0; i < values.length; i++) {
    const key = String(values[i][0] || "").trim();
    if (!key) continue;
    out[key] = {
      week: String(values[i][1] || "").trim(),
      day: String(values[i][2] || "").trim(),
      lumbar: String(values[i][3] || "").trim(),
      note: String(values[i][4] || "").trim(),
      updatedAt: String(values[i][5] || "").trim()
    };
  }
  return out;
}

function writeCheckins(ss, checkinsList) {
  if (!Array.isArray(checkinsList) || checkinsList.length === 0) return 0;

  let sh = ss.getSheetByName(CHECKINS_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(CHECKINS_SHEET_NAME);
    sh.getRange(1, 1, 1, 6).setValues([["Clave", "Semana", "Día", "EstadoLumbar", "Nota", "Actualizado"]]);
  }

  const lastRow = sh.getLastRow();
  const existing = lastRow >= 2 ? sh.getRange(2, 1, lastRow - 1, 6).getValues() : [];
  const indexByKey = {};
  for (let i = 0; i < existing.length; i++) {
    const k = String(existing[i][0] || "").trim();
    if (k) indexByKey[k] = i;
  }

  let saved = 0;
  checkinsList.forEach(function (c) {
    const week = String(c.week || "").trim();
    const day = String(c.day || "").trim();
    if (!week || !day) return;
    const key = week + "::" + day;
    const rowArr = [key, week, day, String(c.lumbar || ""), String(c.note || ""), String(c.updatedAt || new Date().toISOString())];
    if (indexByKey[key] !== undefined) {
      existing[indexByKey[key]] = rowArr;
    } else {
      indexByKey[key] = existing.length;
      existing.push(rowArr);
    }
    saved++;
  });

  if (existing.length > 0) {
    sh.getRange(2, 1, existing.length, 6).setValues(existing);
  }
  return saved;
}

function formatLumbarLabel(code) {
  if (code === "ok") return "Bien";
  if (code === "mild") return "Fatiga leve";
  if (code === "pain") return "Molestia lumbar";
  return "";
}

/**
 * Calcula el resumen lumbar desde la pestaña Checkins del cliente.
 * Si detecta 2 o más sesiones seguidas de PIERNA/PULL con molestia lumbar, emite ALERTA.
 */
function computeLumbarTelemetry(ss) {
  const checkins = readCheckins(ss);
  const keys = Object.keys(checkins);
  if (keys.length === 0) return "";

  const weekOrder = getWeekSheetNames(ss);
  const ordered = keys
    .map(function (k) { return checkins[k]; })
    .filter(function (c) { return Boolean(c && c.lumbar); });

  if (ordered.length === 0) return "";

  // Ordenar por semana del plan y fecha de actualización
  ordered.sort(function (a, b) {
    const wa = weekOrder.indexOf(a.week);
    const wb = weekOrder.indexOf(b.week);
    if (wa !== wb) return (wa === -1 ? 999 : wa) - (wb === -1 ? 999 : wb);
    return String(a.updatedAt || "").localeCompare(String(b.updatedAt || ""));
  });

  // Calcular racha de molestia lumbar en sesiones PIERNA / PULL (excluyendo descarga)
  const lowerSessions = ordered.filter(function (c) {
    return !/descarga/i.test(c.week) && /(PIERNA|PULL)/i.test(c.day);
  });

  let painStreak = 0;
  for (let i = lowerSessions.length - 1; i >= 0; i--) {
    if (lowerSessions[i].lumbar === "pain") painStreak++;
    else break;
  }

  if (painStreak >= 2) {
    return "ALERTA: Molestia lumbar (" + painStreak + " seguidas)";
  }

  const latest = ordered[ordered.length - 1];
  return formatLumbarLabel(latest.lumbar);
}

/**
 * Actualiza en tiempo real las columnas G:J de la fila del cliente en Panel_Clientes:
 *   G: ultimoSync | H: ultimaSesion | I: estadoLumbar | J: ultimaNota
 * No modifica nunca la columna K (reservada para la fórmula de Magic Link).
 */
function updatePanelTelemetry(ctx, info) {
  if (!ctx || ctx.mode !== "router" || !ctx.panelSheet || !ctx.panelRow) return;

  const panel = ctx.panelSheet;
  const rowIdx = ctx.panelRow;

  // Asegurar encabezados G1:J1 si están vacíos
  const headerRange = panel.getRange(1, 7, 1, 4);
  const headers = headerRange.getValues()[0];
  const defaultHeaders = ["ultimoSync", "ultimaSesion", "estadoLumbar", "ultimaNota"];
  let headersChanged = false;
  for (let i = 0; i < 4; i++) {
    if (!String(headers[i] || "").trim()) {
      headers[i] = defaultHeaders[i];
      headersChanged = true;
    }
  }
  if (headersChanged) {
    headerRange.setValues([headers]);
  }

  // Leer valores actuales para no borrar datos previos si este sync no trae nota o check-in nuevo
  const curr = panel.getRange(rowIdx, 7, 1, 4).getValues()[0];
  const tz = Session.getScriptTimeZone() || "Europe/Madrid";
  const nowStr = Utilities.formatDate(new Date(), tz, "dd/MM/yyyy HH:mm");

  const nextSession = info && info.lastSession ? info.lastSession : String(curr[1] || "");
  const computedLumbar = computeLumbarTelemetry(ctx.ss);
  const nextLumbar = computedLumbar || (info && info.lumbar ? formatLumbarLabel(info.lumbar) : String(curr[2] || ""));
  const nextNote = info && info.lastNote ? info.lastNote : String(curr[3] || "");

  panel.getRange(rowIdx, 7, 1, 4).setValues([[nowStr, nextSession, nextLumbar, nextNote]]);
}

function extractLastNoteFromRows(rows) {
  if (!Array.isArray(rows)) return "";
  for (let i = rows.length - 1; i >= 0; i--) {
    const n = String((rows[i] && rows[i].note) || "").trim();
    if (n) {
      const ex = String((rows[i] && rows[i].exercise) || "").split(" — ")[0].trim();
      return ex ? (ex + ": " + n) : n;
    }
  }
  return "";
}

function readVideosMap(ss) {
  if (!ss) return {};
  const sh = ss.getSheetByName(VIDEOS_SHEET_NAME);
  if (!sh) return {};
  const lastRow = sh.getLastRow();
  if (lastRow < 1) return {};
  const values = sh.getRange(1, 1, lastRow, 2).getValues();
  const map = {};
  for (let i = 0; i < values.length; i++) {
    const ex = String(values[i][0] || "").trim();
    const url = String(values[i][1] || "").trim();
    if (!ex || !url) continue;
    if (i === 0 && /^ejercicio$/i.test(ex)) continue;
    if (!/^https?:\/\//i.test(url)) continue;
    map[ex] = url;
  }
  return map;
}

function handlePull(ctx) {
  const ss = ctx.ss;
  const sheetOrder = getWeekSheetNames(ss);
  const sheets = {};

  // Biblioteca de vídeos: primero pestaña "Videos" de la hoja maestra (compartida),
  // luego sobrescrita por la pestaña "Videos" propia del cliente si existe.
  const videos = {};
  if (ctx.mode === "router" && ctx.hostSs && ctx.hostSs !== ss) {
    const masterVideos = readVideosMap(ctx.hostSs);
    Object.keys(masterVideos).forEach(function (k) { videos[k] = masterVideos[k]; });
  }
  const clientVideos = readVideosMap(ss);
  Object.keys(clientVideos).forEach(function (k) { videos[k] = clientVideos[k]; });

  sheetOrder.forEach(function (name) {
    const sh = ss.getSheetByName(name);
    if (!sh) return;
    const values = sh.getDataRange().getValues();
    const title = String((values[0] && values[0][0]) || name).trim();
    const subtitle = String((values[1] && values[1][0]) || "").trim();
    const days = [];
    let currentDay = null;

    for (let i = 2; i < values.length; i++) {
      const colA = String(values[i][0] || "").trim();
      const colB = String(values[i][1] || "").trim();
      const colC = String(values[i][2] || "").trim();
      if (!colA) continue;

      if (isDayHeaderRow(colA, colB, colC)) {
        currentDay = { name: colA, note: "", rows: [] };
        days.push(currentDay);
        continue;
      }
      if (colA.toLowerCase() === "ejercicio") continue;

      if (currentDay && !colB && !colC && currentDay.rows.length === 0) {
        currentDay.note = currentDay.note ? (currentDay.note + " " + colA) : colA;
        continue;
      }

      if (currentDay) {
        currentDay.rows.push({
          row: i + 1,
          day: currentDay.name,
          exercise: colA,
          targetReps: colB,
          rpeRest: colC,
          kg: values[i][3] !== undefined ? values[i][3] : "",
          reps: values[i][4] !== undefined ? values[i][4] : "",
          rpe: values[i][5] !== undefined ? values[i][5] : "",
          done: Boolean(values[i][6]),
          note: values[i][7] !== undefined ? String(values[i][7] || "").trim() : "",
          videoUrl: values[i][8] !== undefined ? String(values[i][8] || "").trim() : ""
        });
      }
    }
    sheets[name] = { title: title, subtitle: subtitle, days: days };
  });

  return jsonOut({
    ok: true,
    version: API_VERSION,
    mode: ctx.mode,
    client: ctx.client,
    sheetOrder: sheetOrder,
    sheets: sheets,
    videos: videos,
    checkins: readCheckins(ss)
  });
}

/**
 * Aplica actualizaciones en lote sobre una pestaña usando clave compuesta "día::ejercicio"
 * y un único setValues() para máxima velocidad y preservación de fórmulas.
 */
function syncSheetRows(sh, incomingRows) {
  if (!Array.isArray(incomingRows) || incomingRows.length === 0) {
    return { updated: 0, notFound: [] };
  }

  const lastRow = sh.getLastRow();
  if (lastRow < 3) return { updated: 0, notFound: incomingRows.map(function (r) { return r.exercise; }) };

  const hasNotesIncoming = incomingRows.some(function (r) { return r.note && String(r.note).trim() !== ""; });
  const numCols = Math.max(7, sh.getLastColumn(), hasNotesIncoming ? 8 : 7);
  const fullValues = sh.getRange(1, 1, lastRow, numCols).getValues();
  const writeColsCount = hasNotesIncoming || numCols >= 8 ? 5 : 4; // D..G o D..H
  const existingFormulas = sh.getRange(1, 4, lastRow, writeColsCount).getFormulas();

  // Construir mapa día::ejercicio + contador de nombres únicos
  const dayExMap = {};
  const uniqueExMap = {};
  const exCounts = {};
  let currentDay = "";

  for (let i = 2; i < fullValues.length; i++) {
    const colA = String(fullValues[i][0] || "").trim();
    const colB = String(fullValues[i][1] || "").trim();
    const colC = String(fullValues[i][2] || "").trim();
    if (!colA) continue;

    if (isDayHeaderRow(colA, colB, colC)) {
      currentDay = colA;
      continue;
    }
    if (colA.toLowerCase() === "ejercicio") continue;

    if (currentDay) {
      dayExMap[currentDay + "::" + colA] = i + 1;
    }
    exCounts[colA] = (exCounts[colA] || 0) + 1;
    uniqueExMap[colA] = i + 1;
  }

  // Preparar matriz de salida D..G (o D..H) preservando valores/fórmulas intactas
  const outBlock = [];
  for (let i = 0; i < lastRow; i++) {
    const rowOut = [];
    for (let c = 0; c < writeColsCount; c++) {
      rowOut.push(existingFormulas[i][c] ? existingFormulas[i][c] : fullValues[i][3 + c]);
    }
    outBlock.push(rowOut);
  }

  // Si escribimos columna H (Nota) por primera vez y la fila 3 es cabecera, etiquetar H3
  if (writeColsCount === 5 && String(fullValues[2][0] || "").trim().toLowerCase() === "ejercicio" && !outBlock[2][4]) {
    outBlock[2][4] = "Nota cliente";
  }

  let updated = 0;
  let minTouched = lastRow;
  let maxTouched = -1;
  const notFound = [];

  incomingRows.forEach(function (r) {
    const exName = String(r.exercise || "").trim();
    const dayName = String(r.day || "").trim();
    let targetRow = null;

    if (r.row && r.row >= 4 && r.row <= lastRow && String(fullValues[r.row - 1][0] || "").trim() === exName) {
      targetRow = r.row;
    } else if (dayName && dayExMap[dayName + "::" + exName]) {
      targetRow = dayExMap[dayName + "::" + exName];
    } else if (exCounts[exName] === 1 && uniqueExMap[exName]) {
      targetRow = uniqueExMap[exName];
    }

    if (targetRow) {
      const idx = targetRow - 1;
      outBlock[idx][0] = r.kg === "" || r.kg === null || r.kg === undefined ? "" : r.kg;
      outBlock[idx][1] = r.reps === "" || r.reps === null || r.reps === undefined ? "" : r.reps;
      outBlock[idx][2] = r.rpe === "" || r.rpe === null || r.rpe === undefined ? "" : r.rpe;
      outBlock[idx][3] = Boolean(r.done);
      if (writeColsCount === 5 && r.note !== undefined) {
        outBlock[idx][4] = String(r.note || "");
      }
      if (idx < minTouched) minTouched = idx;
      if (idx > maxTouched) maxTouched = idx;
      updated++;
    } else {
      notFound.push(exName);
    }
  });

  if (updated > 0) {
    // Incluir cabecera H3 si se acaba de etiquetar
    if (writeColsCount === 5 && outBlock[2][4] === "Nota cliente" && !fullValues[2][7]) {
      sh.getRange(3, 8).setValue("Nota cliente");
    }
    const slice = outBlock.slice(minTouched, maxTouched + 1);
    sh.getRange(minTouched + 1, 4, slice.length, writeColsCount).setValues(slice);
  }

  return { updated: updated, notFound: notFound };
}

function doGet(e) {
  const token = (e && e.parameter && e.parameter.token) || "";
  const ctx = resolveTargetContext(token);
  if (!ctx.ok) return jsonOut(ctx);

  const action = (e && e.parameter && e.parameter.action) || "ping";
  if (action === "ping") {
    return jsonOut({
      ok: true,
      status: "connected",
      version: API_VERSION,
      mode: ctx.mode,
      client: ctx.client,
      sheets: getWeekSheetNames(ctx.ss)
    });
  }
  if (action === "pull") {
    return handlePull(ctx);
  }
  return jsonOut({ ok: false, error: "Acción no soportada" });
}

function doPost(e) {
  try {
    const payload = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    const ctx = resolveTargetContext(payload.token);
    if (!ctx.ok) return jsonOut(ctx);

    const action = payload.action || "";
    if (action === "ping") {
      return jsonOut({
        ok: true,
        status: "connected",
        version: API_VERSION,
        mode: ctx.mode,
        client: ctx.client,
        sheets: getWeekSheetNames(ctx.ss)
      });
    }

    if (action === "pull") {
      return handlePull(ctx);
    }

    // Operaciones de escritura protegidas con LockService para evitar condiciones de carrera
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      if (action === "syncRows") {
        const sh = ctx.ss.getSheetByName(payload.sheet);
        if (!sh) return jsonOut({ ok: false, error: "No existe la pestaña " + payload.sheet });
        const rowsArr = payload.rows || [];
        const res = syncSheetRows(sh, rowsArr);

        const lastDay = rowsArr.length > 0 && rowsArr[rowsArr.length - 1].day ? rowsArr[rowsArr.length - 1].day : "";
        const lastSession = lastDay ? (payload.sheet + " — " + lastDay) : String(payload.sheet || "");
        updatePanelTelemetry(ctx, {
          lastSession: lastSession,
          lastNote: extractLastNoteFromRows(rowsArr)
        });

        return jsonOut({ ok: true, version: API_VERSION, updated: res.updated, notFound: res.notFound });
      }

      if (action === "syncBatch") {
        const sheetsPayload = payload.sheets || {};
        const checkinsPayload = payload.checkins || [];
        let totalUpdated = 0;
        let lastSession = "";
        let lastNote = "";
        const allNotFound = [];

        Object.keys(sheetsPayload).forEach(function (sheetName) {
          const sh = ctx.ss.getSheetByName(sheetName);
          if (!sh) {
            allNotFound.push(sheetName + " (pestaña inexistente)");
            return;
          }
          const rowsArr = sheetsPayload[sheetName] || [];
          const res = syncSheetRows(sh, rowsArr);
          totalUpdated += res.updated;
          res.notFound.forEach(function (nf) { allNotFound.push(sheetName + ": " + nf); });

          if (rowsArr.length > 0) {
            const d = rowsArr[rowsArr.length - 1].day || "";
            lastSession = d ? (sheetName + " — " + d) : sheetName;
            const foundNote = extractLastNoteFromRows(rowsArr);
            if (foundNote) lastNote = foundNote;
          }
        });

        const checkinsSaved = writeCheckins(ctx.ss, checkinsPayload);
        if (!lastSession && checkinsPayload.length > 0) {
          const lc = checkinsPayload[checkinsPayload.length - 1];
          if (lc.week && lc.day) lastSession = lc.week + " — " + lc.day;
        }

        updatePanelTelemetry(ctx, {
          lastSession: lastSession,
          lastNote: lastNote,
          lumbar: checkinsPayload.length > 0 ? checkinsPayload[checkinsPayload.length - 1].lumbar : ""
        });

        return jsonOut({
          ok: true,
          version: API_VERSION,
          updated: totalUpdated,
          checkinsSaved: checkinsSaved,
          notFound: allNotFound
        });
      }

      return jsonOut({ ok: false, error: "Acción no soportada" });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}
