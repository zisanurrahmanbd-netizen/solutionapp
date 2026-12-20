import { supabase } from '../lib/supabase';
import { offlineQueue } from './offlineQueue';

export type PlanId = 'starter' | 'pro' | 'enterprise';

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
    id: 'enterprise',
    name: 'Enterprise',
    price: 'Custom',
    period: '',
    description: 'For large banks and multi-branch agencies.',
    features: ['Unlimited users', 'SSO & RBAC', 'Dedicated success manager', 'Custom integrations', 'SLA 99.9%'],
    durationDays: null,
    selfServe: false,
    ctaLabel: 'Contact sales',
    expiryLabel: 'Custom contract',
    limits: { users: null, cases: null },
  },
];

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
}

export interface ActivatePlanCustomer {
  agencyName?: string;
  contactEmail?: string;
  activatedBy?: string;
}

const STORAGE_KEY = 'recovery_workspace_subscription';
const CLOUD_KEY = 'workspace_subscription_v1';

export const DEFAULT_SUBSCRIPTION: WorkspaceSubscription = {
  planId: 'pro',
  planName: 'Pro',
  price: 'BDT 4,999',
  billingCycle: 'Monthly',
  startedAt: '2026-12-20T00:00:00+06:00',
  expiresAt: '2027-01-20T23:59:59+06:00',
  agencyName: 'Current workspace',
  updatedAt: '2026-12-20T00:00:00+06:00',
};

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

export function isSubscriptionExpired(subscription: WorkspaceSubscription | null | undefined, at: number = Date.now()): boolean {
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
  return getPlan(subscription.planId) || PLANS[1];
}

export async function fetchSubscription(): Promise<WorkspaceSubscription> {
  try {
    const { data, error } = await supabase
      .from('file_templates')
      .select('definition')
      .eq('template_key', CLOUD_KEY)
      .maybeSingle();
    if (!error && data?.definition) {
      const parsed = parseDefinition(data.definition);
      if (parsed) {
        cacheSubscription(parsed);
        return parsed;
      }
    }
  } catch (_) {}
  return getCachedSubscription() || DEFAULT_SUBSCRIPTION;
}

export async function activatePlan(planId: PlanId, customer: ActivatePlanCustomer = {}): Promise<WorkspaceSubscription> {
  const plan = getPlan(planId);
  if (!plan) throw new Error('Unknown plan.');
  if (!plan.selfServe || !plan.durationDays) {
    throw new Error('This plan needs a custom contract. Please contact our team to activate it.');
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);
  const subscription: WorkspaceSubscription = {
    planId: plan.id,
    planName: plan.name,
    price: plan.price,
    billingCycle: plan.durationDays === 14 ? '14-day trial' : 'Monthly',
    startedAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
    agencyName: customer.agencyName?.trim() || undefined,
    contactEmail: customer.contactEmail?.trim().toLowerCase() || undefined,
    activatedBy: customer.activatedBy?.trim() || undefined,
    updatedAt: now.toISOString(),
  };

  const result = await offlineQueue.run({
    kind: 'upsert',
    table: 'file_templates',
    rows: [{ template_key: CLOUD_KEY, definition: JSON.stringify(subscription), updated_at: subscription.updatedAt }],
    onConflict: 'template_key',
  });
  if (result.error) {
    throw new Error(`Could not save the plan to the cloud: ${result.error}`);
  }

  cacheSubscription(subscription);
  return subscription;
}
