import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

class MockRange {
  constructor(sheet, row, col, numRows, numCols) {
    this.sheet = sheet;
    this.row = row;
    this.col = col;
    this.numRows = numRows;
    this.numCols = numCols;
  }
  getValue() {
    return this.getValues()[0][0];
  }
  getValues() {
    const out = [];
    for (let r = 0; r < this.numRows; r++) {
      const rowData = this.sheet.grid[this.row - 1 + r] || [];
      const line = [];
      for (let c = 0; c < this.numCols; c++) {
        line.push(rowData[this.col - 1 + c] !== undefined ? rowData[this.col - 1 + c] : "");
      }
      out.push(line);
    }
    return out;
  }
  getFormulas() {
    const out = [];
    for (let r = 0; r < this.numRows; r++) {
      const rowData = this.sheet.formulas[this.row - 1 + r] || [];
      const line = [];
      for (let c = 0; c < this.numCols; c++) {
        line.push(rowData[this.col - 1 + c] || "");
      }
      out.push(line);
    }
    return out;
  }
  setValues(matrix) {
    for (let r = 0; r < matrix.length; r++) {
      const targetR = this.row - 1 + r;
      if (!this.sheet.grid[targetR]) this.sheet.grid[targetR] = [];
      for (let c = 0; c < matrix[r].length; c++) {
        this.sheet.grid[targetR][this.col - 1 + c] = matrix[r][c];
      }
    }
  }
  setValue(val) {
    this.setValues([[val]]);
  }
}

class MockSheet {
  constructor(name, grid = [], formulas = []) {
    this.name = name;
    this.grid = grid.map((r) => [...r]);
    this.formulas = formulas.map((r) => [...r]);
  }
  getName() { return this.name; }
  getLastRow() { return this.grid.length; }
  getLastColumn() {
    return this.grid.reduce((m, r) => Math.max(m, r.length), 0);
  }
  getDataRange() {
    return new MockRange(this, 1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn()));
  }
  getRange(row, col, numRows = 1, numCols = 1) {
    return new MockRange(this, row, col, numRows, numCols);
  }
}

class MockSpreadsheet {
  constructor(name, sheets = []) {
    this.name = name;
    this.sheets = sheets;
  }
  getName() { return this.name; }
  getSheets() { return this.sheets; }
  getSheetByName(name) {
    return this.sheets.find((s) => s.getName() === name) || null;
  }
  insertSheet(name) {
    const sh = new MockSheet(name, []);
    this.sheets.push(sh);
    return sh;
  }
}

function loadAppsScript({ activeSs, byId = {} }) {
  const code = fs.readFileSync(new URL("../apps-script/Code.gs", import.meta.url), "utf8");
  const sandbox = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => activeSs,
      openById: (id) => {
        if (!byId[id]) throw new Error("Spreadsheet not found: " + id);
        return byId[id];
      }
    },
    ContentService: {
      MimeType: { JSON: "application/json" },
      createTextOutput: (text) => ({
        text,
        setMimeType() { return this; }
      })
    },
    LockService: {
      getScriptLock: () => ({
        waitLock() {},
        releaseLock() {}
      })
    },
    Session: {
      getScriptTimeZone: () => "Europe/Madrid"
    },
    Utilities: {
      formatDate: () => "28/12/2026 19:15"
    }
  };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return sandbox;
}

function post(gs, payload) {
  const out = gs.doPost({ postData: { contents: JSON.stringify(payload) } });
  return JSON.parse(out.text);
}

