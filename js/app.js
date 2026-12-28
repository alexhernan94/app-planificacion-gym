import { appState, ui, saveState, onStateChange, getDirtyCount, replaceAppState } from "./state.js";
import { parseNum, parseMagicLink } from "./utils.js";
import { getEffectiveSyncUrl, pullPlanFromBackend, pushPendingToBackend } from "./api.js";
import { renderEntreno } from "./views/entreno.js";
import { renderProgreso } from "./views/progreso.js";
import { renderDiscos } from "./views/discos.js";
import { renderSync } from "./views/sync.js";

const ACCENT_PALETTES = {
  sky: { main: "#38bdf8", strong: "#0ea5e9", soft: "rgba(56, 189, 248, 0.14)" },
  emerald: { main: "#34d399", strong: "#10b981", soft: "rgba(16, 185, 129, 0.14)" },
  amber: { main: "#fbbf24", strong: "#f59e0b", soft: "rgba(245, 158, 11, 0.14)" },
  rose: { main: "#fb7185", strong: "#f43f5e", soft: "rgba(244, 63, 94, 0.15)" },
  orange: { main: "#fb923c", strong: "#f97316", soft: "rgba(249, 115, 22, 0.15)" }
};

let toastTimeout = null;
let waitingWorker = null;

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
  msgEl.style.whiteSpace = "pre-line";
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

function applyBranding() {
  const accentKey = appState.branding?.accent || "sky";
  const pal = ACCENT_PALETTES[accentKey] || ACCENT_PALETTES.sky;
  const root = document.documentElement;
  root.style.setProperty("--accent-sky", pal.main);
  root.style.setProperty("--accent-sky-strong", pal.strong);
  root.style.setProperty("--accent-sky-soft", pal.soft);
}

function updateHeader() {
  applyBranding();

  const badge = document.getElementById("headerSyncBadge");
  const titleEl = document.getElementById("headerTitle");
  const subEl = document.getElementById("headerSubtitle");

  if (titleEl) {
    titleEl.textContent = appState.client?.block || "Bloque Fuerza 8S";
  }
  if (subEl) {
    const brand = (appState.branding?.brandName || "").trim();
    const athlete = (appState.client?.name || "").trim();
    if (brand && athlete) subEl.textContent = `${brand} · ${athlete}`;
    else if (brand) subEl.textContent = `${brand} · Planificación Gym`;
    else if (athlete) subEl.textContent = `Atleta: ${athlete} · PWA Offline`;
    else subEl.textContent = appState.sourceMode === "sheets" ? "Sincronizado con Google Sheets" : "Modo offline · Plantilla local";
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
      showToast(`Enlace guardado. Pulsa Actualizar plan cuando tengas señal (${err.message})`);
    }
  }
}

function bindGlobalUi() {
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  document.getElementById("updateBannerBtn")?.addEventListener("click", () => {
    if (waitingWorker) {
      waitingWorker.postMessage({ type: "SKIP_WAITING" });
    } else {
      window.location.reload();
    }
  });

  document.getElementById("importFileInput")?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!Array.isArray(parsed.sheetOrder) || !parsed.sheets) throw new Error("Formato no válido");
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

function showUpdateAvailable(worker) {
  waitingWorker = worker;
  document.getElementById("updateBanner")?.classList.remove("hidden");
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  let refreshing = false;

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  navigator.serviceWorker.register("./sw.js").then((reg) => {
    if (reg.waiting) showUpdateAvailable(reg.waiting);
    reg.addEventListener("updatefound", () => {
      const installing = reg.installing;
      if (!installing) return;
      installing.addEventListener("statechange", () => {
        if (installing.state === "installed" && navigator.serviceWorker.controller) {
          showUpdateAvailable(installing);
        }
      });
    });
  }).catch(() => {});
}

async function boot() {
  onStateChange(updateHeader);
  bindGlobalUi();
  registerServiceWorker();
  render();
  await handleMagicLinkBootstrap();
}

boot();
