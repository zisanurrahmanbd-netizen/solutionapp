import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  getSslcommerzConfig,
  validateSslcommerzPayment,
} from '../_shared/sslcommerz.ts';
import { textResponse } from '../_shared/http.ts';

const supabaseUrl = Deno.env.get('SUPABASE_URL');
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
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

// SSLCommerz IPN listener. It sends a server-to-server POST (form encoded).
// We always validate with the SSLCommerz Order Validation API before issuing
// the activation code. Retries are safe: fulfill_payment_order returns the
// first code for an order that is already paid.
Deno.serve(async (req) => {
  if (req.method !== 'POST') return textResponse('Method not allowed', 405);
  if (!admin || !sslcommerz) {
    log('Payment IPN is not configured.');
    return textResponse('Not configured', 503);
  }

  let form: URLSearchParams;
  try {
    form = new URLSearchParams(await req.text());
  } catch {
    return textResponse('Bad request', 400);
  }

  const tranId = (form.get('tran_id') || '').trim();
  const status = (form.get('status') || '').toUpperCase();
  const valId = (form.get('val_id') || '').trim();

  if (!tranId) return textResponse('Missing order id', 400);

  if (status !== 'VALID' && status !== 'VALIDATED') {
    const mapped = status === 'CANCELLED' ? 'cancelled' : status === 'EXPIRED' ? 'expired' : 'failed';
    try {
      await admin.rpc('set_payment_order_status', { p_tran_id: tranId, p_status: mapped });
    } catch (err) {
      log('Could not close unpaid order.', err);
    }
    return textResponse('OK', 200);
  }

  if (!valId) return textResponse('Missing validation id', 400);

  let validation;
  try {
    validation = await validateSslcommerzPayment(sslcommerz, valId);
  } catch (err) {
    log('SSLCommerz validation request failed.', err);
    return textResponse('Validation unavailable', 502);
  }

  if (!validation.valid || validation.tranId !== tranId) {
    log('SSLCommerz validation failed.', validation);
    return textResponse('Invalid payment', 400);
  }

  const { error } = await admin.rpc('fulfill_payment_order', {
    p_tran_id: tranId,
    p_val_id: validation.valId,
    p_bank_tran_id: validation.bankTranId,
    p_amount: validation.amount,
    p_currency: validation.currency,
    p_card_type: validation.cardType,
  });

  if (error) {
    log('Could not fulfill paid order.', error);
    return textResponse('Could not process payment', 500);
  }

  return textResponse('OK', 200);
});
