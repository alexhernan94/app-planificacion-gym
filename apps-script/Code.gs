/**
 * ============================================================================
 * App Planificación Gym — Google Apps Script v3.3
 * (Router Multi-Cliente + Menú Entrenador + Adherencia + Vídeos + Marca blanca)
 * ============================================================================
 * Funciona automáticamente en DOS modos:
 *
 * 1) MODO ROUTER MULTI-CLIENTE (Recomendado para entrenadores):
 *    Pestaña "Panel_Clientes" en la hoja maestra con columnas:
 *    A: clientId | B: nombre | C: token | D: sheetId | E: activo | F: bloqueActual
 *    Columnas automáticas de seguimiento (rellenadas solas al sincronizar):
 *    G: ultimoSync | H: ultimaSesion | I: adherenciaSemana | J: estadoLumbar | K: ultimaNota
 *    Columna L: magicLink (fórmula automática).
 *    Bloque de configuración en N2:O6:
 *      URL_APP_WEB, URL_ROUTER_EXEC, PLANTILLA_SHEET_ID, MARCA_ENTRENADOR, COLOR_ACENTO
 *    (Mantiene retrocompatibilidad automática si K1 todavía es "magicLink").
 *
 * 2) MODO DIRECTO (1 hoja personal, reemplazo directo de v2):
 *    Si no existe "Panel_Clientes", valida contra SECRET_TOKEN y usa la hoja activa.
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

// ============================================================================
// 1. CONFIGURACIÓN Y MARCA BLANCA DEL ENTRENADOR (Panel_Clientes)
// ============================================================================

function readCoachConfig(hostSs) {
  const cfg = {
    appUrl: "",
    routerUrl: "",
    templateSheetId: "",
    brandName: "",
    accent: "sky"
  };
  if (!hostSs) return cfg;
  const panel = hostSs.getSheetByName(CLIENTS_SHEET_NAME);
  if (!panel) return cfg;

  const lastRow = Math.max(8, Math.min(20, panel.getLastRow()));
  const lastCol = Math.max(15, panel.getLastColumn());
  const grid = panel.getRange(1, 1, lastRow, lastCol).getValues();

  // Formato nuevo vertical (N2:O8 -> etiqueta en Col N, valor en Col O)
  for (let r = 0; r < grid.length; r++) {
    const label = String(grid[r][13] || "").trim().toUpperCase();
    const val = String(grid[r][14] || "").trim();
    if (!label) continue;
    if (label === "URL_APP_WEB" && val) cfg.appUrl = val;
    else if (label === "URL_ROUTER_EXEC" && val) cfg.routerUrl = val;
    else if (label === "PLANTILLA_SHEET_ID" && val) cfg.templateSheetId = val;
    else if (label === "MARCA_ENTRENADOR" && val) cfg.brandName = val;
    else if (label === "COLOR_ACENTO" && val) cfg.accent = val.toLowerCase();
  }

  // Retrocompatibilidad formato anterior (M1:N2)
  if (!cfg.appUrl && String(grid[0][12] || "").trim().toUpperCase() === "URL_APP_WEB") {
    cfg.appUrl = String((grid[1] && grid[1][12]) || "").trim();
  }
  if (!cfg.routerUrl && String(grid[0][13] || "").trim().toUpperCase() === "URL_ROUTER_EXEC") {
    cfg.routerUrl = String((grid[1] && grid[1][13]) || "").trim();
  }

  return cfg;
}

function getBrandingPayload(hostSs) {
  const cfg = readCoachConfig(hostSs);
  const allowedAccents = ["sky", "emerald", "amber", "rose", "orange"];
  return {
    brandName: cfg.brandName || "",
    accent: allowedAccents.indexOf(cfg.accent) !== -1 ? cfg.accent : "sky"
  };
}

// ============================================================================
// 2. MENÚ AUTOMÁTICO «ENTRENADOR» DENTRO DE GOOGLE SHEETS
// ============================================================================

function onOpen() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss || !ss.getSheetByName(CLIENTS_SHEET_NAME)) return;
    SpreadsheetApp.getUi()
      .createMenu("Entrenador")
      .addItem("+ Nuevo cliente (crear hoja y enlace)", "coachCreateClientDialog")
      .addItem("Ver enlace y QR del cliente seleccionado", "coachShowSelectedClientQr")
      .addSeparator()
      .addItem("Comprobar formato de hojas", "coachValidateAllClientSheets")
      .addToUi();
  } catch (e) {}
}

function generateSecureToken(prefix) {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  let rnd = "";
  for (let i = 0; i < 10; i++) {
    rnd += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  const cleanPrefix = String(prefix || "cli")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 12) || "cli";
  return cleanPrefix + "-" + rnd;
}

function buildClientMagicLinkUrl(cfg, token, clientName) {
  const base = String(cfg.appUrl || "").split("#")[0].split("?")[0];
  if (!base || !token) return "";
  let hash = "t=" + encodeURIComponent(token);
  if (cfg.routerUrl && cfg.routerUrl.indexOf("PEGAR_") === -1) {
    hash += "&u=" + encodeURIComponent(cfg.routerUrl);
  }
  if (clientName) {
    hash += "&c=" + encodeURIComponent(clientName);
  }
  return base + "#" + hash;
}

function showClientLinkModal(clientName, magicLink) {
  const safeName = String(clientName || "Cliente").replace(/[<>&"]/g, "");
  const safeLinkJson = JSON.stringify(String(magicLink || ""));
  const whatsappText = JSON.stringify(
    "¡Hola " + safeName + "! Aquí tienes tu enlace personal para llevar tu rutina en el móvil:\n" +
    magicLink +
    "\nÁbrelo en Chrome (Android) o Safari (iPhone), espera 2 segundos y dale a «Añadir a pantalla de inicio»."
  );

  const html = HtmlService.createHtmlOutput(
    '<!DOCTYPE html><html><head><meta charset="utf-8">' +
    '<style>body{font-family:Arial,sans-serif;padding:14px;color:#0f172a;margin:0;}' +
    'h3{margin:0 0 8px;font-size:16px;}p{font-size:12px;color:#475569;margin:0 0 10px;}' +
    '#qrBox{display:flex;justify-content:center;margin:10px 0;}' +
    'textarea{width:100%;height:74px;font-size:11px;padding:8px;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:8px;}' +
    '.btns{display:flex;gap:8px;margin-top:10px;}' +
    'button{flex:1;padding:10px;border:none;border-radius:8px;font-weight:700;cursor:pointer;font-size:12px;}' +
    '.p{background:#0ea5e9;color:#fff;}.s{background:#10b981;color:#fff;}</style>' +
    '<script src="https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js"></script>' +
    '</head><body>' +
    '<h3>Enlace personal de ' + safeName + '</h3>' +
    '<p>Escanea este código QR desde el móvil del cliente o copia el mensaje para WhatsApp.</p>' +
    '<div id="qrBox"></div>' +
    '<textarea id="linkBox" readonly></textarea>' +
    '<div class="btns">' +
    '<button class="p" onclick="copyText(linkVal, this)">Copiar enlace</button>' +
    '<button class="s" onclick="copyText(waVal, this)">Copiar mensaje WhatsApp</button>' +
    '</div>' +
    '<script>' +
    'var linkVal = ' + safeLinkJson + ';' +
    'var waVal = ' + whatsappText + ';' +
    'document.getElementById("linkBox").value = linkVal;' +
    'try { var qr = qrcode(0, "M"); qr.addData(linkVal); qr.make(); document.getElementById("qrBox").innerHTML = qr.createSvgTag(4, 2); } catch(e) {}' +
    'function copyText(txt, btn){ navigator.clipboard.writeText(txt).then(function(){ var old = btn.textContent; btn.textContent = "¡Copiado!"; setTimeout(function(){ btn.textContent = old; }, 1600); }); }' +
    '</script></body></html>'
  ).setWidth(420).setHeight(430);

  SpreadsheetApp.getUi().showModalDialog(html, "Acceso de " + safeName);
}

function coachCreateClientDialog() {
  const ui = SpreadsheetApp.getUi();
  const hostSs = SpreadsheetApp.getActiveSpreadsheet();
  const panel = hostSs.getSheetByName(CLIENTS_SHEET_NAME);
  if (!panel) {
    ui.alert("No se encontró la pestaña Panel_Clientes.");
    return;
  }

  const cfg = readCoachConfig(hostSs);
  if (!cfg.templateSheetId || cfg.templateSheetId.indexOf("PEGAR_") !== -1) {
    ui.alert(
      "Falta configurar la plantilla",
      "Pega primero el código de tu hoja modelo (Plantilla_Bloque_Fuerza) en la celda O4 (PLANTILLA_SHEET_ID) de Panel_Clientes.",
      ui.ButtonSet.OK
    );
    return;
  }

  const namePrompt = ui.prompt("Nuevo cliente", "Escribe el nombre del cliente (ej. Laura):", ui.ButtonSet.OK_CANCEL);
  if (namePrompt.getSelectedButton() !== ui.Button.OK) return;
  const clientName = namePrompt.getResponseText().trim();
  if (!clientName) {
    ui.alert("El nombre no puede estar vacío.");
    return;
  }

  const blockPrompt = ui.prompt("Bloque inicial", "Nombre del bloque (ej. Bloque Fuerza 8S):", ui.ButtonSet.OK_CANCEL);
  if (blockPrompt.getSelectedButton() !== ui.Button.OK) return;
  const blockName = blockPrompt.getResponseText().trim() || "Bloque Fuerza 8S";

  try {
    const templateFile = DriveApp.getFileById(cfg.templateSheetId);
    const copyName = clientName + " — " + blockName;
    const parents = templateFile.getParents();
    const newFile = parents.hasNext()
      ? templateFile.makeCopy(copyName, parents.next())
      : templateFile.makeCopy(copyName);

    const newSheetId = newFile.getId();
    const token = generateSecureToken(clientName);
    const clientId = token.split("-")[0];

    // Buscar primera fila libre en columnas A..F (a partir de fila 2)
    const colA = panel.getRange(1, 1, Math.max(2, panel.getLastRow() + 1), 3).getValues();
    let targetRow = colA.length;
    for (let i = 1; i < colA.length; i++) {
      const a = String(colA[i][0] || "").trim();
      const c = String(colA[i][2] || "").trim();
      if (!a && !c) {
        targetRow = i + 1;
        break;
      }
    }

    panel.getRange(targetRow, 1, 1, 6).setValues([[clientId, clientName, token, newSheetId, true, blockName]]);

    // Escribir fórmula de Magic Link en la columna L (o K en formato antiguo)
    const isLegacy11 = String(panel.getRange(1, 11).getValue() || "").trim().toLowerCase() === "magiclink";
    const linkCol = isLegacy11 ? 11 : 12;
    const formula = isLegacy11
      ? '=IF(C' + targetRow + '="","",$M$2&"#t="&ENCODEURL(C' + targetRow + ')&"&u="&ENCODEURL($N$2)&"&c="&ENCODEURL(B' + targetRow + '))'
      : '=IF(C' + targetRow + '="","",$O$2&"#t="&ENCODEURL(C' + targetRow + ')&"&u="&ENCODEURL($O$3)&"&c="&ENCODEURL(B' + targetRow + '))';
    panel.getRange(targetRow, linkCol).setFormula(formula);

    const magicLink = buildClientMagicLinkUrl(cfg, token, clientName);
    showClientLinkModal(clientName, magicLink);
  } catch (err) {
    ui.alert("No se pudo crear el cliente", "Detalle: " + String(err), ui.ButtonSet.OK);
  }
}

function coachShowSelectedClientQr() {
  const ui = SpreadsheetApp.getUi();
  const hostSs = SpreadsheetApp.getActiveSpreadsheet();
  const panel = hostSs.getSheetByName(CLIENTS_SHEET_NAME);
  if (!panel) return;

  const row = panel.getActiveRange().getRow();
  if (row < 2) {
    ui.alert("Selecciona primero la fila de un cliente (a partir de la fila 2).");
    return;
  }

  const vals = panel.getRange(row, 1, 1, 12).getValues()[0];
  const clientName = String(vals[1] || "").trim();
  const token = String(vals[2] || "").trim();
  if (!token) {
    ui.alert("La fila seleccionada no tiene clave (token) en la columna C.");
    return;
  }

  const cfg = readCoachConfig(hostSs);
  const link = buildClientMagicLinkUrl(cfg, token, clientName);
  if (!link) {
    ui.alert("Revisa que URL_APP_WEB (celda O2) esté rellenada en Panel_Clientes.");
    return;
  }
  showClientLinkModal(clientName || "Cliente", link);
}

function validateSingleClientSpreadsheet(ss, clientName) {
  const issues = [];
  const weekNames = getWeekSheetNames(ss);
  if (weekNames.length === 0) {
    issues.push(clientName + ": no se encontraron pestañas que empiecen por S + número (ej. S1, S2...).");
    return issues;
  }

  weekNames.forEach(function (wName) {
    const sh = ss.getSheetByName(wName);
    if (!sh) return;
    const values = sh.getDataRange().getValues();
    let currentDay = "";
    const seenDayEx = {};

    for (let i = 2; i < values.length; i++) {
      const rawA = values[i][0];
      const rawB = values[i][1];
      const rawC = values[i][2];
      const colA = String(rawA || "").trim();
      const colB = String(rawB || "").trim();
      const colC = String(rawC || "").trim();
      if (!colA) continue;

      if (isDayHeaderRow(colA, colB, colC)) {
        currentDay = colA;
        continue;
      }
      if (colA.toLowerCase() === "ejercicio") continue;
      if (currentDay && !colB && !colC) continue; // Nota del día

      if (Object.prototype.toString.call(rawB) === "[object Date]") {
        issues.push(clientName + " · " + wName + " fila " + (i + 1) + ": Columna B tiene una fecha en vez de texto (escribe ej. '3–5 reps').");
      }
      if (currentDay) {
        const key = currentDay + "::" + colA;
        if (seenDayEx[key]) {
          issues.push(clientName + " · " + wName + " fila " + (i + 1) + ": serie duplicada exacta en " + currentDay + " ('" + colA + "').");
        }
        seenDayEx[key] = true;
      }
    }
  });
  return issues;
}

function coachValidateAllClientSheets() {
  const ui = SpreadsheetApp.getUi();
  const hostSs = SpreadsheetApp.getActiveSpreadsheet();
  const panel = hostSs.getSheetByName(CLIENTS_SHEET_NAME);
  if (!panel) return;

  const values = panel.getDataRange().getValues();
  let checked = 0;
  const allIssues = [];

  for (let i = 1; i < values.length; i++) {
    const name = String(values[i][1] || values[i][0] || "").trim();
    const sheetId = String(values[i][3] || "").trim();
    const active = values[i][4];
    const isActive = active === true || String(active).toUpperCase() === "TRUE" || String(active) === "1";
    if (!isActive || !sheetId || sheetId.indexOf("PEGAR_") !== -1) continue;

    checked++;
    try {
      const clientSs = SpreadsheetApp.openById(sheetId);
      const found = validateSingleClientSpreadsheet(clientSs, name || ("Fila " + (i + 1)));
      found.forEach(function (msg) { allIssues.push(msg); });
    } catch (err) {
      allIssues.push((name || ("Fila " + (i + 1))) + ": no se pudo abrir la hoja (" + String(err) + ").");
    }
  }

  if (allIssues.length === 0) {
    ui.alert("Formato correcto", "Se revisaron " + checked + " cliente(s) activo(s) y no se encontró ningún error de formato.", ui.ButtonSet.OK);
  } else {
    ui.alert(
      "Avisos de formato (" + allIssues.length + ")",
      allIssues.slice(0, 15).join("\n") + (allIssues.length > 15 ? "\n... y " + (allIssues.length - 15) + " aviso(s) más." : ""),
      ui.ButtonSet.OK
    );
  }
}

// ============================================================================
// 3. RESOLUCIÓN DE CONTEXTO, CHECK-INS, ADHERENCIA Y TELEMETRÍA
// ============================================================================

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
          branding: getBrandingPayload(hostSs),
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
    branding: { brandName: "", accent: "sky" },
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

function computeSheetAdherenceText(sh) {
  if (!sh) return "";
  const lastRow = sh.getLastRow();
  if (lastRow < 4) return "";
  const values = sh.getRange(4, 1, lastRow - 3, 7).getValues();
  let total = 0;
  let done = 0;
  for (let i = 0; i < values.length; i++) {
    const colA = String(values[i][0] || "").trim();
    const colB = String(values[i][1] || "").trim();
    if (!colA || !colB) continue;
    if (/\(opc\.?\)/i.test(colA)) continue;
    total++;
    if (Boolean(values[i][6])) done++;
  }
  if (total === 0) return "";
  const pct = Math.round((done / total) * 100);
  return pct + "% (" + done + "/" + total + ")";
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

function computeLumbarTelemetry(ss) {
  const checkins = readCheckins(ss);
  const keys = Object.keys(checkins);
  if (keys.length === 0) return "";

  const weekOrder = getWeekSheetNames(ss);
  const ordered = keys
    .map(function (k) { return checkins[k]; })
    .filter(function (c) { return Boolean(c && c.lumbar); });

  if (ordered.length === 0) return "";

  ordered.sort(function (a, b) {
    const wa = weekOrder.indexOf(a.week);
    const wb = weekOrder.indexOf(b.week);
    if (wa !== wb) return (wa === -1 ? 999 : wa) - (wb === -1 ? 999 : wb);
    return String(a.updatedAt || "").localeCompare(String(b.updatedAt || ""));
  });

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
 * Actualiza en tiempo real las columnas de seguimiento en Panel_Clientes:
 *  - Formato v3.3 (12 cols): G ultimoSync | H ultimaSesion | I adherenciaSemana | J estadoLumbar | K ultimaNota (L magicLink intacta)
 *  - Formato v3.1 legacy (K1 == "magicLink"): G ultimoSync | H ultimaSesion | I estadoLumbar | J ultimaNota (K magicLink intacta)
 */