test("Router mode resolves active client, blocks inactive client, and writes telemetry to Panel_Clientes", () => {
  const s1 = new MockSheet("S1", [
    ["SEMANA 1"],
    ["Subtitulo"],
    ["Ejercicio", "Obj Reps", "RPE y Descanso", "Kg", "Reps", "RPE", "Hecho"],
    ["PIERNA", "", ""],
    ["Nota del día", "", ""],
    ["Low Bar Squat — Top set", "3–5 reps", "RPE 7,5–8,5, 3–4'", "", "", "", false]
  ]);

  const s8 = new MockSheet("S8_Descarga", [
    ["SEMANA 8 — DESCARGA"],
    ["Descarga"],
    ["Ejercicio", "Obj Reps", "RPE y Descanso", "Kg", "Reps", "RPE", "Hecho"],
    ["PIERNA (DESCARGA)", "", ""],
    ["Leg Curls — Serie 1", "8–10 reps", "RPE 6–7, 2'", "", "", "", false],
    ["PULL FB (DESCARGA)", "", ""],
    ["Leg Curls — Serie 1", "8–10 reps", "RPE 7, 2'", "", "", "", false]
  ]);

  const alexSs = new MockSpreadsheet("Alex — Bloque Fuerza 8S", [s1, s8]);

  const panelSheet = new MockSheet(
    "Panel_Clientes",
    [
      ["clientId", "nombre", "token", "sheetId", "activo", "bloqueActual", "ultimoSync", "ultimaSesion", "estadoLumbar", "ultimaNota", "magicLink"],
      ["alex", "Alex", "tok_alex_123", "sheet_alex", true, "Bloque Fuerza 8S", "", "", "", "", "https://example/#t=tok_alex_123"],
      ["laura", "Laura", "tok_laura_456", "sheet_laura", false, "Hipertrofia", "", "", "", "", "https://example/#t=tok_laura_456"]
    ]
  );

  const hostSs = new MockSpreadsheet("Panel_Clientes", [panelSheet]);
  const gs = loadAppsScript({ activeSs: hostSs, byId: { sheet_alex: alexSs } });

  // 1) Cliente inactivo bloqueado
  const blocked = post(gs, { token: "tok_laura_456", action: "ping" });
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /desactivado/i);

  // 2) Token inválido bloqueado
  const invalid = post(gs, { token: "wrong", action: "ping" });
  assert.equal(invalid.ok, false);

  // 3) syncBatch con colisión en S8_Descarga (sin r.row) + nota + 2 checkins lumbares -> ALERTA
  const res = post(gs, {
    token: "tok_alex_123",
    action: "syncBatch",
    sheets: {
      S1: [
        { day: "PIERNA", exercise: "Low Bar Squat — Top set", kg: 130, reps: 3, rpe: 7.5, done: true, note: "Salió muy limpia" }
      ],
      S8_Descarga: [
        // Sin r.row -> debe emparejar por "PIERNA (DESCARGA)::Leg Curls — Serie 1" (fila 5) y NO tocar fila 7 (PULL FB)
        { day: "PIERNA (DESCARGA)", exercise: "Leg Curls — Serie 1", kg: 60, reps: 10, rpe: 6, done: true }
      ]
    },
    checkins: [
      { week: "S1", day: "PIERNA", lumbar: "pain", note: "", updatedAt: "2026-12-21T18:00:00Z" },
      { week: "S1", day: "PULL FB", lumbar: "pain", note: "", updatedAt: "2026-12-24T18:00:00Z" }
    ]
  });

  assert.equal(res.ok, true);
  assert.equal(res.updated, 2);
  assert.equal(res.checkinsSaved, 2);

  // Verificar que S8_Descarga actualizó fila 5 (PIERNA) y dejó intacta fila 7 (PULL FB)
  assert.equal(s8.grid[4][3], 60);
  assert.equal(s8.grid[4][6], true);
  assert.equal(s8.grid[6][3], "");
  assert.equal(s8.grid[6][6], false);

  // Verificar que Col H (Nota cliente) se escribió en S1
  assert.equal(s1.grid[2][7], "Nota cliente");
  assert.equal(s1.grid[5][7], "Salió muy limpia");

  // Verificar telemetría escrita en Panel_Clientes fila 2 (G..J) sin tocar K (magicLink)
  assert.equal(panelSheet.grid[1][6], "28/12/2026 19:15");
  assert.equal(panelSheet.grid[1][7], "S8_Descarga — PIERNA (DESCARGA)");
  assert.equal(panelSheet.grid[1][8], "ALERTA: Molestia lumbar (2 seguidas)");
  assert.equal(panelSheet.grid[1][9], "Low Bar Squat: Salió muy limpia");
  assert.equal(panelSheet.grid[1][10], "https://example/#t=tok_alex_123");

  // 4) Un segundo sync sin nota NO debe borrar la ultimaNota previa
  const res2 = post(gs, {
    token: "tok_alex_123",
    action: "syncRows",
    sheet: "S1",
    rows: [
      { day: "PIERNA", exercise: "Low Bar Squat — Top set", kg: 132.5, reps: 3, rpe: 8, done: true }
    ]
  });
  assert.equal(res2.ok, true);
  assert.equal(panelSheet.grid[1][7], "S1 — PIERNA");
  assert.equal(panelSheet.grid[1][9], "Low Bar Squat: Salió muy limpia");
});

