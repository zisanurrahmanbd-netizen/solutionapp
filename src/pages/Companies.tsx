import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Plus,
  Pencil,
  Trash2,
  Check,
  Lock,
  CalendarClock,
  X,
  FolderPlus,
  ShieldCheck,
  AlertTriangle,
  KeyRound,
  Users,
  FileText,
  Layers,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCompany } from '../hooks/useCompany';
import { dataService } from '../services/dataService';
import {
  Company,
  MODULE_LABELS,
  AppModule,
  COMPANY_MODULES,
  getCompanyPlan,
  getCompanyModules,
  isCompanyExpired,
  DEFAULT_COMPANY_ID,
  setOwnerWriteKey,
  hasOwnerWriteKey,
} from '../services/companyService';
import { PLANS, CUSTOM_PLAN_CARD, PlanId, formatExpiry } from '../services/subscriptionService';
import { useToast } from '../components/ui/Toast';

function toLocalInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toLimitInput(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value);
}

function parseLimitInput(value: string): number | null {
  const n = Number(value);
  if (!value.trim() || !Number.isFinite(n) || n <= 0) return null;
  return Math.floor(n);
}

interface FormState {
  id?: number;
  name: string;
  code: string;
  planId: PlanId;
  expiresAt: string;
  contactEmail: string;
  phone: string;
  status: 'active' | 'inactive';
  notes: string;
  customPrice: string;
  customUserLimit: string;
  customFileLimit: string;
  customModules: AppModule[];
}

const emptyForm = (planId: PlanId = 'starter'): FormState => ({
  name: '',
  code: '',
  planId,
  expiresAt: toLocalInput(new Date(Date.now() + 14 * 86400000).toISOString()),
  contactEmail: '',
  phone: '',
  status: 'active',
  notes: '',
  customPrice: '',
  customUserLimit: '',
  customFileLimit: '',
  customModules: [],
});

function companyUserCount(users: { company_id?: number }[], companyId: number): number {
  return users.filter((u) => (Number(u.company_id) || DEFAULT_COMPANY_ID) === companyId).length;
}