function updatePanelTelemetry(ctx, info) {
  if (!ctx || ctx.mode !== "router" || !ctx.panelSheet || !ctx.panelRow) return;

  const panel = ctx.panelSheet;
  const rowIdx = ctx.panelRow;
  const colKHeader = String(panel.getRange(1, 11).getValue() || "").trim().toLowerCase();
  const isLegacyLayout = colKHeader === "magiclink";

  const tz = Session.getScriptTimeZone() || "Europe/Madrid";
  const nowStr = Utilities.formatDate(new Date(), tz, "dd/MM/yyyy HH:mm");
  const computedLumbar = computeLumbarTelemetry(ctx.ss);

  if (isLegacyLayout) {
    const curr = panel.getRange(rowIdx, 7, 1, 4).getValues()[0];
    const nextSession = info && info.lastSession ? info.lastSession : String(curr[1] || "");
    const nextLumbar = computedLumbar || (info && info.lumbar ? formatLumbarLabel(info.lumbar) : String(curr[2] || ""));
    const nextNote = info && info.lastNote ? info.lastNote : String(curr[3] || "");
    panel.getRange(rowIdx, 7, 1, 4).setValues([[nowStr, nextSession, nextLumbar, nextNote]]);
    return;
  }

  const headerRange = panel.getRange(1, 7, 1, 5);
  const headers = headerRange.getValues()[0];
  const defaultHeaders = ["ultimoSync", "ultimaSesion", "adherenciaSemana", "estadoLumbar", "ultimaNota"];
  let headersChanged = false;
  for (let i = 0; i < 5; i++) {
    if (!String(headers[i] || "").trim()) {
      headers[i] = defaultHeaders[i];
      headersChanged = true;
    }
  }
  if (headersChanged) headerRange.setValues([headers]);

  const curr = panel.getRange(rowIdx, 7, 1, 5).getValues()[0];
  const nextSession = info && info.lastSession ? info.lastSession : String(curr[1] || "");
  const nextAdherence = info && info.adherence ? info.adherence : String(curr[2] || "");
  const nextLumbar = computedLumbar || (info && info.lumbar ? formatLumbarLabel(info.lumbar) : String(curr[3] || ""));
  const nextNote = info && info.lastNote ? info.lastNote : String(curr[4] || "");

  panel.getRange(rowIdx, 7, 1, 5).setValues([[nowStr, nextSession, nextAdherence, nextLumbar, nextNote]]);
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

// ============================================================================
// 4. ENDPOINTS WEB APP (doGet / doPost)
// ============================================================================

function handlePull(ctx) {
  const ss = ctx.ss;
  const sheetOrder = getWeekSheetNames(ss);
  const sheets = {};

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
    branding: ctx.branding,
    sheetOrder: sheetOrder,
    sheets: sheets,
    videos: videos,
    checkins: readCheckins(ss)
  });
}

