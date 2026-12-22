import { supabase } from '../lib/supabase';
import { PlanId, Plan, getPlan } from './subscriptionService';

/**
 * Multi-company support.
 *
 * Each company owns a set of recovery files and runs on a plan (Starter, Pro,
 * Premium, Custom). The plan decides which modules the company can use and
 * when the company locks.
 *
 * Storage:
 * - Local cache: localStorage (works offline).
 * - Cloud copy: Supabase table `companies` (see supabase_companies.sql).
 * - File ownership: cases carry `extra_attributes.company_id`. Legacy cases
 *   with no company tag belong to the default company (id 1, UCCL).
 */

export const DEFAULT_COMPANY_ID = 1;
const COMPANIES_KEY = 'recovery_companies_v1';
const ACTIVE_COMPANY_KEY = 'recovery_active_company_id';
const OWNER_WRITE_KEY = 'recovery_owner_write_key_v1';

export type CompanyStatus = 'active' | 'inactive';

export interface Company {
  id: number;
  name: string;
  code: string;
  planId: PlanId;
  startedAt: string;
  expiresAt: string;
  contactEmail?: string;
  phone?: string;
  status: CompanyStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  /** Custom package only: price text, max users (null = unlimited), max files (null = unlimited), allowed functions. */
  customPrice?: string;
  customUserLimit?: number | null;
  customFileLimit?: number | null;
  customModules?: AppModule[];
}

export type AppModule =
  | 'dashboard'
  | 'powerbi'
  | 'agent_profiles'
  | 'cases'
  | 'file_export'
  | 'bulk_messages'
  | 'map'
  | 'workhub'
  | 'excel_upload'
  | 'contacts'
  | 'reports_perf'
  | 'reports_expiry'
  | 'reports_legal'
  | 'cash_collected'
  | 'billing'
  | 'companies'
  | 'team'
  | 'device_logins';

export const MODULE_LABELS: Record<AppModule, string> = {
  dashboard: 'Dashboard',
  powerbi: 'Graphs & Analytics',
  agent_profiles: 'Agent Profiles',
  cases: 'Bank & MNC Files',
  file_export: 'File Update Export',
  bulk_messages: 'Bulk Messages',
  map: 'Live Agent Map',
  workhub: 'WorkHub (HR)',
  excel_upload: 'Daily File Upload',
  contacts: 'Bank Contacts',
  reports_perf: 'Agent Performance',
  reports_expiry: 'Expiry Tracker',
  reports_legal: 'Legal & Flagged Cases',
  cash_collected: 'Total Cash Collected',
  billing: 'Plans & Billing',
  companies: 'Companies & Plans',
  team: 'Team Management',
  device_logins: 'Device Logins & Activity',
};

export const ALL_MODULES: AppModule[] = Object.keys(MODULE_LABELS) as AppModule[];

/** Functions a company package can include. Companies & Plans and Plans & Billing are owner-only. */
export const COMPANY_MODULES: AppModule[] = ALL_MODULES.filter(
  (m) => m !== 'companies' && m !== 'billing',
);

const STARTER_MODULES: AppModule[] = [
  'dashboard',
  'cases',
  'file_export',
  'excel_upload',
  'contacts',
  'reports_expiry',
  'cash_collected',
  'billing',
  'companies',
  'team',
];

const PRO_MODULES: AppModule[] = [...ALL_MODULES];

export const PLAN_MODULES: Record<PlanId, AppModule[]> = {
  starter: STARTER_MODULES,
  pro: PRO_MODULES,
  premium: PRO_MODULES,
  custom: [],
};

export function getModulesForPlan(planId: PlanId | string | null | undefined): AppModule[] {
  if (planId === 'starter') return PLAN_MODULES.starter;
  if (planId === 'premium') return PLAN_MODULES.premium;
  if (planId === 'custom') return PLAN_MODULES.custom;
  return PLAN_MODULES.pro;
}

