import { appState, ui, saveState } from "../state.js";
import { escapeHtml, parseNum, fmtNum } from "../utils.js";
import { ALL_PLATES, calcPlates, calcEpley, calcEpleyRpe } from "../metrics.js";

const PLATE_STYLE = {
  25: { color: "#dc2626", text: "#ffffff", h: 74, w: 14, cls: "plate-25" },
  20: { color: "#0284c7", text: "#ffffff", h: 74, w: 13, cls: "plate-20" },
  15: { color: "#eab308", text: "#0f172a", h: 64, w: 12, cls: "plate-15" },
  10: { color: "#16a34a", text: "#ffffff", h: 56, w: 11, cls: "plate-10" },
  5: { color: "#e2e8f0", text: "#0f172a", h: 46, w: 10, cls: "plate-5" },
  2.5: { color: "#475569", text: "#ffffff", h: 38, w: 9, cls: "plate-2_5" },
  1.25: { color: "#334155", text: "#cbd5e1", h: 32, w: 8, cls: "plate-1_25" }
};

function renderBarbellSvg(plateList, mode) {
  const W = 320;
  const H = 96;
  const cy = H / 2;
  let x = mode === "bar" ? 86 : 42;

  const rects = plateList.map((p) => {
    const st = PLATE_STYLE[p] || { color: "#64748b", h: 42, w: 10 };
    const y = cy - st.h / 2;
    const svg = `<rect x="${x}" y="${y}" width="${st.w}" height="${st.h}" rx="3" fill="${st.color}" stroke="#090e17" stroke-width="1.2" />`;
    x += st.w + 2;
    return svg;
  }).join("");

  return `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:92px;display:block;" aria-label="Esquema visual de carga en barra">
      ${mode === "bar" ? `
        <!-- Eje barra olímpica 20 kg -->
        <rect x="8" y="${cy - 5}" width="66" height="10" rx="3" fill="#64748b" />
        <!-- Tope del manguito -->
        <rect x="74" y="${cy - 13}" width="10" height="26" rx="2" fill="#94a3b8" />
        <!-- Manguito de carga -->
        <rect x="84" y="${cy - 7}" width="224" height="14" rx="4" fill="#cbd5e1" opacity="0.85" />
      ` : `
        <!-- Soporte de carga por lado (máquina / multipower) -->
        <rect x="16" y="${cy - 18}" width="20" height="36" rx="4" fill="#475569" />
        <rect x="36" y="${cy - 7}" width="268" height="14" rx="4" fill="#cbd5e1" opacity="0.85" />
      `}
      ${rects}
      ${plateList.length > 0 ? `<rect x="${Math.min(x + 2, W - 18)}" y="${cy - 11}" width="8" height="22" rx="2" fill="#38bdf8" />` : ""}
    </svg>
  `;
}

