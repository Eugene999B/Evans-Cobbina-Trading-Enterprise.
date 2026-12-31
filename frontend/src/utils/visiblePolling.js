// Background-only reads should not wake a sleeping service from hidden tabs.
// Explicit user refreshes and mutation callbacks are intentionally separate.
export function startVisiblePolling(refresh, intervalMs, documentRef = document, timerHost = globalThis) {
  let stopped = false;
  let pending = false;
  let refreshOnReturn = false;
  let timer = null;
  const clear = () => {
    if (timer !== null) timerHost.clearTimeout(timer);
    timer = null;
  };
  const schedule = (delay) => {
    clear();
    if (!stopped && !documentRef.hidden) timer = timerHost.setTimeout(run, delay);
  };
  async function run() {
    timer = null;
    if (stopped || documentRef.hidden || pending) return;
    pending = true;
    try { await refresh(); } finally {
      pending = false;
      const delay = refreshOnReturn ? 0 : intervalMs;
      refreshOnReturn = false;
      schedule(delay);
    }
  }
  function onVisibilityChange() {
    clear();
    if (documentRef.hidden) return;
    if (pending) refreshOnReturn = true;
    else void run();
  }
  documentRef.addEventListener("visibilitychange", onVisibilityChange);
  if (!documentRef.hidden) void run();
  return () => {
    stopped = true;
    clear();
    documentRef.removeEventListener("visibilitychange", onVisibilityChange);
  };
}
