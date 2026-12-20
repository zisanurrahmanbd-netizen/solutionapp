import React, { useState, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import { Crown, Check, Zap, Shield, CreditCard, Users, ArrowUpRight, FolderKanban, Receipt } from 'lucide-react';
import { useToast } from '../components/ui/Toast';

interface Plan {
  id: string;
  name: string;
  price: string;
  period: string;
  description: string;
  features: string[];
  highlight?: boolean;
}

const PLANS: Plan[] = [
  {
    id: 'starter',
    name: 'Starter',
    price: 'BDT 0',
    period: '/month',
    description: 'For small recovery teams getting started.',
    features: ['Up to 5 users', '1,000 cases', 'Basic dashboard', 'Email support'],
  },
  {
    id: 'pro',
    name: 'Pro',
    price: 'BDT 4,999',
    period: '/month',
    description: 'For growing operations that need power.',
    features: ['Up to 25 users', 'Unlimited cases', 'Live agent tracking', 'Advanced reports', 'Priority support'],
    highlight: true,
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: 'Custom',
    period: '',
    description: 'For large banks & MNC portfolios.',
    features: ['Unlimited users', 'SSO & RBAC', 'Dedicated success manager', 'Custom integrations', 'SLA 99.9%'],
  },
];

export const BillingPage: React.FC = () => {
  const { user, users } = useAuth();
  const { showToast } = useToast();
  const [currentPlan] = useState<string>('pro');

  const usage = useMemo(() => {
    const activeUsers = users.filter((u) => u.status === 'active').length;
    const cases = user ? dataService.getCases(user).length : 0;
    const collections = dataService.getAllCollections().length;
    return { activeUsers, cases, collections };
  }, [users, user]);

  const planLimits: Record<string, { users: number | null; cases: number | null }> = {
    starter: { users: 5, cases: 1000 },
    pro: { users: 25, cases: null },
    enterprise: { users: null, cases: null },
  };
  const limits = planLimits[currentPlan] || planLimits.pro;

  const pct = (count: number, limit: number | null) => {
    if (!limit) return Math.min(100, Math.max(8, Math.round((count / Math.max(count, 1)) * 100 * 0.4)));
    return Math.min(100, Math.round((count / limit) * 100));
  };

  const usageItems = [
    { label: 'Active Users', value: `${usage.activeUsers}${limits.users ? ` / ${limits.users}` : ''}`, icon: Users, pct: pct(usage.activeUsers, limits.users) },
    { label: 'Cases Tracked', value: usage.cases.toLocaleString(), icon: FolderKanban, pct: pct(usage.cases, limits.cases) },
    { label: 'Collections Recorded', value: usage.collections.toLocaleString(), icon: Receipt, pct: pct(usage.collections, null) },
  ];

  return (
    <div className="space-y-6 animate-page-in">
      <div>
        <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          Plans & Billing
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Manage your subscription, usage and invoices.
        </p>
      </div>

      {/* Current plan summary */}
      <div className="p-6 rounded-3xl bg-gradient-to-br from-indigo-50 to-violet-50 dark:from-indigo-950/40 dark:to-violet-950/30 border border-indigo-200/70 dark:border-indigo-800/50 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-brand-gradient text-white flex items-center justify-center shadow-lg shadow-indigo-500/30">
            <Crown className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-bold text-indigo-700 dark:text-indigo-300 uppercase tracking-wider">Current Plan</div>
            <div className="text-2xl font-extrabold text-slate-900 dark:text-white">Pro</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Renews on 20 Jan 2027 • BDT 4,999 / month</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => showToast('Payment management is not available in this demo workspace.', { kind: 'info' })} className="px-4 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-bold hover:border-indigo-400 transition-all">
            Manage payment method
          </button>
          <button onClick={() => showToast('Plan upgrades are handled by support in this demo workspace.', { kind: 'info' })} className="px-4 py-2 rounded-xl bg-brand-gradient text-white text-xs font-bold shadow-lg shadow-indigo-500/30 hover:opacity-90 transition-all flex items-center gap-1.5">
            Upgrade <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Usage */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {usageItems.map((u) => {
          const Icon = u.icon;
          return (
            <div key={u.label} className="p-5 rounded-2xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{u.label}</span>
                <div className="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">{u.value}</div>
              <div className="mt-2 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div className="h-full rounded-full bg-brand-gradient" style={{ width: `${u.pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Plans */}
      <div>
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">Available Plans</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {PLANS.map((p) => {
            const isCurrent = p.id === currentPlan;
            return (
              <div
                key={p.id}
                className={`p-6 rounded-3xl border shadow-sm transition-all hover-lift ${p.highlight ? 'border-indigo-400 dark:border-indigo-600 bg-gradient-to-br from-indigo-50/60 to-violet-50/40 dark:from-indigo-950/40 dark:to-violet-950/30 ring-2 ring-indigo-400/30' : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800'}`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white">{p.name}</div>
                  {p.highlight && (
                    <span className="px-2 py-0.5 rounded-full bg-brand-gradient text-white text-[10px] font-bold">Popular</span>
                  )}
                </div>
                <div className="flex items-baseline gap-1 mb-1">
                  <span className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">{p.price}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{p.period}</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">{p.description}</p>
                <ul className="space-y-2 mb-5">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                      <Check className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <button
                  disabled={isCurrent}
                  onClick={() => { if (!isCurrent) showToast('Contact support to change your plan in this demo workspace.', { kind: 'info' }); }}
                  className={`w-full py-2 rounded-xl text-xs font-bold transition-all ${isCurrent ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-default' : 'bg-brand-gradient text-white shadow-lg shadow-indigo-500/30 hover:opacity-90'}`}
                >
                  {isCurrent ? 'Current Plan' : 'Choose Plan'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Security note */}
      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
        <Shield className="w-4 h-4 text-indigo-500 flex-shrink-0 mt-0.5" />
        <span>Payments are processed securely. Your data is encrypted at rest and in transit. Contact support to change or cancel your subscription.</span>
      </div>
    </div>
  );
};
