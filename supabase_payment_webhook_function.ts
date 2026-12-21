// supabase/functions/payment-webhook/index.ts
import { createClient } from "npm:@supabase/supabase-js@2";

// supabase/functions/_shared/payment-webhook.ts
var WEBHOOK_TOLERANCE_SECONDS = 300;
var MAX_WEBHOOK_BODY_BYTES = 64 * 1024;
var PAID_PLAN = {
  id: "pro",
  amount: 4999,
  currency: "BDT",
  durationDays: 30
};
function jsonResponse(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function cleanString(value, maxLength) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || text.length > maxLength) return null;
  return text;
}
function hexToBytes(hex) {
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) return null;
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i += 1) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}
async function verifyWebhookSignature(secret, timestamp, rawBody, providedSignature) {
  const rawHex = providedSignature.startsWith("sha256=") ? providedSignature.slice("sha256=".length) : providedSignature;
  const signatureBytes = hexToBytes(rawHex);
  if (!signatureBytes) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"]
  );
  return crypto.subtle.verify(
    "HMAC",
    key,
    signatureBytes,
    new TextEncoder().encode(`${timestamp}.${rawBody}`)
  );
}
function parsePaidWebhookPayload(value) {
  if (!isRecord(value)) {
    return { ok: false, error: "Webhook body must be a JSON object." };
  }
  const eventId = cleanString(value.id ?? value.eventId, 200);
  if (!eventId) {
    return { ok: false, error: "A valid event id is required." };
  }
  const eventType = cleanString(value.type ?? value.eventType, 100);
  if (eventType !== "payment.paid") {
    return { ok: false, error: "Only payment.paid events can issue an activation code." };
  }
  const data = isRecord(value.data) ? value.data : value;
  const paymentReference = cleanString(
    data.paymentId ?? data.paymentReference ?? data.payment_reference,
    200
  );
  if (!paymentReference) {
    return { ok: false, error: "A valid payment reference is required." };
  }
  const planId = cleanString(data.planId ?? data.plan_id, 40)?.toLowerCase();
  if (planId !== PAID_PLAN.id) {
    return { ok: false, error: "Only the Pro plan can be activated by a payment webhook." };
  }
  const rawAmount = data.amount;
  const amount = typeof rawAmount === "number" ? rawAmount : typeof rawAmount === "string" && rawAmount.trim() !== "" ? Number(rawAmount) : Number.NaN;
  if (!Number.isFinite(amount) || amount !== PAID_PLAN.amount) {
    return {
      ok: false,
      error: `Payment amount must match the Pro plan price (${PAID_PLAN.currency} ${PAID_PLAN.amount}).`
    };
  }
  const currency = cleanString(data.currency, 10)?.toUpperCase();
  if (currency !== PAID_PLAN.currency) {
    return { ok: false, error: `Payment currency must be ${PAID_PLAN.currency}.` };
  }
  const agencyName = cleanString(data.agencyName ?? data.agency_name, 200);
  if (!agencyName) {
    return { ok: false, error: "A valid agency name is required." };
  }
  const email = cleanString(data.email ?? data.contactEmail ?? data.contact_email, 320)?.toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "A valid buyer email is required." };
  }
  return {
    ok: true,
    event: {
      eventId,
      eventType: "payment.paid",
      paymentReference,
      planId: PAID_PLAN.id,
      amount: PAID_PLAN.amount,
      currency: PAID_PLAN.currency,
      agencyName,
      email
    }
  };
}
async function handlePaymentWebhook(req, config) {
  const log = config.logger ?? ((message, error) => console.error(message, error ?? ""));
  const nowMs = config.now ? config.now() : Date.now();
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed. Use POST." }, 405);
  }
  const secret = config.webhookSecret;
  if (!secret || secret.length < 16) {
    log("PAYMENT_WEBHOOK_SECRET is missing or too short.");
    return jsonResponse({ error: "Payment webhook is not configured." }, 503);
  }
  const timestamp = req.headers.get("x-webhook-timestamp");
  const signature = req.headers.get("x-webhook-signature");
  if (!timestamp || !signature) {
    return jsonResponse({ error: "Missing webhook signature headers." }, 401);
  }
  if (!/^\d{10,11}$/.test(timestamp)) {
    return jsonResponse({ error: "Invalid webhook timestamp." }, 401);
  }
  const nowSeconds = Math.floor(nowMs / 1e3);
  if (Math.abs(nowSeconds - Number(timestamp)) > WEBHOOK_TOLERANCE_SECONDS) {
    return jsonResponse({ error: "Webhook timestamp is outside the allowed time window." }, 401);
  }
  const rawBody = await req.text();
  if (new TextEncoder().encode(rawBody).length > MAX_WEBHOOK_BODY_BYTES) {
    return jsonResponse({ error: "Webhook body is too large." }, 413);
  }
  const signatureOk = await verifyWebhookSignature(secret, timestamp, rawBody, signature).catch(() => false);
  if (!signatureOk) {
    return jsonResponse({ error: "Invalid webhook signature." }, 401);
  }
  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ error: "Webhook body must be valid JSON." }, 400);
  }
  const parsed = parsePaidWebhookPayload(body);
  if (!parsed.ok) {
    return jsonResponse({ error: parsed.error }, 400);
  }
  let result;
  try {
    result = await config.processPayment(parsed.event);
  } catch (error) {
    log("Payment webhook processing failed.", error);
    return jsonResponse({ error: "Could not process the payment." }, 500);
  }
  if (!result || typeof result.code !== "string" || !result.code.trim()) {
    log("Payment processor returned no activation code.");
    return jsonResponse({ error: "Could not issue the activation code." }, 500);
  }
  return jsonResponse({
    ok: true,
    duplicate: Boolean(result.duplicate),
    eventId: parsed.event.eventId,
    paymentReference: result.paymentReference || parsed.event.paymentReference,
    planId: result.planId || parsed.event.planId,
    durationDays: result.durationDays,
    validUntil: result.validUntil,
    activationCode: result.code,
    delivery: "Send activationCode to the buyer. The buyer enters it on the website."
  }, 200);
}

