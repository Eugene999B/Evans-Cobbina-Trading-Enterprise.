// Vite's dynamic chunks may disappear when a deployment replaces the old build.
export function recoverStaleAsset() {
  const url = new URL(window.location.href);
  const now = Date.now();
  const lastRefresh = Number(url.searchParams.get("_evans_refresh") || 0);
  if (now - lastRefresh < 60000) return false;
  url.searchParams.set("_evans_refresh", String(now));
  window.location.replace(url.href);
  return true;
}
export function isStaleAssetError(error) {
  return /dynamically imported module|loading chunk|failed to fetch module|importing a module script failed|MIME type.*module script|module script.*MIME type|unable to preload CSS/i.test(error?.message || "");
}
