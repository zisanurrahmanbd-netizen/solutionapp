import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  handlePaymentWebhook,
  type ProcessedPayment,
  type VerifiedPaymentEvent,
} from '../_shared/payment-webhook.ts';

const supabaseUrl = Deno.env.get('SUPABASE_URL');
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const webhookSecret = Deno.env.get('PAYMENT_WEBHOOK_SECRET');

const admin = supabaseUrl && serviceRoleKey
  ? createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;

async function processPayment(event: VerifiedPaymentEvent): Promise<ProcessedPayment> {
  if (!admin) {
    throw new Error('SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not available in the Edge Function.');
  }

  const { data, error } = await admin.rpc('process_verified_payment', {
    p_event_id: event.eventId,
    p_event_type: event.eventType,
    p_payment_reference: event.paymentReference,
    p_plan_id: event.planId,
    p_amount: event.amount,
    p_currency: event.currency,
    p_agency_name: event.agencyName,
    p_contact_email: event.email,
  });

  if (error) {
    const code = String(error.code || '');
    const message = String(error.message || '').toLowerCase();
    if (code === 'PGRST202' || code === '42883' || message.includes('could not find the function')) {
      throw new Error('Payment setup is missing. Run supabase_payment_webhook.sql in Supabase.');
    }
    throw new Error(error.message || 'Payment database function failed.');
  }

  const row = data as Record<string, unknown> | null;
  if (!row || typeof row.code !== 'string' || !row.code.trim()) {
    throw new Error('Payment database function returned no activation code.');
  }

  const durationDays = Number(row.durationDays);
  return {
    code: row.code,
    planId: typeof row.planId === 'string' ? row.planId : event.planId,
    durationDays: Number.isFinite(durationDays) ? durationDays : 30,
    validUntil: typeof row.validUntil === 'string' ? row.validUntil : new Date().toISOString(),
    duplicate: Boolean(row.duplicate),
    paymentReference: typeof row.paymentReference === 'string'
      ? row.paymentReference
      : event.paymentReference,
  };
}

Deno.serve((req) => handlePaymentWebhook(req, {
  webhookSecret,
  processPayment,
  logger: (message, error) => console.error(message, error ?? ''),
}));
