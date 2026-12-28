import {
  appState,
  ui,
  saveState,
  markRowDirty,
  setSessionCheckin,
  getCurrentSheet,
  getCurrentDay
} from "../state.js";
import { escapeHtml, parseNum, fmtNum, formatShortWeek, stripDayDeload } from "../utils.js";
import {
  calcEpley,
  calcEpleyRpe,
  splitExerciseName,
  isOptionalRow,
  isPerSideExercise,
  parseRpeRange,
  evaluateRpeStatus,
  computeProgressionHint,
  getPreviousWeekRow,
  checkLumbarDeloadAlert,
  resolveExerciseVideoUrl,
  detectRowMode,
  computeDaySessionSummary
} from "../metrics.js";
import { getEffectiveSyncUrl, pushCurrentDayRows, scheduleAutoSync } from "../api.js";

const RPE_CHOICES = [5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];

function computeDayMetrics(dayObj) {
  const visibleRows = appState.settings.hideOptional
    ? dayObj.rows.filter((r) => !isOptionalRow(r.exercise))
    : dayObj.rows;

  const totalSets = visibleRows.length;
  const doneSets = visibleRows.filter((r) => r.done).length;
  let tonnage = 0;
  visibleRows.forEach((r) => {
    if (r.done) {
      const k = parseNum(r.kg);
      const rp = parseNum(r.reps);
      if (Number.isFinite(k) && Number.isFinite(rp)) tonnage += k * rp;
    }
  });
  return { visibleRows, totalSets, doneSets, tonnage: Math.round(tonnage) };
}

function updateHeaderAndSummary(dayObj) {
  const { totalSets, doneSets, tonnage } = computeDayMetrics(dayObj);
  const pct = totalSets ? Math.round((doneSets / totalSets) * 100) : 0;

  const setsEl = document.getElementById("daySetsCounter");
  const tonEl = document.getElementById("dayTonnageCounter");
  const barEl = document.getElementById("headerProgressFill");
  if (setsEl) setsEl.textContent = `${doneSets} / ${totalSets}`;
  if (tonEl) tonEl.textContent = `${tonnage.toLocaleString("es-ES")} kg`;
  if (barEl) barEl.style.width = `${pct}%`;
}

function updateCard1RmStrip(cardEl, dayObj, baseName) {
  if (!cardEl) return;
  const rows = dayObj.rows.filter((r) => splitExerciseName(r.exercise).base === baseName);
  const perSide = isPerSideExercise(baseName);
  let bestEpley = NaN;
  let bestRpe = NaN;

  rows.forEach((r) => {
    const k = parseNum(r.kg);
    const rp = parseNum(r.reps);
    const rpe = parseNum(r.rpe);
    const e = calcEpley(k, rp);
    if (Number.isFinite(e) && (!Number.isFinite(bestEpley) || e > bestEpley)) {
      bestEpley = e;
      bestRpe = calcEpleyRpe(k, rp, rpe);
    }
  });

  const strip = cardEl.querySelector("[data-rm-strip]");
  if (!strip) return;
  if (Number.isFinite(bestEpley)) {
    strip.classList.remove("hidden");
    strip.innerHTML = `
      <span class="rm-strip-label">1RM est.${perSide ? " (lado)" : ""}</span>
      <span class="rm-strip-val tabular">Epley ${fmtNum(bestEpley, 1)} kg${Number.isFinite(bestRpe) ? ` · RPE ${fmtNum(bestRpe, 1)} kg` : ""}</span>
    `;
  } else {
    strip.classList.add("hidden");
  }
}

