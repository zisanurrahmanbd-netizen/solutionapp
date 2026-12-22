import { supabase } from '../lib/supabase';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../lib/supabase';
import type { Plan, PlanId } from './subscriptionService';

export interface PaymentStatus {
  orderId: string;
  status: 'pending' | 'paid' | 'failed' | 'cancelled' | 'expired';
  planId: PlanId;
  planName: string;
  amount: number;
  currency: string;
  agencyName: string;
  activationCode: string | null;
  validUntil: string | null;
}

export interface PendingPayment {
  orderId: string;
  planId: string;
  agencyName: string;
  email: string;
  createdAt: string;
}

const PENDING_KEY = 'recovery_pending_payment';

export function parsePlanAmount(price: string): number {
  const digits = price.replace(/[^0-9.]/g, '');
  const value = Number(digits);
  return Number.isFinite(value) ? value : 0;
}

export function isPaidSelfServePlan(plan: Plan): boolean {
  return plan.selfServe && plan.durationDays !== null && parsePlanAmount(plan.price) > 0;
}

export function savePendingPayment(payment: PendingPayment): void {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(payment));
  } catch (_) {}
}

export function getPendingPayment(): PendingPayment | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed as PendingPayment;
  } catch {
    return null;
  }
}

export function clearPendingPayment(): void {
  try {
    localStorage.removeItem(PENDING_KEY);
  } catch (_) {}
}

export function readPaymentReturn(): { result: string; orderId: string } | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const payment = params.get('payment');
  const order = params.get('order');
  if (!payment) return null;
  return { result: payment, orderId: order || '' };
}

export async function startPlanPayment(input: {
  planId: PlanId;
  agencyName: string;
  email: string;
  phone: string;
}): Promise<{ orderId: string; redirectUrl: string; planName?: string; amount?: number; currency?: string }> {
  const response = await fetch(`${SUPABASE_URL}/functions/v1/create-checkout`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    },
    body: JSON.stringify({
      planId: input.planId,
      agencyName: input.agencyName,
      email: input.email,
      phone: input.phone,
    }),
  });

  let data: any = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok || !data?.redirectUrl || !data?.orderId) {
    if (response.status === 404 || response.status === 503) {
      throw new Error('Online payment is not set up yet. Contact support to pay.');
    }
    throw new Error(typeof data?.error === 'string' ? data.error : 'Could not start the payment. Please try again.');
  }

  return {
    orderId: String(data.orderId),
    redirectUrl: String(data.redirectUrl),
    planName: typeof data.planName === 'string' ? data.planName : undefined,
    amount: typeof data.amount === 'number' ? data.amount : undefined,
    currency: typeof data.currency === 'string' ? data.currency : undefined,
  };
}

export async function fetchPaymentStatus(orderId: string, email: string): Promise<PaymentStatus> {
  if (!orderId.trim() || !email.trim()) {
    throw new Error('Enter the order number and the email used at checkout.');
  }

  const { data, error } = await supabase.rpc('get_payment_order_status', {
    p_tran_id: orderId,
    p_email: email,
  });

  if (error) {
    const code = String(error.code || '');
    const message = String(error.message || '').toLowerCase();
    if (code === 'PGRST202' || code === '42883' || message.includes('could not find the function')) {
      throw new Error('Online payment is not set up yet. Contact support to pay.');
    }
    throw new Error(error.message || 'Could not check the payment.');
  }

  const row = typeof data === 'string' ? JSON.parse(data) : data;
  if (!row || typeof row !== 'object') {
    throw new Error('The server returned an invalid payment status.');
  }

  return row as PaymentStatus;
}
