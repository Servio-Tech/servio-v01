const PAYMENT_DRAFT_PREFIX = "servio.customerPaymentDraft.";
const FAILED_DRAFT_TTL_MS = 24 * 60 * 60 * 1000;
const ACTIVE_PAYMENT_STATUSES = new Set(["starting", "uncertain", "initiated"]);

function getStorage(storage) {
  if (storage) return storage;
  if (typeof window === "undefined") return null;
  try {
    if (window.localStorage) return window.localStorage;
  } catch {
    // Fall through to same-tab storage when persistent storage is blocked.
  }
  try { return window.sessionStorage; } catch { return null; }
}

function getPaymentDraftKey(slug) {
  const normalizedSlug = String(slug || "").trim().toLowerCase();
  return normalizedSlug ? `${PAYMENT_DRAFT_PREFIX}${encodeURIComponent(normalizedSlug)}` : "";
}

function getPaymentAttemptKey(slug) {
  const normalizedSlug = String(slug || "").trim();
  return normalizedSlug ? `servio.paymentAttempt.${normalizedSlug}` : "";
}

export function isActiveCustomerPaymentDraft(draft) {
  return Boolean(draft && ACTIVE_PAYMENT_STATUSES.has(draft.status));
}

export function matchesCustomerPaymentItems(cartItems, draftItems) {
  if (!Array.isArray(cartItems) || !Array.isArray(draftItems) || !cartItems.length || !draftItems.length) return false;
  try {
    return JSON.stringify(cartItems) === JSON.stringify(draftItems);
  } catch {
    return false;
  }
}

export function readCustomerPaymentDraft(slug, { storage, now = Date.now(), ignoreExpiration = false } = {}) {
  const key = getPaymentDraftKey(slug);
  const targetStorage = getStorage(storage);
  if (!key || !targetStorage) return null;

  try {
    const raw = targetStorage.getItem(key);
    if (!raw) return null;
    const draft = JSON.parse(raw);
    const updatedAt = Number(draft?.updatedAt);
    if (draft?.version !== 1 || !Array.isArray(draft?.items) || draft.items.length > 100 ||
        !Number.isFinite(updatedAt) || updatedAt > now + 60_000) {
      targetStorage.removeItem(key);
      return null;
    }

    // Keep unresolved attempts locked until the gateway confirms a terminal result.
    // Retain confirmed failures only briefly, to limit storage of customer notes.
    if (!ignoreExpiration && draft.status === "failed" && now - updatedAt > FAILED_DRAFT_TTL_MS) {
      targetStorage.removeItem(key);
      return null;
    }
    return draft;
  } catch {
    return null;
  }
}

export function saveCustomerPaymentDraft(slug, draft, { storage, now = Date.now() } = {}) {
  const key = getPaymentDraftKey(slug);
  const targetStorage = getStorage(storage);
  if (!key || !targetStorage || !draft || !Array.isArray(draft.items) || draft.items.length < 1 || draft.items.length > 100) return false;

  try {
    targetStorage.setItem(key, JSON.stringify({ ...draft, version: 1, updatedAt: now }));
    return true;
  } catch {
    return false;
  }
}

export function clearCustomerPaymentDraft(slug, orderId, { storage, now = Date.now(), expectedRequestId, expectedPaymentSessionId } = {}) {
  const key = getPaymentDraftKey(slug);
  const targetStorage = getStorage(storage);
  if (!key || !targetStorage) return false;

  try {
    const current = readCustomerPaymentDraft(slug, { storage: targetStorage, now, ignoreExpiration: true });
    if (orderId && current?.orderId !== orderId) return false;
    if (expectedRequestId && current?.requestId !== expectedRequestId) return false;
    if (expectedPaymentSessionId && current?.paymentSessionId !== expectedPaymentSessionId) return false;
    targetStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function clearCustomerPaymentAttempt(slug, expectedRequestId, { storage } = {}) {
  const key = getPaymentAttemptKey(slug);
  const targetStorage = getStorage(storage);
  if (!key || !targetStorage) return false;
  try {
    const current = JSON.parse(targetStorage.getItem(key) || "null");
    if (expectedRequestId && current?.requestId !== expectedRequestId) return false;
    targetStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