test("Direct mode works when Panel_Clientes does not exist", () => {
  const s1 = new MockSheet("S1", [
    ["SEMANA 1"],
    ["Subtitulo"],
    ["Ejercicio", "Obj Reps", "RPE y Descanso", "Kg", "Reps", "RPE", "Hecho"],
    ["PIERNA", "", ""],
    ["Low Bar Squat — Top set", "3–5 reps", "RPE 8, 3'", "", "", "", false]
  ]);
  const directSs = new MockSpreadsheet("Mi Plan", [s1]);
  const gs = loadAppsScript({ activeSs: directSs });

  const ping = post(gs, { token: "CAMBIAR_CLAVE_SECRETA", action: "ping" });
  assert.equal(ping.ok, true);
  assert.equal(ping.mode, "direct");
  assert.deepEqual(ping.sheets, ["S1"]);
});

test("Pull merges master Videos tab, client Videos override, and Col I videoUrl while syncBatch preserves Col I", () => {
  const s1 = new MockSheet("S1", [
    ["SEMANA 1"],
    ["Subtitulo"],
    ["Ejercicio", "Obj Reps", "RPE y Descanso", "Kg", "Reps", "RPE", "Hecho", "Nota cliente", "Video"],
    ["PIERNA", "", ""],
    ["Low Bar Squat — Top set", "3–5 reps", "RPE 8, 3'", "", "", "", false, "", "https://youtu.be/col_i_squat"]
  ]);
  const clientVideos = new MockSheet("Videos", [
    ["Ejercicio", "Enlace YouTube"],
    ["Bench Press", "https://youtu.be/client_bench"]
  ]);
  const alexSs = new MockSpreadsheet("Alex", [s1, clientVideos]);

  const panelSheet = new MockSheet("Panel_Clientes", [
    ["clientId", "nombre", "token", "sheetId", "activo", "bloqueActual"],
    ["alex", "Alex", "tok_alex_123", "sheet_alex", true, "Fuerza 8S"]
  ]);
  const masterVideos = new MockSheet("Videos", [
    ["Ejercicio", "Enlace YouTube"],
    ["Low Bar Squat", "https://youtu.be/master_squat"],
    ["Bench Press", "https://youtu.be/master_bench"],
    ["Romanian Deadlift", "https://youtu.be/master_rdl"]
  ]);
  const hostSs = new MockSpreadsheet("Panel_Clientes", [panelSheet, masterVideos]);

  const gs = loadAppsScript({ activeSs: hostSs, byId: { sheet_alex: alexSs } });

  const pulled = post(gs, { token: "tok_alex_123", action: "pull" });
  assert.equal(pulled.ok, true);
  assert.deepEqual(pulled.sheetOrder, ["S1"]); // Videos tab ignored as week
  assert.equal(pulled.videos["Low Bar Squat"], "https://youtu.be/master_squat");
  assert.equal(pulled.videos["Romanian Deadlift"], "https://youtu.be/master_rdl");
  assert.equal(pulled.videos["Bench Press"], "https://youtu.be/client_bench"); // client overrides master
  assert.equal(pulled.sheets.S1.days[0].rows[0].videoUrl, "https://youtu.be/col_i_squat");

  // syncBatch escribe D..H y NO debe borrar Columna I (Video)
  const syncRes = post(gs, {
    token: "tok_alex_123",
    action: "syncBatch",
    sheets: {
      S1: [{ day: "PIERNA", exercise: "Low Bar Squat — Top set", kg: 130, reps: 3, rpe: 8, done: true, note: "Muy bien" }]
    }
  });
  assert.equal(syncRes.ok, true);
  assert.equal(s1.grid[4][3], 130);
  assert.equal(s1.grid[4][7], "Muy bien");
  assert.equal(s1.grid[4][8], "https://youtu.be/col_i_squat");
});