function openRpeSheet(origIdx, ctx) {
  const dayObj = getCurrentDay();
  if (!dayObj || !dayObj.rows[origIdx]) return;
  const row = dayObj.rows[origIdx];
  const targetRange = parseRpeRange(row.rpeRest);
  const currentRpe = parseNum(row.rpe);
  const { base, setLabel } = splitExerciseName(row.exercise);

  const backdrop = document.getElementById("rpeSheetBackdrop");
  const titleEl = document.getElementById("rpeSheetTitle");
  const subEl = document.getElementById("rpeSheetSub");
  const gridEl = document.getElementById("rpeSheetGrid");
  const clearBtn = document.getElementById("rpeSheetClear");
  const closeBtn = document.getElementById("rpeSheetClose");
  if (!backdrop || !gridEl) return;

  titleEl.textContent = `${base} — ${setLabel}`;
  subEl.textContent = targetRange
    ? `Objetivo: RPE ${fmtNum(targetRange.min, 1)}–${fmtNum(targetRange.max, 1)} (resaltado en verde)`
    : "Selecciona el esfuerzo percibido (RPE)";

  gridEl.innerHTML = RPE_CHOICES.map((val) => {
    const rir = Math.max(0, 10 - val);
    const inTarget = targetRange && val >= targetRange.min - 0.25 && val <= targetRange.max + 0.25;
    const selected = Number.isFinite(currentRpe) && Math.abs(currentRpe - val) < 0.01;
    const cls = [
      "rpe-choice tabular",
      inTarget ? "in-target" : "",
      selected ? "selected" : ""
    ].filter(Boolean).join(" ");
    return `
      <button type="button" class="${cls}" data-rpe-pick="${val}">
        <span>${fmtNum(val, val % 1 ? 1 : 0)}</span>
        <small>RIR ${fmtNum(rir, rir % 1 ? 1 : 0)}</small>
      </button>
    `;
  }).join("");

  const applyRpe = (valStr) => {
    row.rpe = valStr;
    markRowDirty(ui.week, dayObj.name, row);
    saveState();
    backdrop.classList.add("hidden");
    ctx.render();
  };

  gridEl.onclick = (e) => {
    const btn = e.target.closest("[data-rpe-pick]");
    if (!btn) return;
    applyRpe(btn.dataset.rpePick);
  };

  clearBtn.onclick = () => applyRpe("");
  closeBtn.onclick = () => backdrop.classList.add("hidden");
  backdrop.onclick = (e) => {
    if (e.target === backdrop) backdrop.classList.add("hidden");
  };

  backdrop.classList.remove("hidden");
}

function openFinishSummaryModal(dayObj, ctx) {
  const sum = computeDaySessionSummary(appState, ui.week, dayObj);
  const checkin = appState.checkins?.[`${ui.week}::${dayObj.name}`] || {};
  const lumbarMap = { ok: "Bien", mild: "Fatiga leve", pain: "Molestia lumbar" };
  const hasSyncUrl = Boolean(getEffectiveSyncUrl());

  const lines = [
    `Sesión: ${formatShortWeek(ui.week)} — ${stripDayDeload(dayObj.name)}`,
    `Series objetivo completadas: ${sum.done} / ${sum.total} (${sum.pct}%)`,
    `Tonelaje movido: ${sum.tonnage.toLocaleString("es-ES")} kg` +
      (sum.deltaKg !== null ? ` (${sum.deltaKg >= 0 ? "+" : ""}${sum.deltaKg.toLocaleString("es-ES")} kg / ${sum.deltaPct >= 0 ? "+" : ""}${sum.deltaPct}% vs sem. ant.)` : "")
  ];

  if (checkin.lumbar) {
    lines.push(`Sensación / lumbar: ${lumbarMap[checkin.lumbar] || checkin.lumbar}`);
  }
  if (sum.newPrs.length > 0) {
    lines.push("");
    lines.push("Nuevos récords de 1RM hoy:");
    sum.newPrs.forEach((pr) => {
      lines.push(`• ${pr.base}: ${fmtNum(pr.kg, 1)}${pr.perSide ? " kg/lado" : " kg"} × ${pr.reps} (1RM est. ${fmtNum(pr.epley, 1)} kg)`);
    });
  }

  const summaryText = lines.join("\n");
  const buttons = [];

  if (hasSyncUrl) {
    buttons.push({
      label: "Subir sesión a mi entrenador",
      className: "btn btn-primary",
      onClick: async () => {
        ctx.showToast("Subiendo sesión...");
        const res = await pushCurrentDayRows();
        ctx.showToast(res.message);
      }
    });
  }

  buttons.push({
    label: "Copiar resumen para WhatsApp",
    className: "btn btn-emerald",
    onClick: async () => {
      try {
        await navigator.clipboard.writeText(summaryText);
        ctx.showToast("Resumen copiado al portapapeles");
      } catch (e) {
        ctx.showToast("No se pudo copiar automáticamente");
      }
    }
  });

  buttons.push({ label: "Cerrar", className: "btn" });
  ctx.openModal("Resumen del entrenamiento", summaryText, buttons);
}