function syncSheetRows(sh, incomingRows) {
  if (!Array.isArray(incomingRows) || incomingRows.length === 0) {
    return { updated: 0, notFound: [] };
  }

  const lastRow = sh.getLastRow();
  if (lastRow < 3) return { updated: 0, notFound: incomingRows.map(function (r) { return r.exercise; }) };

  const hasNotesIncoming = incomingRows.some(function (r) { return r.note && String(r.note).trim() !== ""; });
  const numCols = Math.max(7, sh.getLastColumn(), hasNotesIncoming ? 8 : 7);
  const fullValues = sh.getRange(1, 1, lastRow, numCols).getValues();
  const writeColsCount = hasNotesIncoming || numCols >= 8 ? 5 : 4; // D..G o D..H (nunca toca Col I Video)
  const existingFormulas = sh.getRange(1, 4, lastRow, writeColsCount).getFormulas();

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

  const outBlock = [];
  for (let i = 0; i < lastRow; i++) {
    const rowOut = [];
    for (let c = 0; c < writeColsCount; c++) {
      rowOut.push(existingFormulas[i][c] ? existingFormulas[i][c] : fullValues[i][3 + c]);
    }
    outBlock.push(rowOut);
  }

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
      branding: ctx.branding,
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
        branding: ctx.branding,
        sheets: getWeekSheetNames(ctx.ss)
      });
    }

    if (action === "pull") {
      return handlePull(ctx);
    }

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
          adherence: computeSheetAdherenceText(sh),
          lastNote: extractLastNoteFromRows(rowsArr)
        });

        return jsonOut({ ok: true, version: API_VERSION, updated: res.updated, notFound: res.notFound });
      }

      if (action === "syncBatch") {
        const sheetsPayload = payload.sheets || {};
        const checkinsPayload = payload.checkins || [];
        let totalUpdated = 0;
        let lastSession = "";
        let lastAdherence = "";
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
            lastAdherence = computeSheetAdherenceText(sh);
            const foundNote = extractLastNoteFromRows(rowsArr);
            if (foundNote) lastNote = foundNote;
          }
        });

        const checkinsSaved = writeCheckins(ctx.ss, checkinsPayload);
        if (!lastSession && checkinsPayload.length > 0) {
          const lc = checkinsPayload[checkinsPayload.length - 1];
          if (lc.week && lc.day) {
            lastSession = lc.week + " — " + lc.day;
            const shCheck = ctx.ss.getSheetByName(lc.week);
            if (shCheck) lastAdherence = computeSheetAdherenceText(shCheck);
          }
        }

        updatePanelTelemetry(ctx, {
          lastSession: lastSession,
          adherence: lastAdherence,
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
