const OFFICIAL_FRONTEND_HOSTS = new Set([
  "chalin03.com",
  "www.chalin03.com",
  "homepage.chalin03.com",
  "spareparts.chalin03.com",
  "excavators.chalin03.com",
  "machines.chalin03.com",
  "motorcycles.chalin03.com",
  "automobiles.chalin03.com",
  "gold.chalin03.com",
  "transport.chalin03.com",
  "hire.chalin03.com",
  "help.chalin03.com",
  "work.chalin03.com",
  "staff.chalin03.com",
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
