import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  createSslcommerzSession,
  getSslcommerzConfig,
} from '../_shared/sslcommerz.ts';
import {
  cleanString,
  corsHeaders,
  isValidEmail,
  jsonResponse,
} from '../_shared/http.ts';

const supabaseUrl = Deno.env.get('SUPABASE_URL');
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const siteUrl = (Deno.env.get('SITE_URL') || 'https://zisanurrahmanbd-netizen.github.io/solutionapp').replace(/\/+$/, '');
const sslcommerz = getSslcommerzConfig(
  Deno.env.get('SSLCOMMERZ_STORE_ID'),
  Deno.env.get('SSLCOMMERZ_STORE_PASSWD'),
  Deno.env.get('SSLCOMMERZ_SANDBOX'),
);

const admin = supabaseUrl && serviceRoleKey
  ? createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;

function log(message: string, error?: unknown) {
  console.error(message, error ?? '');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed. Use POST.' }, 405);
  }

  if (!admin || !supabaseUrl) {
    log('Supabase service credentials are not available in the Edge Function.');
    return jsonResponse({ error: 'Online payment is not set up yet. Contact support to pay.' }, 503);
  }
  if (!sslcommerz) {
    log('SSLCommerz credentials are missing.');
    return jsonResponse({ error: 'Online payment is not set up yet. Contact support to pay.' }, 503);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'Request body must be valid JSON.' }, 400);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return jsonResponse({ error: 'Request body must be a JSON object.' }, 400);
  }

  const planId = cleanString(body.planId, 40)?.toLowerCase();
  const agencyName = cleanString(body.agencyName, 200);
  const email = cleanString(body.email, 320)?.toLowerCase();
  const phone = cleanString(body.phone, 30)?.replace(/[^0-9+]/g, '');

  if (!planId) return jsonResponse({ error: 'Choose a paid plan first.' }, 400);
  if (!agencyName) return jsonResponse({ error: 'Enter your agency name.' }, 400);
  if (!email || !isValidEmail(email)) return jsonResponse({ error: 'Enter a valid work email address.' }, 400);
  if (!phone || !/^\+?[0-9]{10,15}$/.test(phone)) {
    return jsonResponse({ error: 'Enter a valid mobile number (for example 01712345678).' }, 400);
  }

  const tranId = `rc_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`;

  const { data, error } = await admin.rpc('create_payment_order', {
    p_tran_id: tranId,
    p_plan_id: planId,
    p_agency_name: agencyName,
    p_contact_email: email,
  });

  if (error) {
    const code = String(error.code || '');
    const message = String(error.message || '');
    if (code === 'PGRST202' || code === '42883' || message.toLowerCase().includes('could not find the function')) {
      log('Payment setup is missing.', error);
      return jsonResponse({ error: 'Online payment is not set up yet. Contact support to pay.' }, 503);
    }
    return jsonResponse({ error: message || 'This plan cannot be paid online.' }, 400);
  }

  const order = data as Record<string, unknown> | null;
  if (!order || typeof order.tranId !== 'string' || !Number.isFinite(Number(order.amount))) {
    log('create_payment_order returned an invalid row.', data);
    return jsonResponse({ error: 'Could not create the payment order.' }, 500);
  }

  const functionsBase = `${supabaseUrl.replace(/\/+$/, '')}/functions/v1`;

  try {
    const session = await createSslcommerzSession(sslcommerz, {
      tranId: order.tranId,
      amount: Number(order.amount),
      currency: typeof order.currency === 'string' ? order.currency : 'BDT',
      planName: typeof order.planName === 'string' ? order.planName : 'Plan',
      agencyName: typeof order.agencyName === 'string' ? order.agencyName : agencyName,
      email: typeof order.email === 'string' ? order.email : email,
      phone,
      successUrl: `${functionsBase}/payment-return?result=success`,
      failUrl: `${functionsBase}/payment-return?result=failed`,
      cancelUrl: `${functionsBase}/payment-return?result=cancelled`,
      ipnUrl: `${functionsBase}/payment-ipn`,
    });

    return jsonResponse({
      ok: true,
      orderId: order.tranId,
      redirectUrl: session.gatewayPageUrl,
      planId: order.planId,
      planName: order.planName,
      amount: order.amount,
      currency: order.currency,
      siteUrl,
    }, 200);
  } catch (err) {
    log('Could not create the SSLCommerz session.', err);
    return jsonResponse({ error: 'Could not start the payment. Please try again.' }, 502);
  }
});
