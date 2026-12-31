const OFFICIAL_FRONTEND_HOSTS = new Set([
  "evanscobbinatradingenterprise.com",
  "www.evanscobbinatradingenterprise.com",
  "evans-frontend-production.up.railway.app",
]);

function normalizeHost(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/:\d+$/, "");
}

function normalizeApiBaseUrl(value) {
  return String(value || "")
    .trim()
    .replace(/\/+$/, "");
}

function browserHostname() {
  if (typeof window === "undefined") return "";
  return normalizeHost(window.location?.hostname);
}

function configuredApiUrl() {
  return normalizeApiBaseUrl(import.meta.env?.VITE_API_URL || "");
}

function resolveApiBaseUrl({
  hostname = browserHostname(),
  configured = configuredApiUrl(),
  developmentFallback = "http://localhost:5000/api",
} = {}) {
  const normalizedHostname = normalizeHost(hostname);

  if (normalizedHostname && !["localhost","127.0.0.1","::1"].includes(normalizedHostname)) return "/api";
  return normalizeApiBaseUrl(configured || (normalizedHostname && !["localhost","127.0.0.1"].includes(normalizedHostname) ? "/api" : developmentFallback));
}

const API_BASE_URL = resolveApiBaseUrl();

export {
  API_BASE_URL,
  OFFICIAL_FRONTEND_HOSTS,
  normalizeApiBaseUrl,
  normalizeHost,
  resolveApiBaseUrl,
};