function updatePlatesOutput() {
  const stage = document.getElementById("platesResultStage");
  if (!stage) return;

  const wVal = parseNum(ui.plateWeight);
  const res = calcPlates(wVal, ui.plateMode, appState.settings.availablePlates);

  stage.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.4rem;">
      <span style="font-size:0.76rem;color:var(--text-secondary);">Cargar por cada lado:</span>
      <strong class="tabular" style="font-size:0.95rem;color:#fff;">${fmtNum(res.perSide, 2)} kg</strong>
    </div>
    ${renderBarbellSvg(res.list, ui.plateMode)}
    ${res.list.length > 0 ? `
      <div class="plate-chips tabular">
        ${res.list.map((p) => {
          const cls = PLATE_STYLE[p]?.cls || "plate-5";
          return `<span class="plate-pill ${cls}">${String(p).replace(".", ",")}</span>`;
        }).join("")}
      </div>
    ` : `<div style="font-size:0.76rem;color:var(--text-muted);margin-top:0.35rem;">${ui.plateMode === "bar" ? "Solo barra olímpica (20 kg) o peso inferior." : "Introduce un peso mayor que 0 kg."}</div>`}
    ${res.remainder > 0 ? `<div style="font-size:0.72rem;color:var(--accent-amber);margin-top:0.45rem;">Resto no exacto por lado con tus discos: ${fmtNum(res.remainder, 2)} kg</div>` : ""}
  `;
}

function updateRmOutput() {
  const epleyEl = document.getElementById("rmEpleyOut");
  const rpeEl = document.getElementById("rmRpeOut");
  if (!epleyEl || !rpeEl) return;

  const k = parseNum(ui.rmKg);
  const rp = parseNum(ui.rmReps);
  const rpe = parseNum(ui.rmRpe);
  epleyEl.textContent = `${fmtNum(calcEpley(k, rp), 1)} kg`;
  rpeEl.textContent = `${fmtNum(calcEpleyRpe(k, rp, rpe), 1)} kg`;
}

export function renderDiscos(container, ctx) {
  const presets = ui.plateMode === "bar"
    ? [60, 85, 100, 110, 115, 125, 130, 135]
    : [30, 35, 37.5, 45, 75, 90, 100];

  const available = new Set(appState.settings.availablePlates || ALL_PLATES);

  container.innerHTML = `
    <div class="stack-md">
      <!-- Calculadora visual de discos -->
      <section class="card card-pad">
        <h2 class="card-title">Calculadora de Discos</h2>
        <div class="segmented-2" style="margin-top:0.7rem;">
          <button type="button" data-plate-mode="bar" class="seg-btn ${ui.plateMode === "bar" ? "active-sky" : ""}">Barra 20 kg</button>
          <button type="button" data-plate-mode="side" class="seg-btn ${ui.plateMode === "side" ? "active-amber" : ""}">Solo discos / lado</button>
        </div>

        <div style="margin-top:0.75rem;">
          <label for="plateWeightInput" style="display:block;font-size:0.74rem;font-weight:600;color:var(--text-secondary);margin-bottom:0.35rem;">
            ${ui.plateMode === "bar" ? "Peso total en barra (kg)" : "Peso en discos por lado (Leg Press, Multipower, Row)"}
          </label>
          <input id="plateWeightInput" type="text" inputmode="decimal" value="${escapeHtml(ui.plateWeight)}" class="weight-hero-input tabular" />
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:0.38rem;margin-top:0.65rem;">
          ${presets.map((p) => `
            <button type="button" data-preset-weight="${p}" class="btn btn-sm tabular">${String(p).replace(".", ",")} kg</button>
          `).join("")}
        </div>

        <div id="platesResultStage" class="barbell-stage"></div>

        <div style="margin-top:0.8rem;">
          <div class="section-label" style="margin-bottom:0.45rem;">Discos disponibles en tu gimnasio</div>
          <div style="display:flex;flex-wrap:wrap;gap:0.35rem;">
            ${ALL_PLATES.map((p) => `
              <button type="button" data-toggle-plate="${p}" class="inv-chip tabular ${available.has(p) ? "enabled" : ""}">
                ${String(p).replace(".", ",")} kg
              </button>
            `).join("")}
          </div>
        </div>
      </section>

      <!-- Calculadora rápida 1RM (actualiza sin perder foco) -->
      <section class="card card-pad">
        <h2 class="card-title">Calculadora rápida 1RM</h2>
        <div class="kpi-grid-3" style="margin-top:0.7rem;">
          <div>
            <label for="rmKgInput" class="kpi-mini-label" style="display:block;margin-bottom:0.25rem;">Kg</label>
            <input id="rmKgInput" type="text" inputmode="decimal" value="${escapeHtml(ui.rmKg)}" class="field-input tabular" style="text-align:center;" />
          </div>
          <div>
            <label for="rmRepsInput" class="kpi-mini-label" style="display:block;margin-bottom:0.25rem;">Reps</label>
            <input id="rmRepsInput" type="text" inputmode="numeric" value="${escapeHtml(ui.rmReps)}" class="field-input tabular" style="text-align:center;" />
          </div>
          <div>
            <label for="rmRpeInput" class="kpi-mini-label" style="display:block;margin-bottom:0.25rem;">RPE</label>
            <input id="rmRpeInput" type="text" inputmode="decimal" value="${escapeHtml(ui.rmRpe)}" class="field-input tabular" style="text-align:center;" />
          </div>
        </div>
        <div class="segmented-2 tabular" style="margin-top:0.75rem;">
          <div class="kpi-box">
            <div class="kpi-mini-label">Epley directo</div>
            <div id="rmEpleyOut" class="kpi-box-val" style="color:var(--accent-sky);">—</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-mini-label">Ajustado RPE</div>
            <div id="rmRpeOut" class="kpi-box-val" style="color:var(--accent-emerald);">—</div>
          </div>
        </div>
      </section>
    </div>
  `;

  updatePlatesOutput();
  updateRmOutput();

  // Actualizaciones quirúrgicas (CERO pérdida de foco al escribir)
  document.getElementById("plateWeightInput")?.addEventListener("input", (e) => {
    ui.plateWeight = e.target.value;
    updatePlatesOutput();
  });

  document.getElementById("rmKgInput")?.addEventListener("input", (e) => {
    ui.rmKg = e.target.value;
    updateRmOutput();
  });

  document.getElementById("rmRepsInput")?.addEventListener("input", (e) => {
    ui.rmReps = e.target.value;
    updateRmOutput();
  });

  document.getElementById("rmRpeInput")?.addEventListener("input", (e) => {
    ui.rmRpe = e.target.value;
    updateRmOutput();
  });

  container.onclick = (e) => {
    const modeBtn = e.target.closest("[data-plate-mode]");
    if (modeBtn) {
      ui.plateMode = modeBtn.dataset.plateMode;
      ui.plateWeight = ui.plateMode === "bar" ? "130" : "45";
      ctx.render();
      return;
    }

    const presetBtn = e.target.closest("[data-preset-weight]");
    if (presetBtn) {
      ui.plateWeight = presetBtn.dataset.presetWeight;
      const inp = document.getElementById("plateWeightInput");
      if (inp) inp.value = ui.plateWeight;
      updatePlatesOutput();
      return;
    }

    const toggleBtn = e.target.closest("[data-toggle-plate]");
    if (toggleBtn) {
      const val = Number(toggleBtn.dataset.togglePlate);
      const curr = new Set(appState.settings.availablePlates || ALL_PLATES);
      if (curr.has(val) && curr.size > 1) curr.delete(val);
      else curr.add(val);
      appState.settings.availablePlates = ALL_PLATES.filter((p) => curr.has(p));
      saveState();
      toggleBtn.classList.toggle("enabled", curr.has(val));
      updatePlatesOutput();
    }
  };
}