test("v3.3 12-column Panel_Clientes writes adherenciaSemana, returns coach branding, and detects sheet format errors", () => {
  const s1 = new MockSheet("S1", [
    ["SEMANA 1"],
    ["Subtitulo"],
    ["Ejercicio", "Obj Reps", "RPE y Descanso", "Kg", "Reps", "RPE", "Hecho"],
    ["PIERNA", "", ""],
    ["Low Bar Squat — Top set", "3–5 reps", "RPE 8, 3'", "", "", "", false],
    ["Low Bar Squat — Back-off 1", "5–7 reps", "RPE 8, 3'", "", "", "", false],
    ["Gemelo (opc.) — Serie 1", "10–12 reps", "RPE 9", "", "", "", false]
  ]);
  const alexSs = new MockSpreadsheet("Alex", [s1]);

  const panelGrid = [
    ["clientId", "nombre", "token", "sheetId", "activo", "bloqueActual", "ultimoSync", "ultimaSesion", "adherenciaSemana", "estadoLumbar", "ultimaNota", "magicLink", "", "CONFIGURACIÓN", "VALOR"],
    ["alex", "Alex", "tok_alex_123", "sheet_alex", true, "Fuerza 8S", "", "", "", "", "", "https://app/#t=tok_alex_123", "", "URL_APP_WEB", "https://app/"],
    ["", "", "", "", "", "", "", "", "", "", "", "", "", "URL_ROUTER_EXEC", "https://exec"],
    ["", "", "", "", "", "", "", "", "", "", "", "", "", "PLANTILLA_SHEET_ID", "tpl_123"],
    ["", "", "", "", "", "", "", "", "", "", "", "", "", "MARCA_ENTRENADOR", "Coach Carlos"],
    ["", "", "", "", "", "", "", "", "", "", "", "", "", "COLOR_ACENTO", "emerald"]
  ];
  const hostSs = new MockSpreadsheet("Panel_Clientes", [new MockSheet("Panel_Clientes", panelGrid)]);
  const gs = loadAppsScript({ activeSs: hostSs, byId: { sheet_alex: alexSs } });

  const pulled = post(gs, { token: "tok_alex_123", action: "pull" });
  assert.equal(pulled.ok, true);
  assert.deepEqual(pulled.branding, { brandName: "Coach Carlos", accent: "emerald" });

  // Marcar 1 de las 2 series obligatorias (la 3ª es opc.) -> 50% (1/2)
  const syncRes = post(gs, {
    token: "tok_alex_123",
    action: "syncBatch",
    sheets: {
      S1: [{ day: "PIERNA", exercise: "Low Bar Squat — Top set", kg: 130, reps: 3, rpe: 8, done: true, note: "Sólida" }]
    },
    checkins: [{ week: "S1", day: "PIERNA", lumbar: "ok", note: "", updatedAt: "2026-12-28T10:00:00Z" }]
  });
  assert.equal(syncRes.ok, true);

  const panel = hostSs.getSheetByName("Panel_Clientes");
  assert.equal(panel.grid[1][8], "50% (1/2)");       // Col I adherenciaSemana
  assert.equal(panel.grid[1][9], "Bien");            // Col J estadoLumbar
  assert.equal(panel.grid[1][10], "Low Bar Squat: Sólida"); // Col K ultimaNota
  assert.equal(panel.grid[1][11], "https://app/#t=tok_alex_123"); // Col L magicLink intacta

  // Validador de formato detecta Date en Col B y serie duplicada
  const badSheet = new MockSheet("S1", [
    ["SEMANA 1"],
    ["Sub"],
    ["Ejercicio", "Obj Reps", "RPE"],
    ["PIERNA", "", ""],
    ["Squat — Serie 1", new Date(2026, 4, 3), "RPE 8"],
    ["Squat — Serie 1", "5–7 reps", "RPE 8"]
  ]);
  const issues = gs.validateSingleClientSpreadsheet(new MockSpreadsheet("Bad", [badSheet]), "Test");
  assert.equal(issues.length, 2);
  assert.match(issues[0], /fecha/i);
  assert.match(issues[1], /duplicada/i);
});