export const CompaniesPage: React.FC<{ onNavigate?: (page: string) => void }> = ({ onNavigate }) => {
  const { user, users } = useAuth();
  const { showToast } = useToast();
  const { companies, activeCompanyId, setActiveCompanyId, saveCompany, deleteCompany } = useCompany();
  const [fileCounts, setFileCounts] = useState<Record<number, number>>({});
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [keyInput, setKeyInput] = useState('');
  const [keySaved, setKeySaved] = useState(() => hasOwnerWriteKey());
  const [keyError, setKeyError] = useState('');

  const refreshCounts = () => {
    const counts: Record<number, number> = {};
    companies.forEach((c) => { counts[c.id] = dataService.getCompanyFileCount(c.id); });
    setFileCounts(counts);
  };

  useEffect(() => {
    refreshCounts();
    return dataService.subscribe(refreshCounts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companies.map((c) => c.id).join(',')]);

  const totalFiles = useMemo(
    () => Object.values(fileCounts).reduce((sum, n) => sum + n, 0),
    [fileCounts],
  );

  const handleSaveKey = (e: React.FormEvent) => {
    e.preventDefault();
    setKeyError('');
    const clean = keyInput.trim();
    if (clean.length < 24) {
      setKeyError('Enter the same owner write key you set in Supabase. It is at least 24 characters.');
      return;
    }
    setOwnerWriteKey(clean);
    setKeyInput('');
    setKeySaved(true);
    showToast('Owner write key saved on this device.', { kind: 'success' });
  };

  const handleRemoveKey = () => {
    setOwnerWriteKey('');
    setKeySaved(false);
    setKeyInput('');
    setKeyError('');
    showToast('Owner write key removed from this device.', { kind: 'success' });
  };

  const openAdd = () => {
    setForm(emptyForm('starter'));
    setFormError('');
    setShowModal(true);
  };

  const openEdit = (company: Company) => {
    setForm({
      id: company.id,
      name: company.name,
      code: company.code,
      planId: company.planId,
      expiresAt: toLocalInput(company.expiresAt),
      contactEmail: company.contactEmail || '',
      phone: company.phone || '',
      status: company.status,
      notes: company.notes || '',
      customPrice: company.customPrice || '',
      customUserLimit: toLimitInput(company.customUserLimit),
      customFileLimit: toLimitInput(company.customFileLimit),
      customModules: company.planId === 'custom' ? getCompanyModules(company) : [],
    });
    setFormError('');
    setShowModal(true);
  };

  const toggleModule = (module: AppModule) => {
    setForm((prev) => ({
      ...prev,
      customModules: prev.customModules.includes(module)
        ? prev.customModules.filter((m) => m !== module)
        : [...prev.customModules, module],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!form.name.trim()) {
      setFormError('Enter the company name.');
      return;
    }
    if (!form.expiresAt) {
      setFormError('Choose the plan expiry date and time.');
      return;
    }
    if (form.contactEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contactEmail.trim())) {
      setFormError('Enter a valid email address.');
      return;
    }
    if (form.planId === 'custom' && form.customUserLimit.trim() && parseLimitInput(form.customUserLimit) === null) {
      setFormError('User limit must be a number more than 0. Leave it empty for unlimited.');
      return;
    }
    if (form.planId === 'custom' && form.customFileLimit.trim() && parseLimitInput(form.customFileLimit) === null) {
      setFormError('File limit must be a number more than 0. Leave it empty for unlimited.');
      return;
    }
    setSaving(true);
    try {
      const existing = form.id ? companies.find((c) => c.id === form.id) : undefined;
      const expiresIso = new Date(form.expiresAt).toISOString();
      await saveCompany({
        id: form.id,
        name: form.name.trim(),
        code: (form.code.trim() || form.name.trim().replace(/[^A-Za-z0-9]/g, '').slice(0, 12) || 'COMP').toUpperCase(),
        planId: form.planId,
        startedAt: existing?.startedAt || new Date().toISOString(),
        expiresAt: expiresIso,
        contactEmail: form.contactEmail.trim().toLowerCase() || undefined,
        phone: form.phone.trim() || undefined,
        status: form.status,
        notes: form.notes.trim() || undefined,
        customPrice: form.planId === 'custom' ? (form.customPrice.trim() || undefined) : undefined,
        customUserLimit: form.planId === 'custom' ? parseLimitInput(form.customUserLimit) : undefined,
        customFileLimit: form.planId === 'custom' ? parseLimitInput(form.customFileLimit) : undefined,
        customModules: form.planId === 'custom' ? form.customModules : undefined,
      });
      setShowModal(false);
      showToast(form.id ? 'Company package updated.' : `${form.name.trim()} added.`, { kind: 'success' });
    } catch (err: any) {
      setFormError(err?.message || 'Could not save the company.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (company: Company) => {
    setDeleteId(null);
    try {
      await deleteCompany(company.id);
      showToast(`${company.name} deleted.`, { kind: 'success' });
    } catch (err: any) {
      showToast(err?.message || 'Could not delete the company.', { kind: 'error' });
    }
  };

  const openFiles = (company: Company) => {
    setActiveCompanyId(company.id);
    onNavigate?.('cases');
  };

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary-700 dark:text-primary-300">Administration</div>
          <h2 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-white tracking-tight mt-1">
            Companies & Plans
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            What each company bought: package, files, users, expiry and functions. Set a custom package when needed.
          </p>
        </div>
        {user?.role === 'admin' && (
          <button
            onClick={openAdd}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary-700 text-white text-xs font-semibold hover:bg-primary-800 transition-colors"
          >
            <Plus className="w-4 h-4" /> Add company
          </button>
        )}
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-[#101211] divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-zinc-800">
        <div className="p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Companies</div>
          <div className="text-2xl font-bold text-zinc-900 dark:text-white tabular-nums mt-1">{companies.length}</div>
        </div>
        <div className="p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Files across companies</div>
          <div className="text-2xl font-bold text-zinc-900 dark:text-white tabular-nums mt-1">{totalFiles.toLocaleString()}</div>
        </div>
        <div className="p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Active company</div>
          <div className="text-2xl font-bold text-primary-800 dark:text-primary-200 mt-1 truncate">{activeCompanyId ? companies.find((c) => c.id === activeCompanyId)?.name || 'UCCL' : 'UCCL'}</div>
        </div>
      </div>

      {/* Owner write key: server refuses company writes without it */}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#101211] p-4">
        <div className="flex items-start gap-3">
          <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${keySaved ? 'bg-primary-50 dark:bg-primary-950/50 text-primary-700 dark:text-primary-300' : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'}`}>
            <KeyRound className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-bold text-zinc-900 dark:text-white">Owner write key</div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
              Only the owner can add, edit or delete companies. The server checks this key on every change.
              {keySaved ? ' The key is saved on this device.' : ' Enter the key you set in Supabase once on this device.'}
            </p>
            {keySaved ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary-800 dark:text-primary-200">
                  <ShieldCheck className="w-3.5 h-3.5" /> Key saved on this device
                </span>
                <button
                  type="button"
                  onClick={handleRemoveKey}
                  className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                >
                  Remove key
                </button>
              </div>
            ) : (
              <form onSubmit={handleSaveKey} className="mt-2 flex flex-col sm:flex-row gap-2">
                <input
                  type="password"
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  placeholder="Owner write key"
                  autoComplete="off"
                  className="flex-1 px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600/25 focus:border-primary-600"
                />
                <button
                  type="submit"
                  className="px-3 py-2 rounded-lg bg-primary-700 text-white text-xs font-semibold hover:bg-primary-800 transition-colors"
                >
                  Save key
                </button>
              </form>
            )}
            {keyError && (
              <p className="text-[11px] text-rose-600 dark:text-rose-300 mt-1.5">{keyError}</p>
            )}
          </div>
        </div>
      </div>

      {companies.length === 0 && (
        <div className="p-4 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>No company was found. The default company UCCL is created on first load.</span>
        </div>
      )}

      {/* Company cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {companies.map((company) => {
          const plan = getCompanyPlan(company);
          const modules = getCompanyModules(company);
          const expired = isCompanyExpired(company);
          const isActive = company.id === activeCompanyId;
          const files = fileCounts[company.id] ?? 0;
          const fileLimit = plan.limits.cases;
          const usersCount = companyUserCount(users, company.id);
          const userLimit = plan.limits.users;

          return (
            <div
              key={company.id}
              className={`rounded-lg border bg-white dark:bg-[#101211] overflow-hidden flex flex-col ${
                isActive
                  ? 'border-primary-600 dark:border-primary-500 ring-1 ring-primary-600/20'
                  : 'border-zinc-200 dark:border-zinc-800'
              }`}
            >
              {/* Card header */}
              <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-primary-700 text-white flex items-center justify-center flex-shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-bold text-zinc-900 dark:text-white truncate">{company.name}</h3>
                      <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[10px] font-semibold text-zinc-600 dark:text-zinc-300">{company.code}</span>
                      {isActive && (
                        <span className="px-1.5 py-0.5 rounded bg-primary-50 dark:bg-primary-950/60 text-[10px] font-semibold text-primary-800 dark:text-primary-200">Active company</span>
                      )}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {company.contactEmail || 'No billing email'} {company.phone ? `• ${company.phone}` : ''}
                    </div>
                  </div>
                </div>
                <span className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold uppercase tracking-wide flex-shrink-0 ${
                  expired || company.status === 'inactive'
                    ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                    : 'bg-primary-50 text-primary-800 dark:bg-primary-950/60 dark:text-primary-200'
                }`}>
                  {expired ? <Lock className="w-3 h-3" /> : <Check className="w-3 h-3" />}
                  {expired ? 'Expired' : company.status === 'inactive' ? 'Inactive' : 'Active'}
                </span>
              </div>

              {/* What the company bought: 4 key facts */}
              <div className="px-5 py-4 grid grid-cols-2 sm:grid-cols-4 gap-4 border-b border-zinc-200 dark:border-zinc-800">
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    <Layers className="w-3 h-3" /> Package
                  </div>
                  <div className="text-sm font-bold text-zinc-900 dark:text-white mt-0.5 truncate">{plan.name}</div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">{plan.price}{plan.period ? ` ${plan.period}` : ''}</div>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    <FileText className="w-3 h-3" /> Files
                  </div>
                  <div className="text-sm font-bold text-zinc-900 dark:text-white mt-0.5 tabular-nums">
                    {files.toLocaleString()}{fileLimit ? ` / ${fileLimit.toLocaleString()}` : ''}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {fileLimit ? `${Math.max(0, fileLimit - files).toLocaleString()} left` : 'Unlimited'}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    <Users className="w-3 h-3" /> Users
                  </div>
                  <div className="text-sm font-bold text-zinc-900 dark:text-white mt-0.5 tabular-nums">
                    {usersCount}{userLimit ? ` / ${userLimit}` : ''}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {userLimit ? `${Math.max(0, userLimit - usersCount)} left` : 'Unlimited'}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    <CalendarClock className="w-3 h-3" /> {expired ? 'Expired on' : 'Expires on'}
                  </div>
                  <div className={`text-[11px] font-semibold mt-1 leading-snug ${expired ? 'text-rose-700 dark:text-rose-300' : 'text-zinc-900 dark:text-white'}`}>
                    {formatExpiry(company.expiresAt)}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {expired ? 'Locked until renewed' : 'Auto-lock at this time'}
                  </div>
                </div>
              </div>

              {/* Access: functions included in the package */}
              <div className="px-5 py-4 flex-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                  Access — functions included in {plan.name} ({modules.length})
                </div>
                {modules.length === 0 ? (
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">No functions selected for this package.</div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {modules.map((m) => (
                      <span key={m} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-primary-50 dark:bg-primary-950/50 text-[10px] font-medium text-primary-800 dark:text-primary-200">
                        <Check className="w-3 h-3" /> {MODULE_LABELS[m]}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Actions */}
              {user?.role === 'admin' && (
                <div className="px-5 py-3 bg-zinc-50 dark:bg-zinc-900/60 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => openFiles(company)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary-700 text-white text-xs font-semibold hover:bg-primary-800 transition-colors"
                  >
                    <FolderPlus className="w-3.5 h-3.5" /> Open files
                  </button>
                  <button
                    onClick={() => openEdit(company)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit package
                  </button>
                  {isActive && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-primary-800 dark:text-primary-200 font-medium">
                      <ShieldCheck className="w-3.5 h-3.5" /> Files opened here belong to this company
                    </span>
                  )}
                  {company.id !== DEFAULT_COMPANY_ID && (
                    <button
                      onClick={() => setDeleteId(company.id)}
                      className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-900/60 text-xs font-semibold text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  )}
                </div>
              )}

              {deleteId === company.id && (
                <div className="px-5 py-3 bg-rose-50 dark:bg-rose-950/30 border-t border-rose-200 dark:border-rose-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-rose-700 dark:text-rose-200">
                    Delete {company.name}? Its files stay in the database but will not be shown anywhere.
                  </p>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setDeleteId(null)} className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                      Cancel
                    </button>
                    <button onClick={() => handleDelete(company)} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold">
                      Delete company
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Plan reference */}
      <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-[#101211] p-5">
        <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500 mb-3">Standard packages</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...PLANS, CUSTOM_PLAN_CARD].map((p) => (
            <div key={p.id} className="border border-zinc-200 dark:border-zinc-800 rounded-lg p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-zinc-900 dark:text-white">{p.name}</span>
                <span className="text-xs font-semibold text-primary-800 dark:text-primary-200">{p.price}</span>
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">{p.expiryLabel}</div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                {p.id === 'custom'
                  ? 'You set the price, users, files and functions.'
                  : `${p.limits.users ?? 'Unlimited'} users • ${p.limits.cases ? p.limits.cases.toLocaleString() : 'Unlimited'} files • ${p.id === 'starter' ? 8 : COMPANY_MODULES.length} functions`}
              </div>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-3">
          Need a different deal? Choose <span className="font-semibold text-zinc-700 dark:text-zinc-200">Custom package</span> in Edit package. You set the price, user limit, file limit and functions.
        </p>
      </div>

      {/* Add / edit modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/50 animate-fade-in"
          role="dialog"
          aria-modal="true"
          onClick={() => !saving && setShowModal(false)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-lg bg-white dark:bg-[#101211] border border-zinc-200 dark:border-zinc-800 shadow-xl max-h-[90vh] overflow-y-auto custom-scrollbar"
          >
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-zinc-900 dark:text-white">{form.id ? 'Edit company package' : 'Add company'}</h3>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">Company details, package and expiry date.</p>
              </div>
              <button type="button" onClick={() => setShowModal(false)} className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800" aria-label="Close">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-200 text-xs">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">Company name</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. UCCL"
                    className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600/25 focus:border-primary-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">Short code</label>
                  <input
                    type="text"
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    placeholder="UCCL"
                    className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-900 dark:text-white uppercase focus:outline-none focus:ring-2 focus:ring-primary-600/25 focus:border-primary-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">Package</label>
                  <select
                    value={form.planId}
                    onChange={(e) => setForm({ ...form, planId: e.target.value as PlanId })}
                    className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600/25 focus:border-primary-600"
                  >
                    {PLANS.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} — {p.price}{p.period ? ` ${p.period}` : ''}</option>
                    ))}
                    <option value="custom">Custom package</option>
                  </select>
                  <p className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-1">
                    {form.planId === 'custom'
                      ? 'You choose the price, limits and functions below.'
                      : `${getCompanyModules({ planId: form.planId } as Company).length} functions included.`}
                  </p>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">Expires on</label>
                  <input
                    type="datetime-local"
                    value={form.expiresAt}
                    onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600/25 focus:border-primary-600"
                  />
                </div>
              </div>

              {form.planId === 'custom' && (
                <div className="p-4 rounded-lg border border-primary-200 dark:border-primary-900/60 bg-primary-50/40 dark:bg-primary-950/20 space-y-4">
                  <div className="text-xs font-bold text-zinc-900 dark:text-white">Custom package</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">Price text</label>
                      <input
                        type="text"
                        value={form.customPrice}
                        onChange={(e) => setForm({ ...form, customPrice: e.target.value })}
                        placeholder="e.g. BDT 12,000 / month"
                        className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600/25 focus:border-primary-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">Max users</label>
                      <input
                        type="number"
                        min={1}
                        value={form.customUserLimit}
                        onChange={(e) => setForm({ ...form, customUserLimit: e.target.value })}
                        placeholder="Empty = unlimited"
                        className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600/25 focus:border-primary-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">Max files</label>
                      <input
                        type="number"
                        min={1}
                        value={form.customFileLimit}
                        onChange={(e) => setForm({ ...form, customFileLimit: e.target.value })}
                        placeholder="Empty = unlimited"
                        className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600/25 focus:border-primary-600"
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">Functions in this package ({form.customModules.length})</label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, customModules: [...COMPANY_MODULES] })}
                          className="text-[11px] font-semibold text-primary-700 dark:text-primary-300 hover:underline"
                        >
                          Select all
                        </button>
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, customModules: [] })}
                          className="text-[11px] font-semibold text-zinc-500 hover:underline"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto custom-scrollbar pr-1">
                      {COMPANY_MODULES.map((m) => {
                        const checked = form.customModules.includes(m);
                        return (
                          <label
                            key={m}
                            className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                              checked
                                ? 'border-primary-600 bg-white dark:bg-zinc-900 text-primary-800 dark:text-primary-200'
                                : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-900'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleModule(m)}
                              className="accent-primary-700"
                            />
                            <span className="truncate">{MODULE_LABELS[m]}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">Billing email</label>
                  <input
                    type="email"
                    value={form.contactEmail}
                    onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                    placeholder="billing@company.com"
                    className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600/25 focus:border-primary-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">Phone</label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="01XXXXXXXXX"
                    className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600/25 focus:border-primary-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as 'active' | 'inactive' })}
                  className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600/25 focus:border-primary-600"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive (locked)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">Notes</label>
                <textarea
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  rows={2}
                  placeholder="Internal note"
                  className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600/25 focus:border-primary-600"
                />
              </div>

              <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500 dark:text-zinc-400">
                Only the software owner can save company changes. The server checks the owner write key. The workspace plan itself (Plans & Billing) still needs a verified payment activation code.
              </div>
            </div>

            <div className="px-5 py-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                disabled={saving}
                className="px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-primary-700 text-white text-xs font-semibold hover:bg-primary-800 disabled:opacity-60"
              >
                {saving ? 'Saving...' : form.id ? 'Save changes' : 'Add company'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
