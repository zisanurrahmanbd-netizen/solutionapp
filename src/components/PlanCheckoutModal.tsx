import React, { useEffect, useState } from 'react';
import { CheckCircle2, ShieldCheck, Lock, X, ArrowRight, AlertCircle, CalendarClock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Plan, WorkspaceSubscription, formatExpiry } from '../services/subscriptionService';

interface PlanCheckoutModalProps {
  plan: Plan | null;
  isOpen: boolean;
  onClose: () => void;
  defaultAgencyName?: string;
  defaultEmail?: string;
  onSignIn?: () => void;
}

export const PlanCheckoutModal: React.FC<PlanCheckoutModalProps> = ({
  plan,
  isOpen,
  onClose,
  defaultAgencyName = '',
  defaultEmail = '',
  onSignIn,
}) => {
  const { activatePlan } = useAuth();
  const [agencyName, setAgencyName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [activationCode, setActivationCode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [activated, setActivated] = useState<WorkspaceSubscription | null>(null);

  useEffect(() => {
    if (isOpen && plan) {
      setAgencyName(defaultAgencyName || '');
      setContactEmail(defaultEmail || '');
      setActivationCode('');
      setError('');
      setSubmitting(false);
      setActivated(null);
    }
  }, [isOpen, plan?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!isOpen || !plan) return null;

  const isCustom = !plan.selfServe || !plan.durationDays;
  const previewExpiry = plan.durationDays
    ? new Date(Date.now() + plan.durationDays * 24 * 60 * 60 * 1000).toISOString()
    : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!agencyName.trim()) {
      setError('Enter your agency name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) {
      setError('Enter a valid work email address.');
      return;
    }
    if (!activationCode.trim()) {
      setError('Enter the activation code you received after payment.');
      return;
    }
    setSubmitting(true);
    try {
      const subscription = await activatePlan(plan.id, {
        agencyName: agencyName.trim(),
        contactEmail: contactEmail.trim().toLowerCase(),
        activationCode: activationCode.trim(),
      });
      setActivated(subscription);
    } catch (err: any) {
      setError(err?.message || 'Could not activate the plan. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={`Activate ${plan.name} plan`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 shadow-2xl p-6 animate-card-in max-h-[90vh] overflow-y-auto custom-scrollbar"
        onClick={(e) => e.stopPropagation()}
      >
        {activated ? (
          <div className="text-center">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center mb-4">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">Plan activated</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {activated.planName} is now active for this workspace.
            </p>

            <div className="mt-5 p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40 text-left space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Plan</span>
                <span className="text-xs font-extrabold text-slate-900 dark:text-white">{activated.planName} • {activated.price}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Active from</span>
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{formatExpiry(activated.startedAt)}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Expires</span>
                <span className="text-xs font-extrabold text-indigo-700 dark:text-indigo-300">{formatExpiry(activated.expiresAt)}</span>
              </div>
              {activated.agencyName && (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Agency</span>
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 text-right">{activated.agencyName}</span>
                </div>
              )}
            </div>

            <div className="mt-3 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 flex items-start gap-2 text-left">
              <Lock className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
              <p className="text-[11px] text-amber-800 dark:text-amber-200 leading-relaxed">
                On <strong>{formatExpiry(activated.expiresAt)}</strong>, all users are locked automatically. Renew before that date and time to keep access.
              </p>
            </div>

            <div className="mt-5 flex items-center gap-2">
              {onSignIn && (
                <button
                  type="button"
                  onClick={() => { onClose(); onSignIn(); }}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-brand-gradient text-white text-xs font-bold shadow-lg shadow-indigo-500/30 hover:opacity-90 transition-all flex items-center justify-center gap-1.5"
                >
                  Sign in now <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className={`${onSignIn ? '' : 'flex-1'} py-2.5 px-4 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-400 transition-all`}
              >
                Done
              </button>
            </div>
          </div>
        ) : isCustom ? (
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">{plan.name} plan</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{plan.description}</p>
              </div>
              <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800" aria-label="Close">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 p-4 rounded-2xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {plan.name} is a custom contract. Our team will set your start date, expiry date and contract terms with you.
            </div>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 w-full py-2.5 px-4 rounded-xl bg-brand-gradient text-white text-xs font-bold shadow-lg shadow-indigo-500/30 hover:opacity-90 transition-all"
            >
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">Activate {plan.name}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{plan.description}</p>
              </div>
              <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800" aria-label="Close">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">Selected plan</div>
                  <div className="text-lg font-extrabold text-slate-900 dark:text-white">{plan.name}</div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-black text-slate-900 dark:text-white tabular-nums">{plan.price}</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">{plan.period}</div>
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-indigo-200/60 dark:border-indigo-800/50 space-y-1.5 text-[11px]">
                <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <CalendarClock className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Expires {previewExpiry ? formatExpiry(previewExpiry) : '—'}</span>
                </div>
                <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <Lock className="w-3.5 h-3.5 text-amber-500" />
                  <span>Auto-locks all users at expiry</span>
                </div>
              </div>
            </div>

            {error && (
              <div className="mt-4 p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-200 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wider">Agency name</label>
                <input
                  type="text"
                  value={agencyName}
                  onChange={(e) => setAgencyName(e.target.value)}
                  placeholder="Your agency or company"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-all font-medium"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wider">Work email</label>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="billing@agency.com"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-all font-medium"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wider">Activation code</label>
                <input
                  type="text"
                  value={activationCode}
                  onChange={(e) => setActivationCode(e.target.value.toUpperCase())}
                  placeholder="RC-XXXX-XXXX-XXXX"
                  autoCapitalize="characters"
                  autoComplete="off"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-all font-mono font-bold tracking-wider"
                />
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                  You receive a one-time code after payment is verified. Only a valid code can change the workspace plan.
                </p>
              </div>
            </div>

            <div className="mt-4 p-3 rounded-2xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-500 flex-shrink-0 mt-0.5" />
              <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Plan changes are checked by Supabase rules. Editing browser data cannot change the plan or unlock an expired workspace.
              </p>
            </div>

            <div className="mt-5 flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 px-4 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-400 transition-all"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-2.5 px-4 rounded-xl bg-brand-gradient text-white text-xs font-bold shadow-lg shadow-indigo-500/30 hover:opacity-90 disabled:opacity-60 transition-all flex items-center justify-center gap-1.5"
              >
                {submitting ? 'Activating...' : 'Confirm & activate'} <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
