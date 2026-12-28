import { appState, ui, saveState, onStateChange, getDirtyCount, replaceAppState } from "./state.js";
import { parseNum, parseMagicLink } from "./utils.js";
import { getEffectiveSyncUrl, pullPlanFromBackend, pushPendingToBackend } from "./api.js";
import { initTimer, startTimer, adjustTimer, resetTimer, toggleTimerPause, closeTimer } from "./timer.js";
import { renderEntreno } from "./views/entreno.js";
import { renderProgreso } from "./views/progreso.js";
import { renderDiscos } from "./views/discos.js";
import { renderSync } from "./views/sync.js";

let toastTimeout = null;

export function showToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
  if (toastTimeout) clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => el.classList.add("hidden"), 3200);
}

export function openModal(title, msg, buttons) {
  const modal = document.getElementById("actionModal");
  const titleEl = document.getElementById("modalTitle");
  const msgEl = document.getElementById("modalMsg");
  const box = document.getElementById("modalButtons");
  if (!modal || !box) return;

  titleEl.textContent = title;
  msgEl.textContent = msg;
  box.innerHTML = "";

  buttons.forEach((b) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = b.label;
    btn.className = b.className || "btn";
    btn.onclick = () => {
      modal.classList.add("hidden");
      if (b.onClick) b.onClick();
    };
    box.appendChild(btn);
  });

  modal.classList.remove("hidden");
}

function updateHeader() {
  const badge = document.getElementById("headerSyncBadge");
  const titleEl = document.getElementById("headerTitle");
  const subEl = document.getElementById("headerSubtitle");

  if (titleEl) {
    titleEl.textContent = appState.client?.block || "Bloque Fuerza 8S";
  }
  if (subEl) {
    subEl.textContent = appState.client?.name
      ? `Atleta: ${appState.client.name} · PWA Offline`
      : (appState.sourceMode === "sheets" ? "Sincronizado con Google Sheets" : "Modo offline · Plantilla local");
  }

  if (!badge) return;
  const hasUrl = Boolean(getEffectiveSyncUrl());
  const dirty = getDirtyCount();

  badge.className = "sync-badge";
  if (ui.isSyncing) {
    badge.classList.add("syncing");
    badge.innerHTML = `<span class="sync-dot"></span> Sync...`;
  } else if (!hasUrl) {
    badge.innerHTML = `<span class="sync-dot"></span> Local`;
  } else if (!navigator.onLine) {
    badge.classList.add("offline");
    badge.innerHTML = `<span class="sync-dot"></span> Offline${dirty ? ` (${dirty})` : ""}`;
  } else if (dirty > 0) {
    badge.classList.add("pending");
    badge.innerHTML = `<span class="sync-dot"></span> Pendiente (${dirty})`;
  } else {
    badge.classList.add("ok");
    badge.innerHTML = `<span class="sync-dot"></span> Sheets OK`;
  }
}

function switchTab(tab) {
  ui.tab = tab;
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tab);
  });
  const progTrack = document.getElementById("headerProgressTrack");
  if (progTrack) progTrack.classList.toggle("hidden", tab !== "entreno");
  render();
  window.scrollTo({ top: 0, behavior: "instant" });
}

function openPlatesFor(weightVal, perSide) {
  ui.plateMode = perSide ? "side" : "bar";
  const n = parseNum(weightVal);
  ui.plateWeight = Number.isFinite(n) && n > 0 ? String(n) : (perSide ? "45" : "100");
  switchTab("discos");
}

const ctx = {
  render,
  showToast,
  openModal,
  switchTab,
  openPlatesFor
};

export function render() {
  updateHeader();
  const main = document.getElementById("appMain");
  if (!main) return;
  main.oninput = null;
  main.onclick = null;

  if (ui.tab === "entreno") renderEntreno(main, ctx);
  else if (ui.tab === "progreso") renderProgreso(main, ctx);
  else if (ui.tab === "discos") renderDiscos(main, ctx);
  else if (ui.tab === "sync") renderSync(main, ctx);
}

async function handleMagicLinkBootstrap() {
  const linkData = parseMagicLink(window.location);
  if (!linkData) return;

  if (linkData.url) appState.settings.syncUrl = linkData.url;
  if (linkData.token) appState.settings.syncToken = linkData.token;
  if (linkData.clientName) appState.client.name = linkData.clientName;
  saveState();

  // Limpiar token de la barra de direcciones por privacidad
  try {
    const cleanUrl = window.location.pathname;
    window.history.replaceState({}, document.title, cleanUrl);
  } catch (e) {}

  showToast(`Configurando plan${linkData.clientName ? ` de ${linkData.clientName}` : ""}...`);
  if (navigator.onLine && getEffectiveSyncUrl()) {
    try {
      const info = await pullPlanFromBackend();
      showToast(`Plan descargado (${info.weeksCount} semanas)`);
      render();
    } catch (err) {
      showToast(`Magic Link guardado. Pulsa Pull cuando tengas señal (${err.message})`);
    }
  }
}

function bindGlobalUi() {
  // Navegación inferior
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  // Controles de la barra flotante del temporizador
  document.getElementById("timerMinusBtn")?.addEventListener("click", () => adjustTimer(-15));
  document.getElementById("timerPlusBtn")?.addEventListener("click", () => adjustTimer(30));
  document.getElementById("timerPauseBtn")?.addEventListener("click", toggleTimerPause);
  document.getElementById("timerResetBtn")?.addEventListener("click", resetTimer);
  document.getElementById("timerCloseBtn")?.addEventListener("click", closeTimer);
  document.querySelectorAll("[data-timer-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      startTimer(Number(btn.dataset.timerPreset), btn.dataset.timerLabel || "Descanso");
    });
  });

  // Importación de copia JSON
  document.getElementById("importFileInput")?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!Array.isArray(parsed.sheetOrder) || !parsed.sheets) throw new Error("Formato no válido");
        // Conservar credenciales actuales si el backup venía sin token
        const prevUrl = appState.settings.syncUrl;
        const prevToken = appState.settings.syncToken;
        replaceAppState(parsed);
        if (!appState.settings.syncUrl) appState.settings.syncUrl = prevUrl;
        if (!appState.settings.syncToken) appState.settings.syncToken = prevToken;
        saveState();
        showToast("Copia JSON restaurada");
        render();
      } catch (err) {
        showToast("Error al importar JSON");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  });

  // Re-sincronización al recuperar cobertura
  window.addEventListener("online", () => {
    updateHeader();
    if (appState.settings.autoSync && getDirtyCount() > 0) {
      pushPendingToBackend().then((res) => {
        if (res.ok && res.updated > 0) showToast(`Sincronizado al volver online (${res.updated})`);
      });
    }
  });
  window.addEventListener("offline", updateHeader);
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}

async function boot() {
  onStateChange(updateHeader);
  initTimer(showToast);
  bindGlobalUi();
  registerServiceWorker();
  render();
  await handleMagicLinkBootstrap();
}

boot();
