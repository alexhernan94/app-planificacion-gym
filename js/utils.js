// ============================================================================
// Utilidades generales, escapado seguro HTML y parseo de Magic Links
// ============================================================================

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function parseNum(val) {
  if (val === null || val === undefined || val === "") return NaN;
  const clean = String(val).replace(",", ".").trim();
  const n = parseFloat(clean);
  return Number.isFinite(n) ? n : NaN;
}

export function toPayloadNum(val) {
  if (val === null || val === undefined || String(val).trim() === "") return "";
  const n = parseNum(val);
  return Number.isFinite(n) ? n : "";
}

export function fmtNum(n, dec = 1) {
  if (!Number.isFinite(n)) return "—";
  const factor = Math.pow(10, dec);
  return String(Math.round(n * factor) / factor).replace(".", ",");
}

export function stripDayDeload(dayName) {
  return String(dayName || "")
    .replace(/\s*\(DESCARGA\)/i, "")
    .trim()
    .toUpperCase();
}

export function formatShortWeek(w) {
  if (!w) return "";
  return /^S8_Descarga$/i.test(w) ? "S8 Desc." : w;
}

/**
 * Extrae parámetros de un Magic Link desde hash (#t=...&u=...&c=...) o query (?t=...&u=...&c=...).
 * Se prioriza el hash porque nunca se envía al servidor de GitHub Pages ni queda en logs HTTP.
 */
export function parseMagicLink(locationObj) {
  if (!locationObj) return null;
  const hashRaw = String(locationObj.hash || "").replace(/^#/, "");
  const searchRaw = String(locationObj.search || "").replace(/^\?/, "");

  const params = new URLSearchParams(hashRaw.includes("=") ? hashRaw : searchRaw);
  const token = (params.get("t") || params.get("token") || "").trim();
  const url = (params.get("u") || params.get("url") || "").trim();
  const clientName = (params.get("c") || params.get("client") || "").trim();

  if (!token && !url) return null;
  return { token, url, clientName };
}

/**
 * Genera un Magic Link seguro usando fragmento (#...) para compartir con un cliente.
 */
export function buildMagicLink(baseUrl, { syncUrl = "", token = "", clientName = "", omitUrl = false } = {}) {
  const cleanBase = String(baseUrl || "").split("#")[0].split("?")[0];
  const params = new URLSearchParams();
  if (token.trim()) params.set("t", token.trim());
  if (!omitUrl && syncUrl.trim()) params.set("u", syncUrl.trim());
  if (clientName.trim()) params.set("c", clientName.trim());
  return `${cleanBase}#${params.toString()}`;
}

export function formatNowES() {
  return new Date().toLocaleString("es-ES", {
    dateStyle: "short",
    timeStyle: "short"
  });
}

/**
 * Valida y normaliza un enlace de vídeo (solo permite http:// o https:// para prevenir esquemas inseguros).
 */
export function sanitizeVideoUrl(rawUrl) {
  const s = String(rawUrl || "").trim();
  if (!s) return "";
  try {
    const parsed = new URL(s);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "";
    return parsed.href;
  } catch (e) {
    return "";
  }
}
