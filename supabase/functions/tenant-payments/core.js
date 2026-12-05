import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { buildTapCustomer } from "./tapCustomer.js";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TRACKING_TOKEN = /^[0-9a-f]{64}$/;
const clientOptions = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...cors, "Content-Type": "application/json; charset=utf-8" },
});
const fail = (status, code, message) => json({ error: message, code }, status);
const asObject = (value) => Array.isArray(value) ? value[0] : value;
const validTapKey = (value) => typeof value === "string" && /^sk_[A-Za-z0-9_-]{16,}$/.test(value.trim());
const minorUnits = (value) => Math.round(Number(value) * 100);
const safeCurrency = (value) => ["SAR", "AED", "USD"].includes(String(value || "").toUpperCase());
const sha256Hex = async (value) => Array.from(
  new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))),
  (byte) => byte.toString(16).padStart(2, "0"),
).join("");
const hmacSha256Hex = async (secret, value) => {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value))),
    (byte) => byte.toString(16).padStart(2, "0")).join("");
};
const constantTimeEqual = (left, right) => {
  if (typeof left !== "string" || typeof right !== "string" || left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
};

async function handleTapWebhook(request, body, service, getSettings, fetchImpl) {
  const chargeId = String(body?.id || "");
  const sessionId = String(body?.reference?.transaction || "");
  const headerHash = String(request.headers.get("hashstring") || "").toLowerCase();
  if (!chargeId || !/^[0-9a-f]{64}$/.test(headerHash) || !safeCurrency(body?.currency) || !Number.isFinite(Number(body?.amount)))
    return fail(401, "INVALID_TAP_WEBHOOK", "Invalid webhook");

  let lookup = service.from("restaurant_payment_transactions")
    .select("id,tenant_id,order_id,charge_id,amount,currency,status");
  lookup = UUID.test(sessionId) ? lookup.eq("id", sessionId) : lookup.eq("charge_id", chargeId);
  const { data: transaction, error: lookupError } = await lookup.maybeSingle();
  if (lookupError || !transaction) return fail(404, "PAYMENT_NOT_FOUND", "Payment session not found");
  if (transaction.charge_id && transaction.charge_id !== chargeId) return fail(409, "CHARGE_MISMATCH", "Invalid webhook");
  if (minorUnits(body.amount) !== minorUnits(transaction.amount) || String(body.currency).toUpperCase() !== transaction.currency)
    return fail(409, "CHARGE_MISMATCH", "Invalid webhook");

  const { settings, error: settingsError } = await getSettings(transaction.tenant_id);
  if (settingsError || !validTapKey(settings?.api_key)) return fail(503, "WEBHOOK_UNAVAILABLE", "Webhook verification unavailable");
  const amount = Number(body.amount).toFixed(2);
  const gatewayReference = String(body.reference?.gateway || "");
  const paymentReference = String(body.reference?.payment || "");
  const status = String(body.status || "");
  const created = String(body.transaction?.created || "");
  const message = `x_id${chargeId}x_amount${amount}x_currency${String(body.currency).toUpperCase()}x_gateway_reference${gatewayReference}x_payment_reference${paymentReference}x_status${status}x_created${created}`;
  let expectedHash;
  try { expectedHash = await hmacSha256Hex(settings.api_key, message); }
  catch { return fail(503, "WEBHOOK_UNAVAILABLE", "Webhook verification unavailable"); }
  if (!constantTimeEqual(expectedHash, headerHash)) return fail(401, "INVALID_TAP_WEBHOOK", "Invalid webhook");

  let readResult;
  try { readResult = await readTapCharge(fetchImpl, settings.api_key, chargeId); }
  catch { return fail(503, "WEBHOOK_UNAVAILABLE", "Webhook verification unavailable"); }
  const charge = readResult.payload;
  if (!readResult.response.ok || !charge || String(charge.id || "") !== chargeId)
    return fail(503, "WEBHOOK_UNAVAILABLE", "Webhook verification unavailable");
  if (String(charge.reference?.transaction || "") !== transaction.id || String(charge.reference?.order || "") !== transaction.order_id ||
      minorUnits(charge.amount) !== minorUnits(transaction.amount) || String(charge.currency || "").toUpperCase() !== transaction.currency)
    return fail(409, "CHARGE_MISMATCH", "Invalid webhook");

  const chargeStatus = String(charge.status || "").toUpperCase();
  if (chargeStatus === "CAPTURED") {
    const result = await finishCaptured(service, { ...transaction, charge_id: chargeId }, charge);
    return result.ok ? json({ received: true }) : fail(503, "WEBHOOK_UNAVAILABLE", "Payment confirmation is being retried");
  }
  const failedStatuses = new Set(["ABANDONED", "CANCELLED", "FAILED", "DECLINED", "RESTRICTED", "VOID", "TIMEDOUT"]);
  if (failedStatuses.has(chargeStatus)) {
    const result = await finishFailed(service, { ...transaction, charge_id: chargeId });
    return result.ok ? json({ received: true }) : fail(503, "WEBHOOK_UNAVAILABLE", "Payment update is being retried");
  }
  return json({ received: true });
}

function allowedReturnOrigin(request) {
  const raw = request.headers.get("origin");
  if (!raw || raw === "null") return null;
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase();
    const local = host === "localhost" || host === "127.0.0.1";
    const servioVercel = host === "servio.vercel.app" || host === "servio-mvp.vercel.app" ||
      host === "tappo-mvp.vercel.app" ||
      (host.endsWith(".vercel.app") && /(^|\.)(servio|tappo)([-.]|$)/.test(host));
    const servioDomain = host === "servio.sa" || host.endsWith(".servio.sa");
    if ((!local && url.protocol !== "https:") || (!local && !servioVercel && !servioDomain)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

async function readTapCharge(fetchImpl, key, chargeId) {
  const response = await fetchImpl(`https://api.tap.company/v2/charges/${encodeURIComponent(chargeId)}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
  let payload = null;
  try { payload = await response.json(); } catch { /* response body is not trusted */ }
  return { response, payload };
}

async function tapKeyIsValid(fetchImpl, key) {
  const response = await fetchImpl("https://api.tap.company/v2/charges/list", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ limit: "1" }),
    signal: AbortSignal.timeout(12_000),
  });
  return response.ok;
}

async function finishCaptured(service, transaction, providerCharge) {
  const expectedAmount = minorUnits(transaction.amount);
  const actualAmount = minorUnits(providerCharge?.amount);
  const currency = String(providerCharge?.currency || "").toUpperCase();
  const chargeId = String(providerCharge?.id || "");
  if (!providerCharge || !chargeId || String(providerCharge.reference?.transaction || "") !== transaction.id ||
      String(providerCharge.reference?.order || "") !== transaction.order_id || !Number.isFinite(actualAmount) ||
      actualAmount !== expectedAmount || currency !== transaction.currency ||
      (transaction.charge_id && String(transaction.charge_id) !== chargeId)) {
    return { ok: false, code: "CHARGE_MISMATCH" };
  }
  const { data, error } = await service.rpc("finalize_restaurant_payment", {
    p_transaction_id: transaction.id,
    p_charge_id: chargeId,
    p_result: "captured",
  });
  const result = asObject(data);
  if (error || result?.status !== "captured") return { ok: false, code: "PAYMENT_FINALIZATION_FAILED" };
  return { ok: true, status: result.status };
}

async function finishFailed(service, transaction) {
  const { data, error } = await service.rpc("finalize_restaurant_payment", {
    p_transaction_id: transaction.id,
    p_charge_id: transaction.charge_id || null,
    p_result: "failed",
  });
  const result = asObject(data);
  if (error || !["failed", "captured"].includes(result?.status)) return { ok: false };
  return { ok: true, status: result.status };
}

export function createTenantPaymentsHandler({
  makeClient = createClient,
  env = (name) => Deno.env.get(name),
  fetchImpl = fetch,
  now = () => new Date().toISOString(),
} = {}) {
  return async function tenantPayments(request) {
    if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
    if (request.method !== "POST") return fail(405, "METHOD_NOT_ALLOWED", "Method not allowed");

    const url = env("SUPABASE_URL");
    const anonKey = env("SUPABASE_ANON_KEY");
    const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anonKey || !serviceKey) return fail(503, "NOT_CONFIGURED", "Service unavailable");

    let body;
    try { body = await request.json(); } catch { return fail(400, "INVALID_BODY", "Invalid request"); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return fail(400, "INVALID_BODY", "Invalid request");
    const service = makeClient(url, serviceKey, clientOptions);
    const action = body.action;

    const getTenantBySlug = async (slug) => {
      const { data, error } = await service.from("tenants").select("id,slug")
        .eq("slug", String(slug || "").trim().toLowerCase()).maybeSingle();
      if (error) return { tenant: null, error: true };
      return { tenant: data, error: false };
    };
    const getSettings = async (tenantId) => {
      const { data, error } = await service.from("restaurant_payment_settings")
        .select("restaurant_id,provider,api_key,is_active,require_payment_confirmation")
        .eq("restaurant_id", tenantId).maybeSingle();
      return { settings: data, error };
    };

    if (new URL(request.url).searchParams.get("action") === "tap-webhook")
      return handleTapWebhook(request, body, service, getSettings, fetchImpl);

    if (action === "public-config") {
      const slug = String(body.slug || "").trim().toLowerCase();
      if (!slug || slug.length > 100) return fail(400, "INVALID_STORE", "Invalid store");
      const { tenant, error: tenantError } = await getTenantBySlug(slug);
      if (tenantError) return fail(503, "SETTINGS_UNAVAILABLE", "Payment options unavailable");
      if (!tenant) return fail(404, "STORE_NOT_FOUND", "Store not found");
      const { settings, error } = await getSettings(tenant.id);
      if (error) return fail(503, "SETTINGS_UNAVAILABLE", "Payment options unavailable");
      const active = Boolean(settings?.is_active && validTapKey(settings?.api_key));
      return json({ available: active, required: Boolean(active && settings?.require_payment_confirmation), provider: "tap" });
    }

    if (["settings-get", "settings-save", "settings-test"].includes(action)) {
      const bearer = /^Bearer\s+([^\s]+)$/i.exec(request.headers.get("authorization") || "");
      if (!bearer) return fail(401, "INVALID_SESSION", "Authentication required");
      const userClient = makeClient(url, anonKey, {
        ...clientOptions,
        global: { headers: { Authorization: `Bearer ${bearer[1]}` } },
      });
      const { data: authData, error: authError } = await userClient.auth.getUser(bearer[1]);
      const actor = authData?.user;
      if (authError || !actor) return fail(401, "INVALID_SESSION", "Invalid session");
      const { data: profile, error: profileError } = await service.from("profiles")
        .select("tenant_id,role").eq("id", actor.id).maybeSingle();
      if (profileError || profile?.role !== "admin" || !profile.tenant_id)
        return fail(403, "ADMIN_REQUIRED", "Store administrator required");
      const { settings: existing, error: settingsError } = await getSettings(profile.tenant_id);
      if (settingsError) return fail(503, "SETTINGS_UNAVAILABLE", "Payment settings unavailable");

      if (action === "settings-get") {
        return json({
          provider: "tap",
          is_active: Boolean(existing?.is_active),
          require_payment_confirmation: Boolean(existing?.require_payment_confirmation),
          has_api_key: validTapKey(existing?.api_key),
        });
      }

      if (action === "settings-test") {
        const candidate = typeof body.api_key === "string" && body.api_key.trim()
          ? body.api_key.trim() : existing?.api_key;
        if (!validTapKey(candidate)) return fail(400, "KEY_REQUIRED", "Enter a valid Tap secret key");
        try {
          const ok = await tapKeyIsValid(fetchImpl, candidate);
          return ok
            ? json({ connected: true })
            : fail(422, "TAP_AUTH_FAILED", "Tap rejected the key; verify that it is a secret API key");
        } catch {
          return fail(503, "TAP_UNAVAILABLE", "Tap could not be reached; try again");
        }
      }

      const isActive = body.is_active === true;
      const requirePayment = body.require_payment_confirmation === true;
      const replacementKey = typeof body.api_key === "string" ? body.api_key.trim() : "";
      const key = replacementKey || existing?.api_key || null;
      if (replacementKey && !validTapKey(replacementKey)) return fail(400, "INVALID_KEY", "Tap secret key format is invalid");
      if (isActive && !validTapKey(key)) return fail(400, "KEY_REQUIRED", "Save a Tap secret key before activating payments");
      if (requirePayment && !isActive) return fail(400, "PAYMENT_NOT_ACTIVE", "Activate Tap before requiring online payment");
      if (isActive) {
        try {
          if (!await tapKeyIsValid(fetchImpl, key)) return fail(422, "TAP_AUTH_FAILED", "Tap rejected the key; verify that it is a secret API key");
        } catch {
          return fail(503, "TAP_UNAVAILABLE", "Tap could not be reached; try again");
        }
      }
      const { error } = await service.from("restaurant_payment_settings").upsert({
        restaurant_id: profile.tenant_id,
        provider: "tap",
        api_key: key,
        is_active: isActive,
        require_payment_confirmation: requirePayment,
        updated_at: now(),
      }, { onConflict: "restaurant_id" });
      if (error) return fail(503, "SAVE_FAILED", "Payment settings could not be saved");
      return json({
        saved: true,
        provider: "tap",
        is_active: isActive,
        require_payment_confirmation: requirePayment,
        has_api_key: validTapKey(key),
      });
    }

    if (action === "create-checkout") {
      const slug = String(body.slug || "").trim().toLowerCase();
      const requestId = String(body.request_id || "");
      const trackingToken = String(body.tracking_token || "");
      const tableNumber = String(body.table_number || "غير محدد").trim().slice(0, 80);
      const notes = String(body.notes || "").trim().slice(0, 500);
      const items = body.items;
      const customerName = String(body.customer_name || "").trim().slice(0, 120);
      const customerEmail = String(body.customer_email || "").trim().slice(0, 254);
      const branchSlug = String(body.branch_slug || "main").trim().toLowerCase().slice(0, 100);
      const returnOrigin = allowedReturnOrigin(request);
      if (!slug || slug.length > 100 || !UUID.test(requestId) || !TRACKING_TOKEN.test(trackingToken) ||
          !Array.isArray(items) || items.length < 1 || items.length > 100 ||
          (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) || !returnOrigin)
        return fail(400, "INVALID_CHECKOUT", "Some checkout information is invalid");

      const { tenant, error: tenantError } = await getTenantBySlug(slug);
      if (tenantError) return fail(503, "PAYMENT_UNAVAILABLE", "Online payment is temporarily unavailable");
      if (!tenant) return fail(404, "STORE_NOT_FOUND", "Store not found");
      const { settings, error: settingsError } = await getSettings(tenant.id);
      if (settingsError) return fail(503, "PAYMENT_UNAVAILABLE", "Online payment is temporarily unavailable");
      if (!settings?.is_active || settings.provider !== "tap" || !validTapKey(settings.api_key))
        return fail(409, "PAYMENT_NOT_ACTIVE", "Online payment is not available for this store");

      let created;
      const rpcParams = {
        p_slug: slug,
        p_items: items,
        p_total_price: Number(body.total_price) || 0,
        p_table_number: tableNumber,
        p_notes: notes || null,
        p_branch_slug: branchSlug,
        p_tracking_token: trackingToken,
        p_request_id: requestId,
      };
      const firstAttempt = await service.rpc("create_public_payment_order_with_tracking", rpcParams);
      if (!firstAttempt.error) created = asObject(firstAttempt.data);
      else if (firstAttempt.error.code === "23505") {
        const retry = await service.rpc("create_public_payment_order_with_tracking", rpcParams);
        if (!retry.error) created = asObject(retry.data);
        else return fail(409, "PAYMENT_REQUEST_CONFLICT", "This checkout could not be resumed; start a new checkout");
      } else {
        const message = String(firstAttempt.error.message || "");
        if (message.includes("ONLINE_PAYMENT_REQUIRED") || message.includes("PAYMENT_GATEWAY_NOT_ACTIVE"))
          return fail(409, "PAYMENT_NOT_ACTIVE", "Online payment is not available for this store");
        return fail(422, "ORDER_REJECTED", "The order could not be validated; refresh the menu and try again");
      }
      if (!created?.order_id || !created?.payment_session_id) return fail(503, "PAYMENT_UNCERTAIN", "Payment could not be started; retry with the same cart");
      const checkoutResponse = (status, checkoutUrl = null) => json({
        order_id: created.order_id,
        tracking_token: trackingToken,
        payment_session_id: created.payment_session_id,
        status,
        ...(checkoutUrl ? { checkout_url: checkoutUrl } : {}),
        created_at: created.created_at,
      });

      const { data: transaction, error: transactionError } = await service.from("restaurant_payment_transactions")
        .select("id,tenant_id,order_id,charge_id,checkout_url,amount,currency,status")
        .eq("id", created.payment_session_id).maybeSingle();
      if (transactionError || !transaction) return fail(503, "PAYMENT_UNCERTAIN", "Payment could not be started; retry with the same cart");
      if (transaction.status === "captured") {
        return json({ order_id: created.order_id, tracking_token: trackingToken, payment_session_id: transaction.id, status: "captured", created_at: created.created_at });
      }
      if (transaction.status === "failed") return checkoutResponse("failed");
      if (transaction.checkout_url) {
        return json({ order_id: created.order_id, tracking_token: trackingToken, payment_session_id: transaction.id, status: "initiated", checkout_url: transaction.checkout_url, created_at: created.created_at });
      }

      if (transaction.charge_id) {
        let recovery;
        try { recovery = await readTapCharge(fetchImpl, settings.api_key, transaction.charge_id); }
        catch { return fail(503, "PAYMENT_UNCERTAIN", "The existing Tap payment is being checked; retry shortly"); }
        const recoveredCharge = recovery.payload;
        if (!recovery.response.ok || !recoveredCharge || String(recoveredCharge.id || "") !== transaction.charge_id ||
            String(recoveredCharge.reference?.transaction || "") !== transaction.id ||
            String(recoveredCharge.reference?.order || "") !== transaction.order_id ||
            minorUnits(recoveredCharge.amount) !== minorUnits(transaction.amount) ||
            String(recoveredCharge.currency || "").toUpperCase() !== transaction.currency)
          return fail(503, "PAYMENT_UNCERTAIN", "The existing Tap payment is being checked; retry shortly");
        const recoveredStatus = String(recoveredCharge.status || "").toUpperCase();
        if (recoveredStatus === "CAPTURED") {
          const result = await finishCaptured(service, transaction, recoveredCharge);
          return result.ok
            ? json({ order_id: created.order_id, tracking_token: trackingToken, payment_session_id: transaction.id, status: "captured", created_at: created.created_at })
            : fail(503, "PAYMENT_UNCERTAIN", "Payment is being verified; refresh order tracking shortly");
        }
        const failedChargeStatuses = new Set(["ABANDONED", "CANCELLED", "FAILED", "DECLINED", "RESTRICTED", "VOID", "TIMEDOUT"]);
        if (failedChargeStatuses.has(recoveredStatus)) {
          const result = await finishFailed(service, transaction);
          if (result.ok && result.status === "captured") return checkoutResponse("captured");
          if (result.ok && result.status === "failed") return checkoutResponse("failed");
          return fail(503, "PAYMENT_UNCERTAIN", "Tap reported a failure but the order could not be updated; retry status verification");
        }
        const recoveredUrl = recoveredCharge.transaction?.url || recoveredCharge.transaction_url || null;
        if (!recoveredUrl) return fail(503, "PAYMENT_UNCERTAIN", "Tap started the payment but did not return a checkout link; retry shortly");
        const savedRecovery = await service.from("restaurant_payment_transactions")
          .update({ checkout_url: recoveredUrl, status: "initiated", updated_at: now() })
          .eq("id", transaction.id).in("status", ["creating", "initiated"]).select("id").maybeSingle();
        if (savedRecovery.error) return fail(503, "PAYMENT_UNCERTAIN", "The existing Tap payment could not be resumed; retry shortly");
        const { data: latestTransaction, error: latestError } = await service.from("restaurant_payment_transactions")
          .select("status,checkout_url,charge_id").eq("id", transaction.id).maybeSingle();
        if (latestError || !latestTransaction) return fail(503, "PAYMENT_UNCERTAIN", "The existing Tap payment could not be resumed; retry shortly");
        if (latestTransaction.status === "captured")
          return json({ order_id: created.order_id, tracking_token: trackingToken, payment_session_id: transaction.id, status: "captured", created_at: created.created_at });
        if (latestTransaction.status === "failed") return checkoutResponse("failed");
        if (latestTransaction.charge_id !== transaction.charge_id) return fail(503, "PAYMENT_UNCERTAIN", "The existing Tap payment could not be confirmed; retry shortly");
        return json({ order_id: created.order_id, tracking_token: trackingToken, payment_session_id: transaction.id, status: "initiated", checkout_url: latestTransaction.checkout_url || recoveredUrl, created_at: created.created_at });
      }

      const orderUrl = new URL(`/track/${encodeURIComponent(slug)}/${encodeURIComponent(created.order_id)}`, returnOrigin);
      orderUrl.searchParams.set("payment_session", transaction.id);
      if (tableNumber && tableNumber !== "غير محدد") orderUrl.searchParams.set("table", tableNumber);
      if (branchSlug) orderUrl.searchParams.set("branch", branchSlug);
      let tapResponse;
      try {
        tapResponse = await fetchImpl("https://api.tap.company/v2/charges/", {
          method: "POST",
          headers: { Authorization: `Bearer ${settings.api_key}`, "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            amount: Number(transaction.amount),
            currency: transaction.currency,
            customer: buildTapCustomer({ name: customerName, email: customerEmail, orderId: created.order_id }),
            source: { id: "src_all" },
            redirect: { url: orderUrl.toString() },
            post: { url: new URL("/functions/v1/tenant-payments?action=tap-webhook", url).toString() },
            reference: { transaction: transaction.id, order: created.order_id, idempotent: requestId },
            description: `Servio order ${created.order_id.slice(-8)}`,
          }),
          signal: AbortSignal.timeout(20_000),
        });
      } catch {
        return fail(503, "TAP_UNAVAILABLE", "Tap could not be reached; retry this checkout");
      }
      let charge;
      try { charge = await tapResponse.json(); } catch { charge = null; }
      if (!tapResponse.ok || !charge?.id) {
        if ([401, 403].includes(tapResponse.status)) {
          const result = await finishFailed(service, transaction);
          if (!result.ok) return fail(503, "PAYMENT_UNCERTAIN", "Payment status is being checked; retry shortly");
          return fail(422, "TAP_AUTH_FAILED", "Tap rejected this merchant key; contact the store administrator");
        }
        const tapErrorCode = String(charge?.response?.code || charge?.code || "").slice(0, 80);
        console.warn("Tap charge creation returned no charge", { status: tapResponse.status, code: tapErrorCode });
        if (tapResponse.status >= 400 && tapResponse.status < 500) {
          const result = await finishFailed(service, transaction);
          if (!result.ok) return fail(503, "PAYMENT_UNCERTAIN", "Payment status is being checked; retry shortly");
          return fail(422, "TAP_REQUEST_REJECTED", "Tap rejected the payment request; review the store payment configuration");
        }
        return fail(503, "TAP_UNAVAILABLE", "Tap could not start this payment; retry this checkout");
      }

      const createdChargeId = String(charge.id);
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(createdChargeId))
        return fail(503, "PAYMENT_UNCERTAIN", "Tap returned an invalid payment reference; retry shortly");
      let chargeRead;
      try { chargeRead = await readTapCharge(fetchImpl, settings.api_key, createdChargeId); }
      catch { return fail(503, "PAYMENT_UNCERTAIN", "Payment is being verified; retry shortly"); }
      charge = chargeRead.payload;
      if (!chargeRead.response.ok || !charge || String(charge.id || "") !== createdChargeId ||
          String(charge.reference?.transaction || "") !== transaction.id ||
          String(charge.reference?.order || "") !== transaction.order_id ||
          minorUnits(charge.amount) !== minorUnits(transaction.amount) ||
          String(charge.currency || "").toUpperCase() !== transaction.currency)
        return fail(503, "PAYMENT_UNCERTAIN", "Tap payment details could not be verified; retry shortly");

      const checkoutUrl = charge.transaction?.url || charge.transaction_url || null;
      const chargeStatus = String(charge.status || "").toUpperCase();
      const failedChargeStatuses = new Set(["ABANDONED", "CANCELLED", "FAILED", "DECLINED", "RESTRICTED", "VOID", "TIMEDOUT"]);
      if (failedChargeStatuses.has(chargeStatus)) {
        const failedTransaction = { ...transaction, charge_id: String(charge.id) };
        const result = await finishFailed(service, failedTransaction);
        if (result.ok && result.status === "captured") return checkoutResponse("captured");
        if (result.ok && result.status === "failed") return checkoutResponse("failed");
        return fail(503, "PAYMENT_UNCERTAIN", "Tap reported a failure but the order could not be updated; retry status verification");
      }

      const capturedCharge = charge;
      const updateResult = await service.from("restaurant_payment_transactions").update({
        charge_id: String(charge.id),
        checkout_url: checkoutUrl,
        status: "initiated",
        updated_at: now(),
      }).eq("id", transaction.id).in("status", ["creating", "initiated"])
        .or(`charge_id.is.null,charge_id.eq.${createdChargeId}`).select("id").maybeSingle();
      if (updateResult.error) return fail(503, "PAYMENT_UNCERTAIN", "Payment was created but could not be saved; retry this checkout");

      const { data: latestTransaction, error: latestTransactionError } = await service.from("restaurant_payment_transactions")
        .select("status,checkout_url,charge_id").eq("id", transaction.id).maybeSingle();
      if (latestTransactionError || !latestTransaction) return fail(503, "PAYMENT_UNCERTAIN", "Payment status could not be confirmed; refresh order tracking shortly");
      if (latestTransaction.status === "captured")
        return json({ order_id: created.order_id, tracking_token: trackingToken, payment_session_id: transaction.id, status: "captured", created_at: created.created_at });
      if (latestTransaction.status === "failed") return checkoutResponse("failed");
      if (latestTransaction.charge_id !== createdChargeId) return fail(503, "PAYMENT_UNCERTAIN", "Payment reference could not be confirmed; refresh order tracking shortly");

      if (chargeStatus === "CAPTURED") {
        const result = await finishCaptured(service, { ...transaction, charge_id: charge.id }, capturedCharge);
        if (!result.ok) return fail(503, "PAYMENT_UNCERTAIN", "Payment is being verified; refresh order tracking shortly");
        return json({ order_id: created.order_id, tracking_token: trackingToken, payment_session_id: transaction.id, status: "captured", created_at: created.created_at });
      }
      const savedCheckoutUrl = latestTransaction.checkout_url || checkoutUrl;
      if (!savedCheckoutUrl) return fail(503, "PAYMENT_UNCERTAIN", "Tap started the payment but did not return a checkout link; retry this checkout");
      return json({ order_id: created.order_id, tracking_token: trackingToken, payment_session_id: transaction.id, status: "initiated", checkout_url: savedCheckoutUrl, created_at: created.created_at });
    }

    if (action === "verify-payment") {
      const sessionId = String(body.payment_session_id || "");
      const orderId = String(body.order_id || "");
      const trackingToken = String(body.tracking_token || "");
      if (!UUID.test(sessionId) || !UUID.test(orderId) || !TRACKING_TOKEN.test(trackingToken))
        return fail(400, "INVALID_TRACKING", "Invalid payment tracking request");
      const { data: transaction, error: transactionError } = await service.from("restaurant_payment_transactions")
        .select("id,tenant_id,order_id,charge_id,amount,currency,status")
        .eq("id", sessionId).eq("order_id", orderId).maybeSingle();
      if (transactionError || !transaction) return fail(404, "PAYMENT_NOT_FOUND", "Payment session not found");
      const { data: order, error: orderError } = await service.from("orders")
        .select("id,tracking_token_hash,status,payment_status")
        .eq("id", orderId).eq("tenant_id", transaction.tenant_id).maybeSingle();
      if (orderError || !order || order.tracking_token_hash !== await sha256Hex(trackingToken))
        return fail(404, "PAYMENT_NOT_FOUND", "Payment session not found");
      if (transaction.status === "failed" && !transaction.charge_id) return json({ status: "failed" });
      if (transaction.status === "captured" && order.payment_status === "paid") return json({ status: "captured" });
      if (!transaction.charge_id) return json({ status: "pending" });

      const { settings, error: settingsError } = await getSettings(transaction.tenant_id);
      if (settingsError || !validTapKey(settings?.api_key)) return fail(503, "VERIFY_UNAVAILABLE", "Payment verification is temporarily unavailable");
      let readResult;
      try { readResult = await readTapCharge(fetchImpl, settings.api_key, transaction.charge_id); }
      catch { return fail(503, "VERIFY_UNAVAILABLE", "Payment verification is temporarily unavailable"); }
      if (!readResult.response.ok || !readResult.payload || String(readResult.payload.id || "") !== transaction.charge_id)
        return fail(503, "VERIFY_UNAVAILABLE", "Payment verification is temporarily unavailable");
      if (String(readResult.payload.reference?.transaction || "") !== transaction.id ||
          String(readResult.payload.reference?.order || "") !== transaction.order_id ||
          minorUnits(readResult.payload.amount) !== minorUnits(transaction.amount) ||
          String(readResult.payload.currency || "").toUpperCase() !== transaction.currency)
        return fail(409, "CHARGE_MISMATCH", "Payment details do not match this order");

      const status = String(readResult.payload.status || "").toUpperCase();
      if (status === "CAPTURED") {
        const result = await finishCaptured(service, transaction, readResult.payload);
        return result.ok ? json({ status: "captured" }) : fail(503, "VERIFY_UNAVAILABLE", "Payment is captured and order confirmation is being retried");
      }
      const failedStatuses = new Set(["ABANDONED", "CANCELLED", "FAILED", "DECLINED", "RESTRICTED", "VOID", "TIMEDOUT"]);
      if (failedStatuses.has(status)) {
        const result = await finishFailed(service, transaction);
        return result.ok
          ? json({ status: result.status })
          : fail(503, "VERIFY_UNAVAILABLE", "Payment status is being updated; refresh shortly");
      }
      return json({ status: "pending" });
    }

    return fail(400, "UNKNOWN_ACTION", "Unknown action");
  };
}