// supabase/functions/payment-webhook/index.ts
var supabaseUrl = Deno.env.get("SUPABASE_URL");
var serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
var webhookSecret = Deno.env.get("PAYMENT_WEBHOOK_SECRET");
var admin = supabaseUrl && serviceRoleKey ? createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false }
}) : null;
async function processPayment(event) {
  if (!admin) {
    throw new Error("SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not available in the Edge Function.");
  }
  const { data, error } = await admin.rpc("process_verified_payment", {
    p_event_id: event.eventId,
    p_event_type: event.eventType,
    p_payment_reference: event.paymentReference,
    p_plan_id: event.planId,
    p_amount: event.amount,
    p_currency: event.currency,
    p_agency_name: event.agencyName,
    p_contact_email: event.email
  });
  if (error) {
    const code = String(error.code || "");
    const message = String(error.message || "").toLowerCase();
    if (code === "PGRST202" || code === "42883" || message.includes("could not find the function")) {
      throw new Error("Payment setup is missing. Run supabase_payment_webhook.sql in Supabase.");
    }
    throw new Error(error.message || "Payment database function failed.");
  }
  const row = data;
  if (!row || typeof row.code !== "string" || !row.code.trim()) {
    throw new Error("Payment database function returned no activation code.");
  }
  const durationDays = Number(row.durationDays);
  return {
    code: row.code,
    planId: typeof row.planId === "string" ? row.planId : event.planId,
    durationDays: Number.isFinite(durationDays) ? durationDays : 30,
    validUntil: typeof row.validUntil === "string" ? row.validUntil : (/* @__PURE__ */ new Date()).toISOString(),
    duplicate: Boolean(row.duplicate),
    paymentReference: typeof row.paymentReference === "string" ? row.paymentReference : event.paymentReference
  };
}
Deno.serve((req) => handlePaymentWebhook(req, {
  webhookSecret,
  processPayment,
  logger: (message, error) => console.error(message, error ?? "")
}));