/** Functions that a company can use. Custom packages use their own function list. */
export function getCompanyModules(company: Company | null | undefined): AppModule[] {
  if (!company) return [];
  if (company.planId === 'custom') {
    return (company.customModules || []).filter((m): m is AppModule => COMPANY_MODULES.includes(m));
  }
  return getModulesForPlan(company.planId).filter((m) => m !== 'companies' && m !== 'billing');
}

/** Package details for a company, including the Custom package. */
export function getCompanyPlan(company: Company | null | undefined): Plan {
  if (company?.planId === 'custom') {
    const base = getPlan('starter')!;
    return {
      ...base,
      id: 'custom',
      name: 'Custom',
      price: company.customPrice || 'Custom',
      period: '',
      description: 'Custom package set by the provider.',
      features: [],
      durationDays: null,
      selfServe: false,
      ctaLabel: 'Contact sales',
      expiryLabel: 'Custom package',
      limits: { users: company.customUserLimit ?? null, cases: company.customFileLimit ?? null },
    };
  }
  return getPlan(company?.planId) || getPlan('starter')!;
}

export function isModuleInPlan(module: AppModule, planId: PlanId | string | null | undefined): boolean {
  return getModulesForPlan(planId).includes(module);
}

function toIso(value: any, fallback: string): string {
  if (!value) return fallback;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? fallback : date.toISOString();
}

function normalizeModules(raw: any): AppModule[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<AppModule>();
  raw.forEach((value) => {
    if (typeof value === 'string' && COMPANY_MODULES.includes(value as AppModule)) {
      seen.add(value as AppModule);
    }
  });
  return Array.from(seen);
}

function normalizeCompany(raw: any): Company | null {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name || '').trim();
  if (!name) return null;
  const rawPlan = raw.planId ?? raw.plan_id;
  const planId: PlanId = rawPlan === 'starter' || rawPlan === 'premium' || rawPlan === 'pro' || rawPlan === 'custom'
    ? rawPlan
    : 'starter';
  const now = new Date().toISOString();
  const toLimit = (value: any): number | null => {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
  };
  return {
    id: Number(raw.id) || Date.now(),
    name,
    code: String(raw.code || name.replace(/[^A-Za-z0-9]/g, '').slice(0, 12) || 'COMP').toUpperCase(),
    planId,
    startedAt: toIso(raw.startedAt ?? raw.started_at, now),
    expiresAt: toIso(raw.expiresAt ?? raw.expires_at, new Date(Date.now() + 14 * 86400000).toISOString()),
    contactEmail: raw.contactEmail ?? raw.contact_email ? String(raw.contactEmail ?? raw.contact_email) : undefined,
    phone: raw.phone ? String(raw.phone) : undefined,
    status: raw.status === 'inactive' ? 'inactive' : 'active',
    notes: raw.notes ? String(raw.notes) : undefined,
    createdAt: toIso(raw.createdAt ?? raw.created_at, now),
    updatedAt: toIso(raw.updatedAt ?? raw.updated_at, now),
    customPrice: planId === 'custom' ? String(raw.customPrice ?? raw.custom_price ?? '').trim() || undefined : undefined,
    customUserLimit: planId === 'custom' ? toLimit(raw.customUserLimit ?? raw.custom_user_limit) : undefined,
    customFileLimit: planId === 'custom' ? toLimit(raw.customFileLimit ?? raw.custom_file_limit) : undefined,
    customModules: planId === 'custom' ? normalizeModules(raw.customModules ?? raw.custom_modules) : undefined,
  };
}

function seedCompany(): Company {
  const now = new Date().toISOString();
  return {
    id: DEFAULT_COMPANY_ID,
    name: 'UCCL',
    code: 'UCCL',
    planId: 'pro',
    startedAt: '2026-12-20T00:00:00+06:00',
    expiresAt: '2027-01-20T23:59:59+06:00',
    contactEmail: '',
    status: 'active',
    notes: 'Default company. Existing files belong to this company.',
    createdAt: now,
    updatedAt: now,
  };
}

function readLocal(): Company[] {
  try {
    const raw = localStorage.getItem(COMPANIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeCompany).filter((c): c is Company => !!c);
  } catch (_) {
    return [];
  }
}

