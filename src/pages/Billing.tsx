import React, { useState, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import { Crown, Check, Shield, Users, ArrowUpRight, FolderKanban, Receipt, CalendarClock, AlertTriangle } from 'lucide-react';
import { useToast } from '../components/ui/Toast';
import { PLANS, CUSTOM_PLAN_CARD, Plan, getPlanForSubscription, isSubscriptionExpired, formatExpiry } from '../services/subscriptionService';
import { PlanCheckoutModal } from '../components/PlanCheckoutModal';

export const BillingPage: React.FC = () => {
  const { user, users, subscription } = useAuth();
  const { showToast } = useToast();
  const [checkoutPlan, setCheckoutPlan] = useState<Plan | null>(null);

  const currentPlan = getPlanForSubscription(subscription);
  const expired = isSubscriptionExpired(subscription);

  const usage = useMemo(() => {
    const activeUsers = users.filter((u) => u.status === 'active').length;
    const cases = user ? dataService.getCases(user).length : 0;
    const collections = dataService.getAllCollections().length;
    return { activeUsers, cases, collections };
  }, [users, user]);

  const limits = currentPlan.limits;

  const pct = (count: number, limit: number | null) => {
    if (!limit) return Math.min(100, Math.max(8, Math.round((count / Math.max(count, 1)) * 100 * 0.4)));
    return Math.min(100, Math.round((count / limit) * 100));
  };

  const usageItems = [
    { label: 'Active Users', value: `${usage.activeUsers}${limits.users ? ` / ${limits.users}` : ''}`, icon: Users, pct: pct(usage.activeUsers, limits.users) },
    { label: 'Cases Tracked', value: usage.cases.toLocaleString(), icon: FolderKanban, pct: pct(usage.cases, limits.cases) },
    { label: 'Collections Recorded', value: usage.collections.toLocaleString(), icon: Receipt, pct: pct(usage.collections, null) },
  ];

  const openPlan = (plan: Plan) => {
    if (!plan.selfServe) {
      showToast('Premium and Custom plans are set up by our team. Contact support to activate one.', { kind: 'info' });
      return;
    }
    setCheckoutPlan(plan);
  };

  return (
    <div className="space-y-6 animate-page-in max-w-6xl">
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary-700 dark:text-primary-300">Administration</div>
        <h2 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-white tracking-tight mt-1">
          Plans & Billing
        </h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
          Manage your workspace plan, expiry date and usage. Company plans are in Companies & Plans.
        </p>
      </div>

      {expired && (
        <div className="p-4 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-200 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-500 flex-shrink-0 mt-0.5" />
          <span>
            This plan expired on {formatExpiry(subscription.expiresAt)}. All workspace users are locked automatically until a new plan is activated.
          </span>
        </div>
      )}

      {/* Current plan summary */}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#101211] overflow-hidden">
        <div className="px-5 py-3 bg-zinc-900 dark:bg-zinc-950 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-primary-300" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-200">Current workspace plan</span>
          </div>
          <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide ${
            expired ? 'bg-rose-500/20 text-rose-200' : 'bg-primary-500/25 text-primary-100'
          }`}>
            {expired ? 'Expired' : 'Active'}
          </span>
        </div>
        <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className={`w-12 h-12 rounded-lg flex items-center justify-center flex-shrink-0 ${
              expired ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' : 'bg-primary-50 text-primary-800 dark:bg-primary-950/60 dark:text-primary-200'
            }`}>
              {expired ? <AlertTriangle className="w-6 h-6" /> : <Crown className="w-6 h-6" />}
            </div>
            <div>
              <div className="text-2xl font-bold text-zinc-900 dark:text-white">{currentPlan.name}</div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5 mt-1">
                <CalendarClock className="w-3.5 h-3.5" />
                <span>
                  {expired ? 'Expired on ' : 'Expires on '}{formatExpiry(subscription.expiresAt)} • {subscription.price}{currentPlan.period ? ` ${currentPlan.period}` : ''}
                </span>
              </div>
              {subscription.agencyName && (
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">Agency: {subscription.agencyName}</div>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => showToast('Payment management is not available in this demo workspace.', { kind: 'info' })} className="px-4 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors">
              Manage payment method
            </button>
            <button onClick={() => openPlan(currentPlan)} className="px-4 py-2 rounded-lg bg-primary-700 text-white text-xs font-semibold hover:bg-primary-800 transition-colors flex items-center gap-1.5">
              {expired ? 'Renew plan' : currentPlan.selfServe ? 'Change plan' : 'Contact sales'} <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Usage */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {usageItems.map((u) => {
          const Icon = u.icon;
          return (
            <div key={u.label} className="p-5 rounded-lg bg-white dark:bg-[#101211] border border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">{u.label}</span>
                <div className="w-8 h-8 rounded-lg bg-primary-50 text-primary-800 dark:bg-primary-950/60 dark:text-primary-200 flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="text-lg font-bold text-zinc-900 dark:text-white tabular-nums">{u.value}</div>
              <div className="mt-2 h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                <div className="h-full rounded-full bg-primary-700" style={{ width: `${u.pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Plans */}
      <div>
        <h3 className="text-sm font-bold text-zinc-900 dark:text-white mb-3">Available Plans</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...PLANS, CUSTOM_PLAN_CARD].map((p) => {
            const isCurrent = p.id === subscription.planId;
            const isDisabled = isCurrent && !expired;
            return (
              <div
                key={p.id}
                className={`rounded-lg border bg-white dark:bg-[#101211] overflow-hidden flex flex-col ${
                  p.highlight
                    ? 'border-primary-700 dark:border-primary-500 ring-1 ring-primary-700/15'
                    : 'border-zinc-200 dark:border-zinc-800'
                }`}
              >
                <div className={`h-1 ${p.highlight ? 'bg-primary-700' : 'bg-zinc-200 dark:bg-zinc-800'}`} />
                <div className="p-6 flex-1 flex flex-col">
                  <div className="flex items-center justify-between mb-2">
                    <div className="text-sm font-bold text-zinc-900 dark:text-white">{p.name}</div>
                    {p.highlight && (
                      <span className="px-2 py-0.5 rounded bg-primary-50 dark:bg-primary-950/60 text-primary-800 dark:text-primary-200 text-[10px] font-semibold uppercase tracking-wide">Popular</span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-1 mb-1">
                    <span className="text-2xl font-bold text-zinc-900 dark:text-white tabular-nums">{p.price}</span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">{p.period}</span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-3">{p.description}</p>
                  <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 mb-4">
                    <CalendarClock className="w-3.5 h-3.5 text-primary-700 dark:text-primary-300" />
                    <span>{p.expiryLabel}</span>
                  </div>
                  <ul className="space-y-2 mb-5 flex-1">
                    {p.features.map((f) => (
                      <li key={f} className="flex items-start gap-2 text-xs text-zinc-700 dark:text-zinc-300">
                        <Check className="w-3.5 h-3.5 text-primary-700 dark:text-primary-300 flex-shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    disabled={isDisabled}
                    onClick={() => { if (!isDisabled) openPlan(p); }}
                    className={`w-full py-2 rounded-lg text-xs font-semibold transition-colors ${
                      isDisabled
                        ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 cursor-default'
                        : 'bg-primary-700 text-white hover:bg-primary-800'
                    }`}
                  >
                    {isDisabled ? 'Current Plan' : (isCurrent && expired) ? 'Renew Plan' : p.ctaLabel}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Security note */}
      <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-start gap-2 text-xs text-zinc-500 dark:text-zinc-400">
        <Shield className="w-4 h-4 text-primary-700 dark:text-primary-300 flex-shrink-0 mt-0.5" />
        <span>Every plan has an expiry date and time. Expiry is enforced by Supabase rules using server time, so editing browser data cannot unlock the workspace. Plan changes need a one-time activation code issued after payment. Paid self-serve plans can be paid online at checkout. A one-time activation code is issued after payment and is checked by Supabase rules.</span>
      </div>

      <PlanCheckoutModal
        plan={checkoutPlan}
        isOpen={!!checkoutPlan}
        onClose={() => setCheckoutPlan(null)}
        defaultAgencyName={subscription.agencyName || user?.name || ''}
        defaultEmail={subscription.contactEmail || user?.email || ''}
      />
    </div>
  );
};
