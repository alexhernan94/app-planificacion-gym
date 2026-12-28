import { appState, ui } from "../state.js";
import { escapeHtml, parseNum, fmtNum, formatShortWeek } from "../utils.js";
import {
  calcEpley,
  calcEpleyRpe,
  detectTopSets,
  computeWeekStats,
  computeBlockRpeSummary
} from "../metrics.js";

function renderDualLineChart(points, selectedIdx) {
  const validPts = points
    .map((p, idx) => ({ ...p, idx }))
    .filter((p) => Number.isFinite(p.epley));

  if (validPts.length === 0) {
    return `<div style="text-align:center;padding:2rem 0.5rem;font-size:0.78rem;color:var(--text-secondary);">Anota Kg y Reps en el Top set para ver la evolución de 1RM.</div>`;
  }

  const allVals = [];
  validPts.forEach((p) => {
    allVals.push(p.epley);
    if (Number.isFinite(p.epleyRpe)) allVals.push(p.epleyRpe);
  });

  const minV = Math.floor(Math.min(...allVals) - 4);
  const maxV = Math.ceil(Math.max(...allVals) + 4);
  const span = Math.max(8, maxV - minV);

  const W = 340;
  const H = 164;
  const padLeft = 36;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 24;
  const denom = Math.max(1, points.length - 1);

  const xOf = (idx) => padLeft + (idx / denom) * (W - padLeft - padRight);
  const yOf = (val) => H - padBottom - ((val - minV) / span) * (H - padTop - padBottom);

  const epleyCoords = validPts.map((p) => ({ ...p, x: xOf(p.idx), y: yOf(p.epley) }));
  const rpeCoords = validPts
    .filter((p) => Number.isFinite(p.epleyRpe))
    .map((p) => ({ ...p, x: xOf(p.idx), y: yOf(p.epleyRpe) }));

  const polyEpley = epleyCoords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const polyRpe = rpeCoords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const areaPath = epleyCoords.length > 1
    ? `M ${epleyCoords[0].x.toFixed(1)},${(H - padBottom).toFixed(1)} ` +
      epleyCoords.map((c) => `L ${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ") +
      ` L ${epleyCoords[epleyCoords.length - 1].x.toFixed(1)},${(H - padBottom).toFixed(1)} Z`
    : "";

  const midV = Math.round((minV + maxV) / 2);
  const activePoint =
    epleyCoords.find((c) => c.idx === selectedIdx) || epleyCoords[epleyCoords.length - 1];

  return `
    <div class="chart-legend">
      <div class="legend-items">
        <span><span class="legend-dot" style="background:#38bdf8;"></span>1RM Epley</span>
        <span><span class="legend-dot" style="background:#34d399;"></span>1RM aj. RPE</span>
      </div>
      <span style="font-size:0.66rem;color:var(--text-muted);">Toca un punto</span>
    </div>
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;overflow:visible;">
      <defs>
        <linearGradient id="epleyAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.24" />
          <stop offset="100%" stop-color="#38bdf8" stop-opacity="0" />
        </linearGradient>
      </defs>

      <!-- Rejilla horizontal y eje Y -->
      ${[maxV, midV, minV].map((val) => {
        const y = yOf(val).toFixed(1);
        return `
          <line x1="${padLeft}" y1="${y}" x2="${W - padRight}" y2="${y}" stroke="#1f2b40" stroke-dasharray="3,3" />
          <text x="${padLeft - 6}" y="${Number(y) + 3}" text-anchor="end" fill="#64748b" font-size="9" font-weight="600">${val}</text>
        `;
      }).join("")}

      <!-- Área bajo curva Epley -->
      ${areaPath ? `<path d="${areaPath}" fill="url(#epleyAreaGrad)" />` : ""}

      <!-- Curva ajustada por RPE (discontinua) -->
      ${rpeCoords.length > 1 ? `<polyline fill="none" stroke="#34d399" stroke-width="2" stroke-dasharray="4,3" stroke-linecap="round" stroke-linejoin="round" points="${polyRpe}" />` : ""}

      <!-- Curva 1RM Epley -->
      ${epleyCoords.length > 1 ? `<polyline fill="none" stroke="#38bdf8" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" points="${polyEpley}" />` : ""}

      <!-- Etiquetas de semanas en eje X -->
      ${points.map((p, idx) => `
        <text x="${xOf(idx).toFixed(1)}" y="${H - 5}" text-anchor="middle" fill="#94a3b8" font-size="9" font-weight="600">${escapeHtml(p.week === "S8_Descarga" ? "S8" : p.week)}</text>
      `).join("")}

      <!-- Puntos RPE -->
      ${rpeCoords.map((c) => `
        <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="3.2" fill="#34d399" stroke="#0b1220" stroke-width="1.5" />
      `).join("")}

      <!-- Puntos interactivos Epley -->
      ${epleyCoords.map((c) => {
        const isSel = activePoint && c.idx === activePoint.idx;
        return `
          <g data-chart-pt="${c.idx}" style="cursor:pointer;">
            <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="13" fill="transparent" />
            <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${isSel ? 5.5 : 4}" fill="${isSel ? "#f8fafc" : "#38bdf8"}" stroke="#0ea5e9" stroke-width="2" />
            <text x="${c.x.toFixed(1)}" y="${(c.y - 9).toFixed(1)}" text-anchor="middle" fill="#e2e8f0" font-size="9.5" font-weight="700">${fmtNum(c.epley, 0)}</text>
          </g>
        `;
      }).join("")}
    </svg>

    ${activePoint ? `
      <div class="chart-tooltip tabular">
        <span><strong>${escapeHtml(formatShortWeek(activePoint.week))}</strong>: ${fmtNum(activePoint.kg, 1)} kg × ${fmtNum(activePoint.reps, 0)}${Number.isFinite(activePoint.rpe) ? ` @${fmtNum(activePoint.rpe, 1)}` : ""}</span>
        <span style="color:var(--accent-sky);font-weight:800;">${fmtNum(activePoint.epley, 1)} / ${fmtNum(activePoint.epleyRpe, 1)} kg</span>
      </div>
    ` : ""}
  `;
}

function renderBlockBars(weekSummaries, mode) {
  const vals = weekSummaries.map((w) => (mode === "tonnage" ? w.tonnage : w.pct));
  const maxVal = Math.max(mode === "tonnage" ? 1000 : 100, ...vals);
  const W = 340;
  const H = 122;
  const padX = 10;
  const padTop = 18;
  const padBottom = 22;
  const barGap = 8;
  const count = Math.max(1, weekSummaries.length);
  const barW = Math.max(14, (W - padX * 2 - barGap * (count - 1)) / count);

  return `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;">
      ${weekSummaries.map((w, i) => {
        const val = mode === "tonnage" ? w.tonnage : w.pct;
        const barH = maxVal > 0 ? ((val / maxVal) * (H - padTop - padBottom)) : 0;
        const x = padX + i * (barW + barGap);
        const y = H - padBottom - barH;
        const isCurrent = w.week === ui.week;
        const fill = mode === "tonnage"
          ? (isCurrent ? "#34d399" : "#10b98188")
          : (isCurrent ? "#38bdf8" : "#0ea5e988");
        const topTxt = val > 0
          ? (mode === "tonnage" ? `${(val / 1000).toFixed(1)}t` : `${val}%`)
          : "";
        return `
          <g>
            <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, barH).toFixed(1)}" rx="5" fill="${val > 0 ? fill : "#1f2b40"}" />
            ${topTxt ? `<text x="${(x + barW / 2).toFixed(1)}" y="${(y - 5).toFixed(1)}" text-anchor="middle" fill="#cbd5e1" font-size="8.5" font-weight="700">${topTxt}</text>` : ""}
            <text x="${(x + barW / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="${isCurrent ? "#fff" : "#94a3b8"}" font-size="9" font-weight="${isCurrent ? "800" : "600"}">${escapeHtml(w.week === "S8_Descarga" ? "S8" : w.week)}</text>
          </g>
        `;
      }).join("")}
    </svg>
  `;
}

export function renderProgreso(container, ctx) {
  const activeSheet = appState.sheets[ui.week];
  const weekStats = computeWeekStats(activeSheet);
  const weekSummaries = appState.sheetOrder.map((w) => ({
    week: w,
    ...computeWeekStats(appState.sheets[w])
  }));

  const topSets = detectTopSets(appState);
  if (!ui.progressBasicKey || !topSets.some((t) => t.key === ui.progressBasicKey)) {
    ui.progressBasicKey = topSets[0]?.key || "";
  }
  const selected = topSets.find((t) => t.key === ui.progressBasicKey);

  const points = appState.sheetOrder.map((w) => {
    let match = null;
    const sh = appState.sheets[w];
    if (sh && selected) {
      for (const d of sh.days) {
        const r = d.rows.find((x) => x.exercise === selected.key);
        if (r) { match = r; break; }
      }
    }
    const kg = match ? parseNum(match.kg) : NaN;
    const reps = match ? parseNum(match.reps) : NaN;
    const rpe = match ? parseNum(match.rpe) : NaN;
    return {
      week: w,
      kg,
      reps,
      rpe,
      epley: calcEpley(kg, reps),
      epleyRpe: calcEpleyRpe(kg, reps, rpe)
    };
  });

  const rpeSummary = computeBlockRpeSummary(appState);
  const lowPct = rpeSummary.count ? Math.round((rpeSummary.low / rpeSummary.count) * 100) : 0;
  const targetPct = rpeSummary.count ? Math.round((rpeSummary.target / rpeSummary.count) * 100) : 0;
  const highPct = rpeSummary.count ? Math.max(0, 100 - lowPct - targetPct) : 0;

  container.innerHTML = `
    <div class="stack-md">
      <!-- KPIs de la semana activa -->
      <section class="card card-pad">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;margin-bottom:0.7rem;">
          <h2 class="section-label">Resumen ${escapeHtml(formatShortWeek(ui.week))}</h2>
          <select id="progWeekSelect" class="field-select" style="width:auto;height:34px;font-size:0.76rem;">
            ${appState.sheetOrder.map((w) => `<option value="${escapeHtml(w)}" ${w === ui.week ? "selected" : ""}>${escapeHtml(w)}</option>`).join("")}
          </select>
        </div>
        <div class="kpi-grid-3 tabular">
          <div class="kpi-box">
            <div class="kpi-mini-label">Adherencia</div>
            <div class="kpi-box-val" style="color:var(--accent-sky);">${weekStats.pct}%</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-mini-label">Series</div>
            <div class="kpi-box-val">${weekStats.done}/${weekStats.total}</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-mini-label">Tonelaje</div>
            <div class="kpi-box-val" style="color:var(--accent-emerald);">${weekStats.tonnage.toLocaleString("es-ES")}</div>
          </div>
        </div>
      </section>

      <!-- Evolución Top Sets (Doble línea: Epley + RPE) -->
      <section class="card card-pad">
        <label for="progTopSetSelect" class="section-label" style="display:block;margin-bottom:0.5rem;">Evolución Top Sets (1RM)</label>
        ${topSets.length > 0 ? `
          <select id="progTopSetSelect" class="field-select">
            ${topSets.map((t) => `
              <option value="${escapeHtml(t.key)}" ${t.key === ui.progressBasicKey ? "selected" : ""}>
                ${escapeHtml(t.label)} (${escapeHtml(t.day)})${t.perSide ? " · kg/lado" : ""}
              </option>
            `).join("")}
          </select>
          <div class="chart-frame">
            ${renderDualLineChart(points, ui.selectedChartIdx)}
          </div>
          <div style="overflow-x:auto;">
            <table class="data-table tabular">
              <thead>
                <tr>
                  <th>Sem</th>
                  <th>Kg</th>
                  <th>Reps</th>
                  <th>RPE</th>
                  <th class="num">1RM Epley</th>
                  <th class="num">1RM RPE</th>
                </tr>
              </thead>
              <tbody>
                ${points.map((p) => `
                  <tr>
                    <td style="font-weight:700;color:var(--text-secondary);">${escapeHtml(p.week === "S8_Descarga" ? "S8" : p.week)}</td>
                    <td>${Number.isFinite(p.kg) ? fmtNum(p.kg, 1) : "—"}</td>
                    <td>${Number.isFinite(p.reps) ? fmtNum(p.reps, 0) : "—"}</td>
                    <td style="color:var(--text-secondary);">${Number.isFinite(p.rpe) ? fmtNum(p.rpe, 1) : "—"}</td>
                    <td class="num" style="font-weight:800;color:var(--accent-sky);">${Number.isFinite(p.epley) ? fmtNum(p.epley, 1) : "—"}</td>
                    <td class="num" style="font-weight:800;color:var(--accent-emerald);">${Number.isFinite(p.epleyRpe) ? fmtNum(p.epleyRpe, 1) : "—"}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        ` : `<p style="font-size:0.78rem;color:var(--text-secondary);">No se detectaron ejercicios con "Top set" en el plan.</p>`}
      </section>

      <!-- Vista del bloque completo S1-S8 -->
      <section class="card card-pad">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;">
          <h2 class="section-label">Bloque completo (${appState.sheetOrder.length} sem.)</h2>
          <div style="display:flex;gap:0.35rem;">
            <button type="button" data-bar-mode="tonnage" class="btn btn-sm ${ui.progressChartMode === "tonnage" ? "btn-emerald" : ""}">Tonelaje</button>
            <button type="button" data-bar-mode="adherence" class="btn btn-sm ${ui.progressChartMode === "adherence" ? "btn-sky-soft" : ""}">Adherencia</button>
          </div>
        </div>
        <div class="chart-frame">
          ${renderBlockBars(weekSummaries, ui.progressChartMode)}
        </div>
      </section>

      <!-- Control de intensidad RPE real vs objetivo -->
      <section class="card card-pad">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <h2 class="section-label">Intensidad real (RPE del bloque)</h2>
          <span class="tabular" style="font-size:0.82rem;font-weight:800;color:#fff;">
            Media: ${Number.isFinite(rpeSummary.avgRpe) ? fmtNum(rpeSummary.avgRpe, 1) : "—"}
          </span>
        </div>
        ${rpeSummary.count > 0 ? `
          <div class="rpe-bar-track" aria-label="Distribución RPE">
            <div style="width:${lowPct}%;background:#38bdf8;"></div>
            <div style="width:${targetPct}%;background:#34d399;"></div>
            <div style="width:${highPct}%;background:#fb7185;"></div>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:0.72rem;color:var(--text-secondary);" class="tabular">
            <span><strong style="color:#38bdf8;">${lowPct}%</strong> bajo obj.</span>
            <span><strong style="color:#34d399;">${targetPct}%</strong> en objetivo</span>
            <span><strong style="color:#fb7185;">${highPct}%</strong> sobre obj.</span>
          </div>
          <p style="margin:0.55rem 0 0;font-size:0.72rem;color:var(--text-muted);">
            ${rpeSummary.count} series con RPE anotado · ${rpeSummary.underSevenPct}% a RPE ≤ 6,5.
          </p>
        ` : `<p style="margin:0.55rem 0 0;font-size:0.76rem;color:var(--text-secondary);">Marca series con RPE en Entreno para analizar tu intensidad real frente al plan.</p>`}
      </section>
    </div>
  `;

  document.getElementById("progWeekSelect")?.addEventListener("change", (e) => {
    ui.week = e.target.value;
    ctx.render();
  });

  document.getElementById("progTopSetSelect")?.addEventListener("change", (e) => {
    ui.progressBasicKey = e.target.value;
    ui.selectedChartIdx = null;
    ctx.render();
  });

  container.onclick = (e) => {
    const modeBtn = e.target.closest("[data-bar-mode]");
    if (modeBtn) {
      ui.progressChartMode = modeBtn.dataset.barMode;
      ctx.render();
      return;
    }

    const pt = e.target.closest("[data-chart-pt]");
    if (pt) {
      ui.selectedChartIdx = Number(pt.dataset.chartPt);
      ctx.render();
    }
  };
}
