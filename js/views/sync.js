import { appState, ui, saveState, getDirtyCount, replaceAppState } from "../state.js";
import { buildDefaultPlan } from "../defaultPlan.js";
import { escapeHtml, buildMagicLink } from "../utils.js";
import {
  DEFAULT_ROUTER_URL,
  getEffectiveSyncUrl,
  pingBackend,
  pullPlanFromBackend,
  pushPendingToBackend
} from "../api.js";

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function exportJSON(ctx) {
  const safeCopy = {
    ...appState,
    settings: { ...appState.settings, syncToken: "" }
  };
  downloadFile(
    `plan_gym_${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(safeCopy, null, 2),
    "application/json"
  );
  ctx.showToast("Copia JSON descargada (sin token por seguridad)");
}

function exportCSV(ctx) {
  const lines = ["Semana,Dia,Ejercicio,ObjReps,RPE_Descanso,Kg,Reps,RPE,Hecho,Nota"];
  appState.sheetOrder.forEach((w) => {
    (appState.sheets[w]?.days || []).forEach((d) => {
      (d.rows || []).forEach((r) => {
        const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
        lines.push([w, d.name, r.exercise, r.targetReps, r.rpeRest, r.kg, r.reps, r.rpe, r.done ? "TRUE" : "FALSE", r.note || ""].map(esc).join(","));
      });
    });
  });
  downloadFile(
    `plan_gym_${new Date().toISOString().slice(0, 10)}.csv`,
    lines.join("\n"),
    "text/csv;charset=utf-8"
  );
  ctx.showToast("CSV descargado");
}

export function renderSync(container, ctx) {
  const s = appState.settings;
  const dirty = getDirtyCount();
  const modeLabel = appState.sourceMode === "sheets"
    ? `Sincronizada desde Sheets (API v${appState.apiVersion || 2})`
    : "Plantilla local embebida";

  const clientName = appState.client?.name || "";

  container.innerHTML = `
    <div class="stack-md">
      <!-- Estado actual -->
      <section class="card card-pad stack-sm">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span class="section-label">Estado de sincronización</span>
          <span style="font-size:0.76rem;font-weight:800;color:${navigator.onLine ? "var(--accent-emerald)" : "var(--accent-amber)"};">
            ${navigator.onLine ? "Online" : "Offline"}
          </span>
        </div>

        ${clientName ? `
          <div class="client-banner">
            <div>
              <div style="font-size:0.68rem;color:var(--accent-sky);font-weight:700;text-transform:uppercase;">Perfil conectado</div>
              <div style="font-size:0.9rem;font-weight:800;color:#fff;">${escapeHtml(clientName)}</div>
            </div>
            <span style="font-size:0.7rem;color:#bae6fd;font-weight:700;">${escapeHtml(appState.client.block || "Activo")}</span>
          </div>
        ` : ""}

        <div style="font-size:0.78rem;color:var(--text-primary);"><strong>Origen:</strong> ${escapeHtml(modeLabel)}</div>
        <div style="font-size:0.78rem;color:var(--text-secondary);">
          <strong>Pendientes de subir:</strong>
          <span style="font-weight:800;color:${dirty > 0 ? "var(--accent-amber)" : "var(--accent-emerald)"};">${dirty} cambio(s)</span>
        </div>
        <div style="font-size:0.72rem;color:var(--text-muted);">
          Último Pull: ${escapeHtml(s.lastPull || "Nunca")} · Último Push: ${escapeHtml(s.lastPush || "Nunca")}
        </div>
      </section>

      <!-- Conexión Google Sheets (v3 Router o v2 directo) -->
      <section class="card card-pad stack-sm">
        <h2 class="card-title">Conexión con Google Sheets</h2>

        <div>
          <label for="syncUrlInput" style="display:block;font-size:0.74rem;font-weight:700;color:var(--text-secondary);margin-bottom:0.3rem;">
            URL Web App (/exec) ${DEFAULT_ROUTER_URL ? "(opcional, ya hay Router por defecto)" : ""}
          </label>
          <input id="syncUrlInput" type="url" value="${escapeHtml(s.syncUrl)}" placeholder="https://script.google.com/macros/s/.../exec" class="field-input" />
        </div>

        <div>
          <label for="syncTokenInput" style="display:block;font-size:0.74rem;font-weight:700;color:var(--text-secondary);margin-bottom:0.3rem;">
            Clave de acceso (Token del cliente)
          </label>
          <input id="syncTokenInput" type="password" value="${escapeHtml(s.syncToken)}" placeholder="Tu clave secreta" class="field-input" />
        </div>

        <label class="toggle-row">
          <span style="font-size:0.78rem;font-weight:600;">Auto-sync al marcar series (con debounce)</span>
          <input id="toggleAutoSync" type="checkbox" ${s.autoSync ? "checked" : ""} />
        </label>

        <label class="toggle-row">
          <span style="font-size:0.78rem;font-weight:600;">Auto-iniciar cronómetro al marcar Hecho</span>
          <input id="toggleAutoTimer" type="checkbox" ${s.autoTimer ? "checked" : ""} />
        </label>

        <label class="toggle-row">
          <span style="font-size:0.78rem;font-weight:600;">Auto-plegar ejercicios completados al 100%</span>
          <input id="toggleCollapseDone" type="checkbox" ${s.collapseCompleted ? "checked" : ""} />
        </label>

        <div class="stack-sm" style="padding-top:0.25rem;">
          <button type="button" data-sync-action="pull" class="btn btn-lg btn-primary">
            Actualizar plan y datos desde Sheets (Pull)
          </button>
          <div class="segmented-2">
            <button type="button" data-sync-action="push" class="btn btn-emerald">Subir cambios (Push)</button>
            <button type="button" data-sync-action="ping" class="btn btn-sky-soft">Probar conexión</button>
          </div>
        </div>
      </section>

      <!-- Modo Entrenador: Generador de Magic Link para clientes -->
      <section class="card card-pad stack-sm">
        <button type="button" data-sync-action="toggle-coach" style="display:flex;align-items:center;justify-content:space-between;width:100%;text-align:left;">
          <div>
            <div class="section-label">Modo Entrenador · Etapa 1</div>
            <div class="card-title" style="margin-top:0.15rem;">Generar Magic Link para un cliente</div>
          </div>
          <span style="font-size:0.74rem;font-weight:700;color:var(--accent-sky);">${ui.coachToolsOpen ? "Ocultar" : "Abrir"}</span>
        </button>

        ${ui.coachToolsOpen ? `
          <div class="stack-sm" style="padding-top:0.35rem;border-top:1px solid var(--border-subtle);">
            <p style="margin:0;font-size:0.74rem;color:var(--text-secondary);line-height:1.45;">
              Crea un enlace directo para enviar por WhatsApp. Al abrirlo, el cliente queda configurado automáticamente sin tocar ajustes (el token viaja en el fragmento <code>#</code> y no llega al servidor).
            </p>
            <div>
              <label for="mlClientName" class="kpi-mini-label" style="display:block;margin-bottom:0.25rem;">Nombre del cliente (opcional)</label>
              <input id="mlClientName" type="text" placeholder="Ej. Laura" class="field-input" />
            </div>
            <div>
              <label for="mlClientToken" class="kpi-mini-label" style="display:block;margin-bottom:0.25rem;">Token único del cliente (de Panel_Clientes)</label>
              <input id="mlClientToken" type="text" placeholder="Ej. cli_laura_9f3a2c" value="${escapeHtml(s.syncToken)}" class="field-input" />
            </div>
            <button type="button" data-sync-action="copy-magic-link" class="btn btn-lg btn-sky-soft">
              Copiar Magic Link listo para WhatsApp
            </button>
          </div>
        ` : ""}
      </section>

      <!-- Respaldo local -->
      <section class="card card-pad stack-sm">
        <h2 class="card-title">Respaldo Local</h2>
        <div class="segmented-2">
          <button type="button" data-sync-action="export-json" class="btn">Exportar JSON</button>
          <button type="button" data-sync-action="import-json" class="btn">Importar JSON</button>
          <button type="button" data-sync-action="export-csv" class="btn">Exportar CSV</button>
          <button type="button" data-sync-action="reset" class="btn btn-danger">Reiniciar datos</button>
        </div>
      </section>
    </div>
  `;

  document.getElementById("syncUrlInput")?.addEventListener("change", (e) => {
    appState.settings.syncUrl = e.target.value.trim();
    appState.apiVersion = null;
    saveState();
  });

  document.getElementById("syncTokenInput")?.addEventListener("change", (e) => {
    appState.settings.syncToken = e.target.value.trim();
    saveState();
  });

  document.getElementById("toggleAutoSync")?.addEventListener("change", (e) => {
    appState.settings.autoSync = e.target.checked;
    saveState();
  });

  document.getElementById("toggleAutoTimer")?.addEventListener("change", (e) => {
    appState.settings.autoTimer = e.target.checked;
    saveState();
  });

  document.getElementById("toggleCollapseDone")?.addEventListener("change", (e) => {
    appState.settings.collapseCompleted = e.target.checked;
    saveState();
  });

  container.onclick = async (e) => {
    const btn = e.target.closest("[data-sync-action]");
    if (!btn) return;
    const action = btn.dataset.syncAction;

    if (action === "toggle-coach") {
      ui.coachToolsOpen = !ui.coachToolsOpen;
      ctx.render();
      return;
    }

    if (action === "copy-magic-link") {
      const url = getEffectiveSyncUrl();
      const token = (document.getElementById("mlClientToken")?.value || "").trim();
      const name = (document.getElementById("mlClientName")?.value || "").trim();
      if (!url || !token) {
        ctx.showToast("Introduce primero la URL /exec y el token del cliente");
        return;
      }
      const link = buildMagicLink(window.location.href, {
        syncUrl: url,
        token,
        clientName: name,
        omitUrl: Boolean(DEFAULT_ROUTER_URL && url === DEFAULT_ROUTER_URL)
      });
      try {
        await navigator.clipboard.writeText(link);
        ctx.showToast("Magic Link copiado al portapapeles");
      } catch (err) {
        ctx.openModal("Magic Link del cliente", link, [
          { label: "Cerrar", className: "btn btn-primary" }
        ]);
      }
      return;
    }

    if (action === "ping") {
      ctx.showToast("Probando conexión...");
      try {
        const res = await pingBackend();
        const count = Array.isArray(res.sheets) ? res.sheets.length : 0;
        const who = res.client?.name ? ` · ${res.client.name}` : "";
        ctx.showToast(`Conexión v${res.version || 2} correcta (${count} pestañas${who})`);
        ctx.render();
      } catch (err) {
        ctx.showToast(`Error de conexión: ${err.message}`);
      }
      return;
    }

    if (action === "push") {
      ctx.showToast("Subiendo cambios a Sheets...");
      const res = await pushPendingToBackend();
      ctx.showToast(res.message);
      ctx.render();
      return;
    }

    if (action === "pull") {
      const runPull = async () => {
        ctx.showToast("Descargando plan y datos desde Sheets...");
        try {
          const info = await pullPlanFromBackend();
          ctx.showToast(`Plan actualizado (${info.weeksCount} semanas · API v${info.version})`);
          ctx.render();
        } catch (err) {
          if (err.code === "APPS_SCRIPT_V1") {
            ctx.openModal(
              "Apps Script v1 detectado",
              "Tu hoja usa Apps Script v1. Actualiza Extensiones → Apps Script con el código de apps-script/Code.gs y publica una nueva versión.",
              [{ label: "Entendido", className: "btn btn-primary" }]
            );
          } else {
            ctx.showToast(`Error en Pull: ${err.message}`);
          }
        }
      };

      if (dirty > 0) {
        ctx.openModal(
          "Tienes cambios locales pendientes",
          `Hay ${dirty} cambio(s) sin subir a Google Sheets. ¿Qué prefieres hacer antes de descargar el plan actualizado?`,
          [
            {
              label: "Subir primero (Push + Pull)",
              className: "btn btn-primary",
              onClick: async () => {
                const pushed = await pushPendingToBackend();
                if (pushed.ok) await runPull();
                else ctx.showToast(pushed.message);
              }
            },
            {
              label: "Sobrescribir desde Sheets (descartar locales)",
              className: "btn btn-amber",
              onClick: runPull
            },
            { label: "Cancelar", className: "btn" }
          ]
        );
      } else {
        await runPull();
      }
      return;
    }

    if (action === "export-json") return exportJSON(ctx);
    if (action === "export-csv") return exportCSV(ctx);
    if (action === "import-json") {
      document.getElementById("importFileInput")?.click();
      return;
    }

    if (action === "reset") {
      ctx.openModal(
        "Reiniciar datos locales",
        "Se restaurará la plantilla inicial embebida (conservando tu URL y Token de acceso). ¿Continuar?",
        [
          {
            label: "Sí, reiniciar",
            className: "btn btn-danger",
            onClick: () => {
              const prevUrl = appState.settings.syncUrl;
              const prevToken = appState.settings.syncToken;
              const fresh = buildDefaultPlan();
              fresh.settings.syncUrl = prevUrl;
              fresh.settings.syncToken = prevToken;
              replaceAppState(fresh);
              ctx.showToast("Datos locales reiniciados");
              ctx.render();
            }
          },
          { label: "Cancelar", className: "btn" }
        ]
      );
    }
  };
}
