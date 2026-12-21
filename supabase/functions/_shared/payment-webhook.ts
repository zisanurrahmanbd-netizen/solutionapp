// Shared webhook verification and validation. No Deno/Supabase imports here so
// the same logic can be checked with Node during local tests.

export const WEBHOOK_TOLERANCE_SECONDS = 300;
export const MAX_WEBHOOK_BODY_BYTES = 64 * 1024;

export const PAID_PLAN = {
  id: 'pro',
  amount: 4999,
  currency: 'BDT',
  durationDays: 30,
} as const;

export interface VerifiedPaymentEvent {
  eventId: string;
  eventType: 'payment.paid';
  paymentReference: string;
  planId: 'pro';
  amount: number;
  currency: 'BDT';
  agencyName: string;
  email: string;
}

export interface ProcessedPayment {
  code: string;
  planId: string;
  durationDays: number;
  validUntil: string;
  duplicate: boolean;
  paymentReference: string;
}

export type ProcessPayment = (event: VerifiedPaymentEvent) => Promise<ProcessedPayment>;

export interface WebhookHandlerConfig {
  webhookSecret: string | undefined;
  processPayment: ProcessPayment;
  now?: () => number;
  logger?: (message: string, error?: unknown) => void;
}

type ParseResult =
  | { ok: true; event: VerifiedPaymentEvent }
  | { ok: false; error: string };

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cleanString(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text || text.length > maxLength) return null;
  return text;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) return null;
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i += 1) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export async function signWebhookPayload(
  secret: string,
  timestamp: string,
  rawBody: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(`${timestamp}.${rawBody}`),
  );
  return bytesToHex(new Uint8Array(signature));
}

async function verifyWebhookSignature(
  secret: string,
  timestamp: string,
  rawBody: string,
  providedSignature: string,
): Promise<boolean> {
  const rawHex = providedSignature.startsWith('sha256=')
    ? providedSignature.slice('sha256='.length)
    : providedSignature;
  const signatureBytes = hexToBytes(rawHex);
  if (!signatureBytes) return false;

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  return crypto.subtle.verify(
    'HMAC',
    key,
    signatureBytes,
    new TextEncoder().encode(`${timestamp}.${rawBody}`),
  );
}

/**
 * Accepts the documented webhook contract:
 * { id, type: "payment.paid", data: { paymentId, planId, amount, currency,
 *   agencyName, email } }
 * Fields may also be placed at the top level (without `data`).
 */
export function parsePaidWebhookPayload(value: unknown): ParseResult {
  if (!isRecord(value)) {
    return { ok: false, error: 'Webhook body must be a JSON object.' };
  }

  const eventId = cleanString(value.id ?? value.eventId, 200);
  if (!eventId) {
    return { ok: false, error: 'A valid event id is required.' };
  }

  const eventType = cleanString(value.type ?? value.eventType, 100);
  if (eventType !== 'payment.paid') {
    return { ok: false, error: 'Only payment.paid events can issue an activation code.' };
  }

  const data = isRecord(value.data) ? value.data : value;

  const paymentReference = cleanString(
    data.paymentId ?? data.paymentReference ?? data.payment_reference,
    200,
  );
  if (!paymentReference) {
    return { ok: false, error: 'A valid payment reference is required.' };
  }

  const planId = cleanString(data.planId ?? data.plan_id, 40)?.toLowerCase();
  if (planId !== PAID_PLAN.id) {
    return { ok: false, error: 'Only the Pro plan can be activated by a payment webhook.' };
  }

  const rawAmount = data.amount;
  const amount = typeof rawAmount === 'number'
    ? rawAmount
    : typeof rawAmount === 'string' && rawAmount.trim() !== ''
      ? Number(rawAmount)
      : Number.NaN;
  if (!Number.isFinite(amount) || amount !== PAID_PLAN.amount) {
    return {
      ok: false,
      error: `Payment amount must match the Pro plan price (${PAID_PLAN.currency} ${PAID_PLAN.amount}).`,
    };
  }

  const currency = cleanString(data.currency, 10)?.toUpperCase();
  if (currency !== PAID_PLAN.currency) {
    return { ok: false, error: `Payment currency must be ${PAID_PLAN.currency}.` };
  }

  const agencyName = cleanString(data.agencyName ?? data.agency_name, 200);
  if (!agencyName) {
    return { ok: false, error: 'A valid agency name is required.' };
  }

  const email = cleanString(data.email ?? data.contactEmail ?? data.contact_email, 320)?.toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'A valid buyer email is required.' };
  }

  return {
    ok: true,
    event: {
      eventId,
      eventType: 'payment.paid',
      paymentReference,
      planId: PAID_PLAN.id,
      amount: PAID_PLAN.amount,
      currency: PAID_PLAN.currency,
      agencyName,
      email,
    },
  };
}

export async function handlePaymentWebhook(
  req: Request,
  config: WebhookHandlerConfig,
): Promise<Response> {
  const log = config.logger ?? ((message: string, error?: unknown) => console.error(message, error ?? ''));
  const nowMs = config.now ? config.now() : Date.now();

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed. Use POST.' }, 405);
  }

  const secret = config.webhookSecret;
  if (!secret || secret.length < 16) {
    log('PAYMENT_WEBHOOK_SECRET is missing or too short.');
    return jsonResponse({ error: 'Payment webhook is not configured.' }, 503);
  }

  const timestamp = req.headers.get('x-webhook-timestamp');
  const signature = req.headers.get('x-webhook-signature');
  if (!timestamp || !signature) {
    return jsonResponse({ error: 'Missing webhook signature headers.' }, 401);
  }

  if (!/^\d{10,11}$/.test(timestamp)) {
    return jsonResponse({ error: 'Invalid webhook timestamp.' }, 401);
  }

  const nowSeconds = Math.floor(nowMs / 1000);
  if (Math.abs(nowSeconds - Number(timestamp)) > WEBHOOK_TOLERANCE_SECONDS) {
    return jsonResponse({ error: 'Webhook timestamp is outside the allowed time window.' }, 401);
  }

  const rawBody = await req.text();
  if (new TextEncoder().encode(rawBody).length > MAX_WEBHOOK_BODY_BYTES) {
    return jsonResponse({ error: 'Webhook body is too large.' }, 413);
  }

  const signatureOk = await verifyWebhookSignature(secret, timestamp, rawBody, signature)
    .catch(() => false);
  if (!signatureOk) {
    return jsonResponse({ error: 'Invalid webhook signature.' }, 401);
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ error: 'Webhook body must be valid JSON.' }, 400);
  }

  const parsed = parsePaidWebhookPayload(body);
  if (!parsed.ok) {
    return jsonResponse({ error: parsed.error }, 400);
  }

  let result: ProcessedPayment;
  try {
    result = await config.processPayment(parsed.event);
  } catch (error) {
    log('Payment webhook processing failed.', error);
    return jsonResponse({ error: 'Could not process the payment.' }, 500);
  }

  if (!result || typeof result.code !== 'string' || !result.code.trim()) {
    log('Payment processor returned no activation code.');
    return jsonResponse({ error: 'Could not issue the activation code.' }, 500);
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
    delivery: 'Send activationCode to the buyer. The buyer enters it on the website.',
  }, 200);
}
