// SSLCommerz hosted checkout helpers. No Deno/Supabase imports here.

export interface SslcommerzConfig {
  storeId: string;
  storePassword: string;
  sandbox: boolean;
}

export interface SslcommerzSessionInput {
  tranId: string;
  amount: number;
  currency: string;
  planName: string;
  agencyName: string;
  email: string;
  phone: string;
  successUrl: string;
  failUrl: string;
  cancelUrl: string;
  ipnUrl: string;
}

export interface SslcommerzValidation {
  valid: true;
  valId: string;
  tranId: string;
  amount: number;
  currency: string;
  bankTranId: string;
  cardType: string;
}

export interface SslcommerzInvalid {
  valid: false;
  reason: string;
}

export type SslcommerzValidationResult = SslcommerzValidation | SslcommerzInvalid;

const SESSION_URL_SANDBOX = 'https://sandbox.sslcommerz.com/gwprocess/v4/api.php';
const SESSION_URL_LIVE = 'https://securepay.sslcommerz.com/gwprocess/v4/api.php';
const VALIDATOR_URL_SANDBOX = 'https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php';
const VALIDATOR_URL_LIVE = 'https://securepay.sslcommerz.com/validator/api/validationserverAPI.php';

export function getSslcommerzConfig(
  storeId: string | undefined,
  storePassword: string | undefined,
  sandboxFlag: string | undefined,
): SslcommerzConfig | null {
  const id = (storeId || '').trim();
  const password = (storePassword || '').trim();
  if (!id || !password) return null;
  const flag = (sandboxFlag || 'true').trim().toLowerCase();
  const sandbox = flag !== 'false' && flag !== '0' && flag !== 'no';
  return { storeId: id, storePassword: password, sandbox };
}

function getSessionUrl(config: SslcommerzConfig): string {
  return config.sandbox ? SESSION_URL_SANDBOX : SESSION_URL_LIVE;
}

function getValidatorUrl(config: SslcommerzConfig): string {
  return config.sandbox ? VALIDATOR_URL_SANDBOX : VALIDATOR_URL_LIVE;
}

function isSslcommerzHost(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && /(^|\.)sslcommerz\.com$/i.test(parsed.hostname);
  } catch {
    return false;
  }
}

export async function createSslcommerzSession(
  config: SslcommerzConfig,
  input: SslcommerzSessionInput,
): Promise<{ gatewayPageUrl: string; raw: Record<string, unknown> }> {
  const body = new URLSearchParams({
    store_id: config.storeId,
    store_passwd: config.storePassword,
    total_amount: input.amount.toFixed(2),
    currency: input.currency,
    tran_id: input.tranId,
    success_url: input.successUrl,
    fail_url: input.failUrl,
    cancel_url: input.cancelUrl,
    ipn_url: input.ipnUrl,
    shipping_method: 'NO',
    product_name: `RecoveryCORE ${input.planName} plan`,
    product_category: 'software',
    product_profile: 'general',
    cus_name: input.agencyName,
    cus_email: input.email,
    cus_phone: input.phone,
    cus_add1: 'N/A',
    cus_city: 'Dhaka',
    cus_country: 'Bangladesh',
    value_a: input.tranId,
  });

  const response = await fetch(getSessionUrl(config), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const text = await response.text();
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`SSLCommerz session returned a non-JSON response (HTTP ${response.status}).`);
  }

  const status = String(data.status || '').toUpperCase();
  const gatewayPageUrl = typeof data.GatewayPageURL === 'string' ? data.GatewayPageURL.trim() : '';
  if (status !== 'SUCCESS' || !gatewayPageUrl || !isSslcommerzHost(gatewayPageUrl)) {
    const reason = String(data.failedreason || data.error || 'Could not create the checkout session.');
    throw new Error(reason);
  }

  return { gatewayPageUrl, raw: data };
}

export async function validateSslcommerzPayment(
  config: SslcommerzConfig,
  valId: string,
): Promise<SslcommerzValidationResult> {
  const cleanValId = (valId || '').trim();
  if (!cleanValId) return { valid: false, reason: 'Missing validation id.' };

  const url = new URL(getValidatorUrl(config));
  url.searchParams.set('val_id', cleanValId);
  url.searchParams.set('store_id', config.storeId);
  url.searchParams.set('store_passwd', config.storePassword);
  url.searchParams.set('format', 'json');
  url.searchParams.set('v', '1');

  const response = await fetch(url.toString(), { method: 'GET' });
  const text = await response.text();
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text);
  } catch {
    return { valid: false, reason: `Validation returned a non-JSON response (HTTP ${response.status}).` };
  }

  const status = String(data.status || '').toUpperCase();
  if (status !== 'VALID' && status !== 'VALIDATED') {
    return { valid: false, reason: String(data.error || data.status || 'Payment is not valid.') };
  }

  const amount = Number(data.amount);
  const tranId = typeof data.tran_id === 'string' ? data.tran_id : '';
  const currency = typeof data.currency === 'string' ? data.currency.toUpperCase() : '';
  if (!Number.isFinite(amount) || !tranId || !currency) {
    return { valid: false, reason: 'Validation response is missing amount, order, or currency.' };
  }

  return {
    valid: true,
    valId: typeof data.val_id === 'string' && data.val_id ? data.val_id : cleanValId,
    tranId,
    amount,
    currency,
    bankTranId: typeof data.bank_tran_id === 'string' ? data.bank_tran_id : '',
    cardType: typeof data.card_type === 'string' ? data.card_type : '',
  };
}
