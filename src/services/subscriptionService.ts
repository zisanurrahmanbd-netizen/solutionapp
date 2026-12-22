import { supabase } from '../lib/supabase';

export type PlanId = 'starter' | 'pro' | 'premium' | 'custom';

export interface Plan {
  id: PlanId;
  name: string;
  price: string;
  period: string;
  description: string;
  features: string[];
  highlight?: boolean;
  /** Days until automatic lock. null means the plan is custom/contact sales. */
  durationDays: number | null;
  selfServe: boolean;
  ctaLabel: string;
  expiryLabel: string;
  limits: { users: number | null; cases: number | null };
}

export const PLANS: Plan[] = [
  {
    id: 'starter',
    name: 'Starter',
    price: 'BDT 0',
    period: '/ 14-day trial',
    description: 'Try the workspace free for 14 days.',
    features: ['Up to 5 users', '1,000 cases', 'Basic dashboard', 'Email support'],
    durationDays: 14,
    selfServe: true,
    ctaLabel: 'Start 14-day trial',
    expiryLabel: 'Auto-locks 14 days after activation',
    limits: { users: 5, cases: 1000 },
  },
  {
    id: 'pro',
    name: 'Pro',
    price: 'BDT 4,999',
    period: '/ month',
    description: 'For growing recovery agencies that need power.',
    features: ['Up to 25 users', 'Unlimited cases', 'Live agent tracking', 'Advanced reports', 'Priority support'],
    highlight: true,
    durationDays: 30,
    selfServe: true,
    ctaLabel: 'Choose Pro',
    expiryLabel: 'Auto-locks 30 days after activation',
    limits: { users: 25, cases: null },
  },
  {
    id: 'premium',
    name: 'Premium',
    price: 'Let\'s talk',
    period: '',
    description: 'For large teams that need every function.',
    features: ['Unlimited users', 'All functions', 'Role-based access', 'Priority support', 'Onboarding help'],
    durationDays: null,
    selfServe: false,
    ctaLabel: 'Contact sales',
    expiryLabel: 'Custom contract',
    limits: { users: null, cases: null },
  },
];

/** Fourth option in price lists and the company package picker. Not a workspace plan. */
export const CUSTOM_PLAN_CARD: Plan = {
  id: 'custom',
  name: 'Custom',
  price: 'Your deal',
  period: '',
  description: 'A package built for your company: price, users, files and functions.',
  features: ['You set the price', 'You set the user limit', 'You set the file limit', 'You pick the functions'],
  durationDays: null,
  selfServe: false,
  ctaLabel: 'Talk to sales',
  expiryLabel: 'Set by our team',
  limits: { users: null, cases: null },
};

export interface WorkspaceSubscription {
  planId: PlanId;
  planName: string;
  price: string;
  billingCycle: string;
  startedAt: string;
  expiresAt: string;
  agencyName?: string;
  contactEmail?: string;
  activatedBy?: string;
  updatedAt: string;
  /** Server-computed flag from Supabase (database time). */
  active?: boolean;
  /** Database time when the plan was read. */
  serverNow?: string;
}

export interface ActivatePlanCustomer {
  agencyName?: string;
  contactEmail?: string;
  activationCode?: string;
}

const STORAGE_KEY = 'recovery_workspace_subscription';
const LEGACY_CLOUD_KEY = 'workspace_subscription_v1';

// Fallback only, for when the server plan cannot be read. It is the free
// Starter trial that starts now. It is not a paid plan.
const defaultStart = new Date();
const defaultEnd = new Date(defaultStart.getTime() + 14 * 86400000);

export const DEFAULT_SUBSCRIPTION: WorkspaceSubscription = {
  planId: 'starter',
  planName: 'Starter',
  price: 'BDT 0',
  billingCycle: '14-day trial',
  startedAt: defaultStart.toISOString(),
  expiresAt: defaultEnd.toISOString(),
  agencyName: 'Current workspace',
  updatedAt: defaultStart.toISOString(),
};

// The database sends its own time. Use it for the local countdown so changing
// the device clock does not move the expiry lock. Supabase RLS still enforces
// the real lock on the server using now().
let serverClock: { serverNowMs: number; perfAt: number } | null = null;

function setServerClock(serverNow?: string | null): void {
  if (!serverNow) {
    serverClock = null;
    return;
  }
  const ms = new Date(serverNow).getTime();
  if (Number.isNaN(ms)) {
    serverClock = null;
    return;
  }
  serverClock = {
    serverNowMs: ms,
    perfAt: typeof performance !== 'undefined' ? performance.now() : Date.now(),
  };
}

export function getEstimatedServerNow(): number {
  if (!serverClock) return Date.now();
  const perfNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return serverClock.serverNowMs + (perfNow - serverClock.perfAt);
}

export function getPlan(planId: string | null | undefined): Plan | undefined {
  return PLANS.find((p) => p.id === planId);
}

