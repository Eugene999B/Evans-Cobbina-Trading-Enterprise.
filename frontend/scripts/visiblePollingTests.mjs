import assert from "node:assert/strict";
import { startVisiblePolling } from "../src/utils/visiblePolling.js";

function harness(hidden = false) {
  const doc = new EventTarget(); doc.hidden = hidden;
  const tasks = new Map(); let next = 0;
  const host = { setTimeout(fn, ms) { tasks.set(++next, { fn, ms }); return next; }, clearTimeout(id) { tasks.delete(id); } };
  const visibility = hidden => { doc.hidden = hidden; doc.dispatchEvent(new Event("visibilitychange")); };
  const flush = async () => { await Promise.resolve(); await Promise.resolve(); };
  const fire = async ms => { const [id, item] = [...tasks][0]; assert.equal(item.ms, ms); tasks.delete(id); item.fn(); await flush(); };
  return { doc, tasks, host, visibility, flush, fire };
}
for (const interval of [8000,30000,45000]) {
  const h = harness(); let reads = 0;
  const stop = startVisiblePolling(async () => { reads++; }, interval, h.doc, h.host);
  assert.equal(reads, 1); await h.flush(); await h.fire(interval); assert.equal(reads, 2);
  h.visibility(true); assert.equal(h.tasks.size, 0);
  h.visibility(false); assert.equal(reads, 3); await h.flush();
  stop(); assert.equal(h.tasks.size, 0); h.visibility(true); h.visibility(false); assert.equal(reads, 3);
}
{
  const h = harness(true); let reads = 0;
  const stop = startVisiblePolling(() => { reads++; }, 8000, h.doc, h.host);
  assert.equal(reads, 0); assert.equal(h.tasks.size, 0);
  h.visibility(false); assert.equal(reads, 1); await h.flush(); stop();
}
{
  const h = harness(); let reads = 0; let release;
  const stop = startVisiblePolling(() => { reads++; if (reads === 1) return new Promise(resolve => { release = resolve; }); }, 8000, h.doc, h.host);
  h.visibility(true); h.visibility(false); assert.equal(reads, 1); assert.equal(h.tasks.size, 0);
  release(); await h.flush(); await h.fire(0); assert.equal(reads, 2);
  stop(); assert.equal(h.tasks.size, 0);
}
{
  const h = harness(); let release;
  const stop = startVisiblePolling(() => new Promise(resolve => { release = resolve; }), 8000, h.doc, h.host);
  stop(); release(); await h.flush(); assert.equal(h.tasks.size, 0);
}
console.log("Visibility polling: cadence, pause, immediate resume, in-flight non-overlap, hidden initial state, cleanup passed");
