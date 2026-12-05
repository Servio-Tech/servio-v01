// One instance per resolved tenant/branch. No catalog, auth or order data is persisted.
export function createMenuImageCache(fetchImages, onResults = () => {}, { batchSize = 8, concurrency = 2, maxAge = 300_000, retryAfter = 15_000 } = {}) {
  const entries = new Map();
  const pending = new Map();
  const queue = [];
  let running = 0;
  let timer = null;
  let disposed = false;

  function peek(id) {
    const entry = entries.get(String(id));
    return entry && Date.now() - entry.time < (entry.error ? retryAfter : maxAge) ? entry : undefined;
  }

  function schedule() {
    if (!timer && !disposed) timer = setTimeout(() => { timer = null; drain(); }, 16);
  }

  function drain() {
    while (!disposed && running < concurrency && queue.length) {
      const jobs = queue.splice(0, batchSize);
      running += 1;
      Promise.resolve().then(() => fetchImages(jobs.map((job) => job.id))).then((rows) => {
        const byId = new Map((rows || []).map((row) => [String(row.id), row.image || null]));
        settle(jobs, byId, false);
      }, () => settle(jobs, new Map(), true)).finally(() => { running -= 1; drain(); });
    }
  }

  function settle(jobs, rows, error) {
    const updates = [];
    for (const job of jobs) {
      // A save/invalidation may have superseded this read while it was in flight.
      if (pending.get(job.id) !== job) { job.resolve(entries.get(job.id)); continue; }
      pending.delete(job.id);
      const entry = { image: rows.get(job.id) || null, error, time: Date.now() };
      if (!disposed) { entries.set(job.id, entry); updates.push({ id: job.id, ...entry }); }
      job.resolve(entry);
    }
    if (!disposed && updates.length) onResults(updates);
  }

  function load(id) {
    if (!id || disposed) return Promise.resolve({ image: null, error: true });
    id = String(id);
    const cached = peek(id);
    if (cached) return Promise.resolve(cached);
    if (pending.has(id)) return pending.get(id).promise;
    const job = { id };
    job.promise = new Promise((resolve) => { job.resolve = resolve; });
    pending.set(id, job);
    queue.push(job);
    schedule();
    return job.promise;
  }

  function prime(id, image) {
    id = String(id);
    const entry = { image: image || null, error: false, time: Date.now() };
    entries.set(id, entry);
    pending.delete(id);
  }

  function invalidate(id) {
    entries.delete(String(id));
    pending.delete(String(id));
  }

  function dispose() {
    disposed = true;
    if (timer) clearTimeout(timer);
    queue.splice(0).forEach((job) => job.resolve({ image: null, error: true }));
    pending.clear();
  }

  return { load, peek, prime, invalidate, dispose };
}

// Browsers retain fetched bytes; warm unique URLs at bounded concurrency so the
// first screen is not competing with dozens of full-size downloads.
const imageLoads = new Map();
const imageQueue = [];
let activeImages = 0;
const loadedSources = new Set();
export const isMenuImageLoaded = (src) => loadedSources.has(src);
export function markMenuImageLoaded(src) {
  if (!src) return;
  loadedSources.delete(src);
  loadedSources.add(src);
  if (loadedSources.size > 256) loadedSources.delete(loadedSources.values().next().value);
}
export function warmMenuImage(src) {
  if (!src || typeof Image === "undefined" || isMenuImageLoaded(src) || navigator.connection?.saveData) return;
  if (imageLoads.has(src)) return;
  imageLoads.set(src, true);
  imageQueue.push(src);
  const drain = () => {
    while (activeImages < 3 && imageQueue.length) {
      const url = imageQueue.shift();
      activeImages += 1;
      const image = new Image();
      image.decoding = "async";
      image.fetchPriority = "low";
      const done = (ok) => {
        if (ok) markMenuImageLoaded(url);
        imageLoads.delete(url);
        activeImages -= 1;
        image.onload = null;
        image.onerror = null;
        drain();
      };
      image.onload = () => done(true);
      image.onerror = () => done(false);
      image.src = url;
    }
  };
  drain();
}