function toIso(value: any): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function normalize(raw: any): WorkspaceSubscription | null {
  if (!raw || typeof raw !== 'object') return null;
  const plan = getPlan(raw.planId);
  if (!plan) return null;
  const startedAt = toIso(raw.startedAt);
  const expiresAt = toIso(raw.expiresAt);
  if (!startedAt || !expiresAt) return null;
  return {
    planId: plan.id,
    planName: typeof raw.planName === 'string' && raw.planName.trim() ? raw.planName : plan.name,
    price: typeof raw.price === 'string' && raw.price.trim() ? raw.price : plan.price,
    billingCycle: typeof raw.billingCycle === 'string' && raw.billingCycle.trim()
      ? raw.billingCycle
      : (plan.durationDays === 14 ? '14-day trial' : plan.selfServe ? 'Monthly' : 'Custom contract'),
    startedAt,
    expiresAt,
    agencyName: typeof raw.agencyName === 'string' ? raw.agencyName : undefined,
    contactEmail: typeof raw.contactEmail === 'string' ? raw.contactEmail : undefined,
    activatedBy: typeof raw.activatedBy === 'string' ? raw.activatedBy : undefined,
    updatedAt: toIso(raw.updatedAt) || new Date().toISOString(),
    active: typeof raw.active === 'boolean' ? raw.active : undefined,
    serverNow: typeof raw.serverNow === 'string' ? raw.serverNow : undefined,
  };
}

function parseDefinition(definition: any): WorkspaceSubscription | null {
  if (!definition) return null;
  try {
    const obj = typeof definition === 'string' ? JSON.parse(definition) : definition;
    return normalize(obj);
  } catch {
    return null;
  }
}

function isMissingRpcError(error: any): boolean {
  const code = String(error?.code || '');
  const message = String(error?.message || '').toLowerCase();
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    message.includes('could not find the function') ||
    (message.includes('does not exist') && message.includes('function'))
  );
}

export function getCachedSubscription(): WorkspaceSubscription | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return normalize(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function cacheSubscription(subscription: WorkspaceSubscription): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(subscription));
  } catch (_) {}
}

export function isSubscriptionExpired(
  subscription: WorkspaceSubscription | null | undefined,
  at: number = getEstimatedServerNow()
): boolean {
  if (!subscription) return false;
  const expiry = new Date(subscription.expiresAt).getTime();
  if (Number.isNaN(expiry)) return false;
  return expiry <= at;
}

export function formatExpiry(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getPlanForSubscription(subscription: WorkspaceSubscription): Plan {
  return getPlan(subscription.planId) || PLANS[0];
}

async function fetchLegacySubscription(): Promise<WorkspaceSubscription> {
  // Only used when the secure SQL migration has not been applied yet.
  try {
    const { data, error } = await supabase
      .from('file_templates')
      .select('definition')
      .eq('template_key', LEGACY_CLOUD_KEY)
      .maybeSingle();
    if (!error && data?.definition) {
      const parsed = parseDefinition(data.definition);
      if (parsed) {
        setServerClock(null);
        cacheSubscription(parsed);
        return parsed;
      }
    }
  } catch (_) {}
  return getCachedSubscription() || DEFAULT_SUBSCRIPTION;
}

async function fetchServerSubscription(): Promise<WorkspaceSubscription> {
  const { data, error } = await supabase.rpc('get_workspace_subscription');
  if (error) throw error;
  if (!data) {
    throw new Error('No workspace plan was found. Apply supabase_subscription_lock.sql in Supabase.');
  }
  const parsed = normalize(data);
  if (!parsed) {
    throw new Error('The server returned an invalid workspace plan.');
  }
  setServerClock(parsed.serverNow);
  cacheSubscription(parsed);
  return parsed;
}

/** UI read. Falls back to the last cached copy only if the server is unreachable. */
export async function fetchSubscription(): Promise<WorkspaceSubscription> {
  try {
    return await fetchServerSubscription();
  } catch (error: any) {
    if (isMissingRpcError(error)) return fetchLegacySubscription();
    return getCachedSubscription() || DEFAULT_SUBSCRIPTION;
  }
}

/**
 * Sign-in check. Requires the server plan. A cached or edited browser copy
 * cannot unlock the workspace. Falls back to legacy only before migration.
 */
export async function fetchSubscriptionStrict(): Promise<WorkspaceSubscription> {
  try {
    return await fetchServerSubscription();
  } catch (error: any) {
    if (isMissingRpcError(error)) return fetchLegacySubscription();
    throw error;
  }
}

/**
 * Plan changes go through a Supabase SECURITY DEFINER function and require a
 * one-time activation code issued by the trusted server after payment.
 */
export async function activatePlan(planId: PlanId, customer: ActivatePlanCustomer = {}): Promise<WorkspaceSubscription> {
  const plan = getPlan(planId);
  if (!plan) throw new Error('Unknown plan.');
  if (!plan.selfServe || !plan.durationDays) {
    throw new Error('This plan needs a custom contract. Please contact our team to activate it.');
  }

  const code = (customer.activationCode || '').trim();
  if (!code) {
    throw new Error('Enter the activation code you received after payment.');
  }

  const { data, error } = await supabase.rpc('activate_workspace_plan', {
    p_code: code,
    p_plan_id: plan.id,
    p_agency_name: (customer.agencyName || '').trim(),
    p_contact_email: (customer.contactEmail || '').trim().toLowerCase(),
  });

  if (error) {
    if (isMissingRpcError(error)) {
      throw new Error('Secure plan activation is not set up yet. Run supabase_subscription_lock.sql in Supabase.');
    }
    throw new Error(error.message || 'Could not activate the plan.');
  }

  const parsed = normalize(data);
  if (!parsed) {
    throw new Error('The server returned an invalid plan.');
  }
  setServerClock(parsed.serverNow);
  cacheSubscription(parsed);
  return parsed;
}
