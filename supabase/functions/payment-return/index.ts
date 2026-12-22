import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  getSslcommerzConfig,
  validateSslcommerzPayment,
} from '../_shared/sslcommerz.ts';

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

// SSLCommerz posts the buyer's browser here after payment (success, fail or
// cancel). We validate and issue the code, then redirect to the static site.
// The payment-ipn function does the same server-to-server; both are idempotent.
Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  const url = new URL(req.url);
  const result = (url.searchParams.get('result') || 'failed').toLowerCase();

  let form: URLSearchParams;
  try {
    form = new URLSearchParams(await req.text());
  } catch {
    form = new URLSearchParams();
  }
  const tranId = (form.get('tran_id') || '').trim();

  const redirect = (payment: string) => {
    const query = new URLSearchParams({ payment });
    if (tranId) query.set('order', tranId);
    return new Response(null, {
      status: 303,
      headers: {
        Location: `${siteUrl}/?${query.toString()}#pricing`,
        'Cache-Control': 'no-store',
      },
    });
  };

  if (!tranId) return redirect('error');

  if (result === 'failed' || result === 'cancelled') {
    if (admin) {
      try {
        await admin.rpc('set_payment_order_status', {
          p_tran_id: tranId,
          p_status: result === 'cancelled' ? 'cancelled' : 'failed',
        });
      } catch (err) {
        log('Could not close unpaid order.', err);
      }
    }
    return redirect(result);
  }

  if (!admin || !sslcommerz) {
    log('Payment return is not configured.');
    return redirect('error');
  }

  const status = (form.get('status') || '').toUpperCase();
  const valId = (form.get('val_id') || '').trim();
  if ((status !== 'VALID' && status !== 'VALIDATED') || !valId) {
    return redirect('failed');
  }

  try {
    const validation = await validateSslcommerzPayment(sslcommerz, valId);
    if (!validation.valid || validation.tranId !== tranId) {
      log('SSLCommerz validation failed on return.', validation);
      return redirect('failed');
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
      log('Could not fulfill paid order on return.', error);
      // Keep the order open. The IPN may complete it; the site polls status.
      return redirect('pending');
    }

    return redirect('success');
  } catch (err) {
    log('Payment return processing failed.', err);
    return redirect('pending');
  }
});