export function renderEntreno(container, ctx) {
  const sheetObj = getCurrentSheet();
  const dayObj = getCurrentDay();
  if (!sheetObj || !dayObj) {
    container.innerHTML = `<div class="card card-pad" style="text-align:center;color:var(--text-secondary);">No hay días configurados en esta semana.</div>`;
    return;
  }

  const { visibleRows, totalSets, doneSets, tonnage } = computeDayMetrics(dayObj);
  const pct = totalSets ? Math.round((doneSets / totalSets) * 100) : 0;
  const barEl = document.getElementById("headerProgressFill");
  if (barEl) barEl.style.width = `${pct}%`;

  const groups = [];
  const groupMap = new Map();
  visibleRows.forEach((row) => {
    const origIdx = dayObj.rows.indexOf(row);
    const { base, setLabel } = splitExerciseName(row.exercise);
    if (!groupMap.has(base)) {
      const g = { base, items: [] };
      groupMap.set(base, g);
      groups.push(g);
    }
    groupMap.get(base).items.push({ row, origIdx, setLabel });
  });

  const hasSyncUrl = Boolean(getEffectiveSyncUrl());
  const isLumbarDay = /(PIERNA|PULL)/i.test(dayObj.name);
  const deloadAlert = checkLumbarDeloadAlert(appState);
  const checkinKey = `${ui.week}::${dayObj.name}`;
  const checkin = appState.checkins?.[checkinKey] || { lumbar: "", note: "" };

  let html = `
    <div class="stack-sm">
      <!-- Semanas -->
      <div class="pill-strip" role="tablist" aria-label="Semanas">
        ${appState.sheetOrder.map((w) => `
          <button type="button" data-week="${escapeHtml(w)}" class="pill-btn ${ui.week === w ? "active-week" : ""}">
            ${escapeHtml(formatShortWeek(w))}
          </button>
        `).join("")}
      </div>

      <!-- Días -->
      <div class="pill-strip" role="tablist" aria-label="Días de entrenamiento">
        ${sheetObj.days.map((d, idx) => `
          <button type="button" data-day-idx="${idx}" class="pill-btn day-pill ${ui.dayIdx === idx ? "active-day" : ""}">
            ${escapeHtml(stripDayDeload(d.name))}
          </button>
        `).join("")}
      </div>

      ${deloadAlert.triggered ? `
        <div class="deload-alert" role="alert">
          <div>
            <strong>Aviso preventivo de descarga:</strong> llevas ${deloadAlert.streak} sesiones seguidas de Pierna/Pull con molestia lumbar. Valora comentarlo con tu entrenador o adelantar <strong>S8_Descarga</strong>.
          </div>
          ${appState.sheets["S8_Descarga"] ? `<button type="button" data-action="go-deload" class="btn btn-sm btn-danger" style="flex-shrink:0;">Ir a S8</button>` : ""}
        </div>
      ` : ""}

      <!-- Resumen rápido del día -->
      <div class="day-summary-bar">
        <div class="summary-kpis">
          <div>
            <div class="kpi-mini-label">Series</div>
            <div id="daySetsCounter" class="kpi-mini-val tabular">${doneSets} / ${totalSets}</div>
          </div>
          <div class="kpi-divider"></div>
          <div>
            <div class="kpi-mini-label">Tonelaje</div>
            <div id="dayTonnageCounter" class="kpi-mini-val tonnage tabular">${tonnage.toLocaleString("es-ES")} kg</div>
          </div>
        </div>
        <div class="summary-actions">
          <button type="button" data-action="toggle-optional" class="btn btn-sm ${appState.settings.hideOptional ? "btn-sky-soft" : ""}">
            ${appState.settings.hideOptional ? "Ver opc." : "Ocultar opc."}
          </button>
          <button type="button" data-action="toggle-notes" class="btn btn-sm ${appState.settings.showSetNotes ? "btn-sky-soft" : ""}">
            Notas
          </button>
          ${hasSyncUrl ? `
            <button type="button" data-action="sync-day" class="btn btn-sm btn-emerald">Sync día</button>
          ` : ""}
        </div>
      </div>

      ${dayObj.note ? `
        <div class="day-note-box ${isLumbarDay ? "lumbar" : ""}">
          <button type="button" data-action="toggle-day-note" class="day-note-toggle">
            <span class="day-note-title">${isLumbarDay ? "Nota del día y control lumbar" : "Nota y guía de la sesión"}</span>
            <span style="font-size:0.72rem;color:var(--text-secondary);font-weight:700;">${ui.noteOpen ? "Ocultar" : "Ver"}</span>
          </button>
          ${ui.noteOpen ? `<div class="day-note-body">${escapeHtml(dayObj.note)}</div>` : ""}
        </div>
      ` : ""}

      <!-- Check-in rápido lumbar / sensaciones -->
      <div class="checkin-bar">
        <div class="checkin-top">
          <span class="section-label">${isLumbarDay ? "Estado lumbar de hoy" : "Sensación de la sesión"}</span>
          <span style="font-size:0.68rem;color:var(--text-muted);">${checkin.lumbar ? "Guardado" : "Opcional"}</span>
        </div>
        <div class="checkin-chips">
          <button type="button" data-checkin="ok" class="checkin-chip ${checkin.lumbar === "ok" ? "active-ok" : ""}">Bien</button>
          <button type="button" data-checkin="mild" class="checkin-chip ${checkin.lumbar === "mild" ? "active-mild" : ""}">Fatiga leve</button>
          <button type="button" data-checkin="pain" class="checkin-chip ${checkin.lumbar === "pain" ? "active-pain" : ""}">${isLumbarDay ? "Molestia lumbar" : "Fatiga alta"}</button>
        </div>
      </div>

      <!-- Tarjetas de ejercicios -->
      <div class="stack-md" style="margin-top:0.2rem;">
  `;

  groups.forEach((group, gIdx) => {
    const perSide = isPerSideExercise(group.base);
    const firstRow = group.items[0].row;
    const cardKey = `${ui.week}::${dayObj.name}::${group.base}`;
    const allDone = group.items.every((it) => it.row.done);
    const isCollapsed = Boolean(ui.collapsedCards[cardKey]);
    const videoUrl = resolveExerciseVideoUrl(appState, group.base, group.items.map((it) => it.row));
    const allErg = group.items.every(({ row }) => detectRowMode(row) === "erg");

    let bestEpley = NaN;
    let bestRpe = NaN;
    group.items.forEach(({ row }) => {
      const k = parseNum(row.kg);
      const rp = parseNum(row.reps);
      const rpe = parseNum(row.rpe);
      const e = calcEpley(k, rp);
      if (Number.isFinite(e) && (!Number.isFinite(bestEpley) || e > bestEpley)) {
        bestEpley = e;
        bestRpe = calcEpleyRpe(k, rp, rpe);
      }
    });

    const firstPrev = getPreviousWeekRow(appState, ui.week, dayObj.name, firstRow.exercise);
    const hasAnyPrev = group.items.some(({ row }) => Boolean(getPreviousWeekRow(appState, ui.week, dayObj.name, row.exercise)));
    const hint = computeProgressionHint({
      prevRow: firstPrev,
      targetReps: firstRow.targetReps,
      rpeRest: firstRow.rpeRest,
      exerciseName: firstRow.exercise
    });

    const firstKg = firstRow.kg || (firstPrev ? firstPrev.kg : "");

    html += `
      <section class="exercise-card ${allDone ? "all-done" : ""} ${isCollapsed ? "collapsed" : ""}" data-card-idx="${gIdx}" data-base="${escapeHtml(group.base)}">
        <div class="exercise-head">
          <div class="exercise-head-top">
            <div class="exercise-title-wrap" data-action="toggle-card" data-card-key="${escapeHtml(cardKey)}" style="cursor:pointer;">
              <div class="exercise-title-row">
                <h2 class="exercise-name">${escapeHtml(group.base)}</h2>
                ${perSide ? `<span class="badge-side">kg/lado</span>` : ""}
                ${allDone ? `<span class="badge-done-mini">Hecho</span>` : ""}
              </div>
              <p class="exercise-meta">${escapeHtml(firstRow.targetReps || "")}${firstRow.rpeRest ? ` · ${escapeHtml(firstRow.rpeRest)}` : ""}</p>
            </div>
            <div class="exercise-head-actions">
              ${videoUrl ? `
                <a href="${escapeHtml(videoUrl)}" target="_blank" rel="noopener noreferrer" class="chip-action video-chip" aria-label="Ver vídeo técnico de ${escapeHtml(group.base)}">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>
                  <span>Vídeo</span>
                </a>
              ` : ""}
              ${!allErg ? `
                <button type="button" data-action="open-plates" data-weight="${escapeHtml(firstKg)}" data-perside="${perSide ? "1" : "0"}" class="chip-action">
                  Discos
                </button>
              ` : ""}
              ${allDone ? `
                <button type="button" data-action="toggle-card" data-card-key="${escapeHtml(cardKey)}" class="chip-action" aria-label="Plegar o desplegar">
                  ${isCollapsed ? "Ver" : "Plegar"}
                </button>
              ` : ""}
            </div>
          </div>

          ${!isCollapsed && (hint || hasAnyPrev) ? `
            <div class="progression-hint ${hint?.type === "weight" ? "level-up" : ""}">
              <span>${escapeHtml(hint ? hint.text : "Referencia de la semana anterior disponible")}</span>
              ${hasAnyPrev ? `<button type="button" data-action="copy-card-prev" data-base="${escapeHtml(group.base)}" class="btn-copy-card">Copiar Prev</button>` : ""}
            </div>
          ` : ""}

          <div data-rm-strip class="rm-strip ${Number.isFinite(bestEpley) && !isCollapsed ? "" : "hidden"}">
            ${Number.isFinite(bestEpley) ? `
              <span class="rm-strip-label">1RM est.${perSide ? " (lado)" : ""}</span>
              <span class="rm-strip-val tabular">Epley ${fmtNum(bestEpley, 1)} kg${Number.isFinite(bestRpe) ? ` · RPE ${fmtNum(bestRpe, 1)} kg` : ""}</span>
            ` : ""}
          </div>
        </div>

        ${isCollapsed ? "" : `
          <div>
            ${allErg ? `
              <div class="sets-header erg-header">
                <div>Bloque</div>
                <div>Marca / Seg</div>
                <div>RPE</div>
                <div>OK</div>
              </div>
            ` : `
              <div class="sets-header">
                <div>Serie</div>
                <div>${perSide ? "Kg/lado" : "Kg"}</div>
                <div>Reps</div>
                <div>RPE</div>
                <div>OK</div>
              </div>
            `}
            ${group.items.map(({ row, origIdx, setLabel }, itemIdx) => {
              const rowMode = detectRowMode(row);
              const prevObj = getPreviousWeekRow(appState, ui.week, dayObj.name, row.exercise);
              const prevInCard = itemIdx > 0 ? group.items[itemIdx - 1] : null;
              const canRepeatPrevSet = Boolean(
                prevInCard &&
                row.kg === "" &&
                row.reps === "" &&
                (prevInCard.row.kg !== "" || prevInCard.row.reps !== "")
              );

              const rpeStatus = evaluateRpeStatus(row.rpe, row.rpeRest);
              const rpeCls = [
                "rpe-btn tabular",
                row.rpe !== "" ? "has-val" : "",
                rpeStatus === "low" ? "rpe-low" : "",
                rpeStatus === "target" ? "rpe-target" : "",
                rpeStatus === "high" ? "rpe-high" : ""
              ].filter(Boolean).join(" ");

              const isErgRow = allErg || rowMode === "erg";
              const kgPlaceholder = rowMode === "bodyweight" ? "PC" : "—";

              return `
                <div class="set-row ${row.done ? "done" : ""}" data-row-idx="${origIdx}">
                  <div class="${isErgRow ? "erg-grid" : "set-grid"}">
                    <div style="min-width:0;">
                      <div class="set-label">${escapeHtml(setLabel)}</div>
                      ${prevObj
                        ? `<button type="button" data-action="copy-row-prev" data-row-idx="${origIdx}" class="prev-copy-btn tabular" title="Toca para copiar peso y reps">↩ ${escapeHtml(prevObj.text)}</button>`
                        : `<div class="set-sub">${escapeHtml((row.targetReps || "").replace(" reps", ""))}</div>`
                      }
                      ${canRepeatPrevSet
                        ? `<button type="button" data-action="repeat-prev-set" data-row-idx="${origIdx}" data-prev-idx="${prevInCard.origIdx}" class="repeat-prev-btn">⇣ = Ant.</button>`
                        : ""
                      }
                    </div>
                    ${!isErgRow ? `
                      <div>
                        <input type="text" inputmode="decimal" value="${escapeHtml(row.kg)}" placeholder="${kgPlaceholder}"
                          aria-label="Kg ${escapeHtml(row.exercise)}"
                          data-field="kg" data-row-idx="${origIdx}" data-base="${escapeHtml(group.base)}"
                          class="set-input tabular" />
                      </div>
                    ` : ""}
                    <div>
                      <input type="text" inputmode="${isErgRow ? "text" : "numeric"}" value="${escapeHtml(row.reps)}" placeholder="${isErgRow ? '30"' : "—"}"
                        aria-label="${isErgRow ? "Marca" : "Reps"} ${escapeHtml(row.exercise)}"
                        data-field="reps" data-row-idx="${origIdx}" data-base="${escapeHtml(group.base)}"
                        class="set-input tabular" />
                    </div>
                    <div>
                      <button type="button" data-action="pick-rpe" data-row-idx="${origIdx}" class="${rpeCls}" aria-label="RPE ${escapeHtml(row.exercise)}">
                        ${row.rpe !== "" ? escapeHtml(String(row.rpe).replace(".", ",")) : "—"}
                      </button>
                    </div>
                    <div style="display:flex;justify-content:center;">
                      <button type="button" data-action="toggle-done" data-row-idx="${origIdx}"
                        aria-label="Marcar serie hecha"
                        class="done-btn ${row.done ? "checked" : ""}">
                        <svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>
                      </button>
                    </div>
                  </div>
                  ${appState.settings.showSetNotes || row.note ? `
                    <div class="set-note-row">
                      <input type="text" value="${escapeHtml(row.note || "")}" placeholder="Nota para tu entrenador (ej. técnica, molestia...)"
                        data-field="note" data-row-idx="${origIdx}" data-base="${escapeHtml(group.base)}"
                        class="set-note-input" />
                    </div>
                  ` : ""}
                </div>
              `;
            }).join("")}
          </div>
        `}
      </section>
    `;
  });

  html += `
      </div>

      <!-- Cierre de sesión -->
      <div class="finish-day-wrap">
        <button type="button" data-action="finish-session" class="btn btn-lg btn-emerald">
          Finalizar sesión y ver resumen
        </button>
      </div>
    </div>
  `;

  container.innerHTML = html;

  // --- Eventos delegados SIN perder foco al escribir ---
  container.oninput = (e) => {
    const inp = e.target.closest("[data-field]");
    if (!inp) return;
    const origIdx = Number(inp.dataset.rowIdx);
    const field = inp.dataset.field;
    const row = dayObj.rows[origIdx];
    if (!row) return;

    if (field === "note") {
      row.note = inp.value;
    } else {
      row[field] = String(inp.value).replace(",", ".").trim();
    }
    markRowDirty(ui.week, dayObj.name, row);
    saveState();

    updateHeaderAndSummary(dayObj);
    const cardEl = inp.closest(".exercise-card");
    updateCard1RmStrip(cardEl, dayObj, inp.dataset.base);
  };

  container.onclick = async (e) => {
    const weekBtn = e.target.closest("[data-week]");
    if (weekBtn) {
      ui.week = weekBtn.dataset.week;
      ui.dayIdx = 0;
      ctx.render();
      return;
    }

    const dayBtn = e.target.closest("[data-day-idx]");
    if (dayBtn) {
      ui.dayIdx = Number(dayBtn.dataset.dayIdx);
      ctx.render();
      return;
    }

    const checkinBtn = e.target.closest("[data-checkin]");
    if (checkinBtn) {
      const val = checkinBtn.dataset.checkin;
      const nextVal = checkin.lumbar === val ? "" : val;
      setSessionCheckin(ui.week, dayObj.name, { lumbar: nextVal });
      scheduleAutoSync();
      ctx.render();
      return;
    }

    const act = e.target.closest("[data-action]");
    if (!act) return;
    const action = act.dataset.action;

    if (action === "go-deload") {
      ui.week = "S8_Descarga";
      ui.dayIdx = 0;
      ctx.render();
      return;
    }

    if (action === "toggle-optional") {
      appState.settings.hideOptional = !appState.settings.hideOptional;
      saveState();
      ctx.render();
      return;
    }

    if (action === "toggle-notes") {
      appState.settings.showSetNotes = !appState.settings.showSetNotes;
      saveState();
      ctx.render();
      return;
    }

    if (action === "toggle-day-note") {
      ui.noteOpen = !ui.noteOpen;
      ctx.render();
      return;
    }

    if (action === "sync-day") {
      ctx.showToast("Subiendo sesión actual...");
      const res = await pushCurrentDayRows();
      ctx.showToast(res.message);
      return;
    }

    if (action === "finish-session") {
      openFinishSummaryModal(dayObj, ctx);
      return;
    }

    if (action === "toggle-card") {
      const key = act.dataset.cardKey;
      ui.collapsedCards[key] = !ui.collapsedCards[key];
      ctx.render();
      return;
    }

    if (action === "open-plates") {
      ctx.openPlatesFor(act.dataset.weight, act.dataset.perside === "1");
      return;
    }

    if (action === "pick-rpe") {
      openRpeSheet(Number(act.dataset.rowIdx), ctx);
      return;
    }

    if (action === "repeat-prev-set") {
      const origIdx = Number(act.dataset.rowIdx);
      const prevIdx = Number(act.dataset.prevIdx);
      const row = dayObj.rows[origIdx];
      const prevRow = dayObj.rows[prevIdx];
      if (!row || !prevRow) return;
      row.kg = prevRow.kg;
      row.reps = prevRow.reps;
      markRowDirty(ui.week, dayObj.name, row);
      saveState();
      ctx.showToast("Copiado de la serie anterior");
      ctx.render();
      return;
    }

    if (action === "copy-row-prev") {
      const origIdx = Number(act.dataset.rowIdx);
      const row = dayObj.rows[origIdx];
      if (!row) return;
      const prev = getPreviousWeekRow(appState, ui.week, dayObj.name, row.exercise);
      if (!prev) return;
      row.kg = prev.kg !== "" ? String(prev.kg) : row.kg;
      row.reps = prev.reps !== "" ? String(prev.reps) : row.reps;
      markRowDirty(ui.week, dayObj.name, row);
      saveState();
      ctx.showToast(`Copiado Prev (${prev.text})`);
      ctx.render();
      return;
    }

    if (action === "copy-card-prev") {
      const base = act.dataset.base;
      let copied = 0;
      dayObj.rows.forEach((row) => {
        if (splitExerciseName(row.exercise).base !== base) return;
        const prev = getPreviousWeekRow(appState, ui.week, dayObj.name, row.exercise);
        if (!prev) return;
        if (row.kg === "" && prev.kg !== "") row.kg = String(prev.kg);
        if (row.reps === "" && prev.reps !== "") row.reps = String(prev.reps);
        markRowDirty(ui.week, dayObj.name, row);
        copied++;
      });
      if (copied > 0) {
        saveState();
        ctx.showToast(`Referencia copiada en ${copied} serie(s)`);
        ctx.render();
      } else {
        ctx.showToast("Las series ya tienen datos anotados");
      }
      return;
    }

    if (action === "toggle-done") {
      const origIdx = Number(act.dataset.rowIdx);
      const row = dayObj.rows[origIdx];
      if (!row) return;

      row.done = !row.done;
      markRowDirty(ui.week, dayObj.name, row);

      const { base } = splitExerciseName(row.exercise);
      if (row.done && appState.settings.collapseCompleted) {
        const sameGroup = dayObj.rows.filter(
          (r) => splitExerciseName(r.exercise).base === base && (!appState.settings.hideOptional || !isOptionalRow(r.exercise))
        );
        if (sameGroup.every((r) => r.done)) {
          ui.collapsedCards[`${ui.week}::${dayObj.name}::${base}`] = true;
        }
      }

      saveState();
      if (row.done && appState.settings.autoSync) {
        scheduleAutoSync();
      }
      ctx.render();
    }
  };
}