function writeLocal(list: Company[]): void {
  try {
    localStorage.setItem(COMPANIES_KEY, JSON.stringify(list));
  } catch (_) {}
}

let companies: Company[] = (() => {
  const local = readLocal();
  if (local.length > 0) return local;
  const seeded = [seedCompany()];
  writeLocal(seeded);
  return seeded;
})();

// When set, the app shows only this company (company users). Null = the software owner.
let companyScopeId: number | null = null;

const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((cb) => {
    try { cb(); } catch (_) {}
  });
}

export function subscribeCompanies(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/**
 * Owner write key. Only the seller holds it. The app sends it with each
 * company save/delete. Supabase refuses writes without the correct key.
 * It stays on this device only and is never written to the code.
 */
export function getOwnerWriteKey(): string {
  try {
    return (localStorage.getItem(OWNER_WRITE_KEY) || '').trim();
  } catch (_) {
    return '';
  }
}

export function setOwnerWriteKey(key: string): void {
  try {
    const clean = key.trim();
    if (clean) localStorage.setItem(OWNER_WRITE_KEY, clean);
    else localStorage.removeItem(OWNER_WRITE_KEY);
  } catch (_) {}
}

export function hasOwnerWriteKey(): boolean {
  return !!getOwnerWriteKey();
}

function companyWriteError(message: string | undefined, code?: string): Error {
  const msg = String(message || '');
  if (code === 'PGRST202' || code === '42883' || /could not find the function/i.test(msg)) {
    return new Error('Company owner lock is not set up. Run supabase_companies_owner_lock.sql in Supabase.');
  }
  return new Error(msg || 'Could not save the company.');
}

/** Pull the shared company list from Supabase (read-only, safe if not set up yet). */
async function syncCompaniesFromCloud(): Promise<void> {
  try {
    const { data, error } = await supabase.from('companies').select('*');
    if (error || !Array.isArray(data)) return;
    const remote = data.map(normalizeCompany).filter((c): c is Company => !!c);
    if (remote.length === 0) return;
    const merged = new Map<number, Company>();
    companies.forEach((c) => merged.set(c.id, c));
    remote.forEach((c) => merged.set(c.id, c));
    const next = Array.from(merged.values()).sort((a, b) => a.id - b.id);
    if (JSON.stringify(next) !== JSON.stringify(companies)) {
      companies = next;
      writeLocal(companies);
      emit();
    }
  } catch (_) {}
}

if (typeof window !== 'undefined') {
  syncCompaniesFromCloud();
}

export function getCompanies(): Company[] {
  if (companyScopeId !== null) {
    return companies.filter((c) => c.id === companyScopeId);
  }
  return [...companies].sort((a, b) => a.id - b.id);
}

/**
 * Limit the app to one company. Called for company users (owner, manager,
 * agent). Pass null for the software owner to see all companies again.
 */
export function setCompanyScope(id: number | null): void {
  const next = id === null ? null : Number(id);
  if (companyScopeId === next) return;
  companyScopeId = next;
  emit();
}

export function getCompanyScope(): number | null {
  return companyScopeId;
}

export function getCompanyById(id: number | null | undefined): Company | undefined {
  return companies.find((c) => c.id === Number(id));
}

export function getActiveCompanyId(): number {
  if (companyScopeId !== null && companies.some((c) => c.id === companyScopeId)) {
    return companyScopeId;
  }
  try {
    const raw = localStorage.getItem(ACTIVE_COMPANY_KEY);
    const id = Number(raw);
    if (Number.isFinite(id) && id > 0 && companies.some((c) => c.id === id)) return id;
  } catch (_) {}
  return companies[0]?.id ?? DEFAULT_COMPANY_ID;
}

export function setActiveCompanyId(id: number): void {
  const company = getCompanyById(id);
  if (!company) return;
  if (companyScopeId !== null && company.id !== companyScopeId) return;
  try { localStorage.setItem(ACTIVE_COMPANY_KEY, String(company.id)); } catch (_) {}
  emit();
}

export function getActiveCompany(): Company {
  return getCompanyById(getActiveCompanyId()) || companies[0] || seedCompany();
}

export async function saveCompany(input: Partial<Company> & { name: string }): Promise<Company> {
  const now = new Date().toISOString();
  const existing = input.id ? getCompanyById(input.id) : undefined;
  const planId: PlanId = input.planId === 'starter' || input.planId === 'premium' || input.planId === 'pro' || input.planId === 'custom'
    ? input.planId
    : (existing?.planId || 'starter');
  const company: Company = normalizeCompany({
    ...existing,
    ...input,
    id: existing?.id || input.id || Date.now(),
    planId,
    startedAt: input.startedAt || existing?.startedAt || now,
    expiresAt: input.expiresAt || existing?.expiresAt || now,
    status: input.status || existing?.status || 'active',
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  })!;

  const key = getOwnerWriteKey();
  if (!key) {
    throw new Error('Enter your owner write key on this page first. Only the software owner can change companies.');
  }

  try {
    const { data, error } = await supabase.rpc('owner_save_company', {
      p_key: key,
      p_id: company.id,
      p_name: company.name,
      p_code: company.code,
      p_plan_id: company.planId,
      p_started_at: company.startedAt,
      p_expires_at: company.expiresAt,
      p_contact_email: company.contactEmail || null,
      p_phone: company.phone || null,
      p_status: company.status,
      p_notes: company.notes || null,
      p_custom_price: company.planId === 'custom' ? (company.customPrice || null) : null,
      p_custom_user_limit: company.planId === 'custom' ? (company.customUserLimit ?? null) : null,
      p_custom_file_limit: company.planId === 'custom' ? (company.customFileLimit ?? null) : null,
      p_custom_modules: company.planId === 'custom' ? (company.customModules || []) : null,
    });
    if (error) throw companyWriteError(error.message, error.code);

    const saved = normalizeCompany(data) || company;
    const idx = companies.findIndex((c) => c.id === saved.id);
    if (idx >= 0) companies[idx] = saved;
    else companies.push(saved);
    companies.sort((a, b) => a.id - b.id);
    writeLocal(companies);
    emit();
    return saved;
  } catch (err: any) {
    if (err instanceof Error) throw err;
    throw companyWriteError(err?.message, err?.code);
  }
}

export async function deleteCompany(id: number): Promise<void> {
  if (Number(id) === DEFAULT_COMPANY_ID) {
    throw new Error('The default company UCCL cannot be deleted.');
  }
  if (companies.length <= 1) {
    throw new Error('At least one company is required.');
  }
  const key = getOwnerWriteKey();
  if (!key) {
    throw new Error('Enter your owner write key on this page first. Only the software owner can change companies.');
  }
  const { error } = await supabase.rpc('owner_delete_company', {
    p_key: key,
    p_company_id: Number(id),
  });
  if (error) throw companyWriteError(error.message, error.code);

  companies = companies.filter((c) => c.id !== Number(id));
  writeLocal(companies);
  if (getActiveCompanyId() === Number(id)) {
    try { localStorage.removeItem(ACTIVE_COMPANY_KEY); } catch (_) {}
  }
  emit();
}

export function isCompanyExpired(company: Company | null | undefined, at: number = Date.now()): boolean {
  if (!company) return false;
  const expiry = new Date(company.expiresAt).getTime();
  if (Number.isNaN(expiry)) return false;
  return expiry <= at;
}

export function isCompanyActive(company: Company | null | undefined, at: number = Date.now()): boolean {
  if (!company) return false;
  return company.status === 'active' && !isCompanyExpired(company, at);
}

/** Company id that owns a case. Legacy cases with no tag belong to UCCL (id 1). */
export function getCaseCompanyId(c: { extra_attributes?: Record<string, any> } | null | undefined): number {
  const raw = Number(c?.extra_attributes?.company_id);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_COMPANY_ID;
}

export function withCaseCompanyTag(
  extra: Record<string, any> | undefined,
  companyId: number = getActiveCompanyId(),
): Record<string, any> {
  return { ...(extra || {}), company_id: companyId };
}
