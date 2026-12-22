import React, { useEffect, useState } from 'react';
import { CheckCircle2, ShieldCheck, Lock, X, ArrowRight, AlertCircle, CalendarClock, Smartphone } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Plan, WorkspaceSubscription, formatExpiry } from '../services/subscriptionService';
import {
  isPaidSelfServePlan,
  parsePlanAmount,
  startPlanPayment,
  savePendingPayment,
} from '../services/paymentService';

interface PlanCheckoutModalProps {
  plan: Plan | null;
  isOpen: boolean;
  onClose: () => void;
  defaultAgencyName?: string;
  defaultEmail?: string;
  onSignIn?: () => void;
}

type ModalMode = 'pay' | 'code';

export const PlanCheckoutModal: React.FC<PlanCheckoutModalProps> = ({
  plan,
  isOpen,
  onClose,
  defaultAgencyName = '',
  defaultEmail = '',
  onSignIn,
}) => {
  const { activatePlan } = useAuth();
  const [mode, setMode] = useState<ModalMode>('pay');
  const [agencyName, setAgencyName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [activationCode, setActivationCode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [paying, setPaying] = useState(false);
  const [activated, setActivated] = useState<WorkspaceSubscription | null>(null);

  const isPaid = !!plan && isPaidSelfServePlan(plan);

  useEffect(() => {
    if (isOpen && plan) {
      setAgencyName(defaultAgencyName || '');
      setContactEmail(defaultEmail || '');
      setPhone('');
      setActivationCode('');
      setError('');
      setSubmitting(false);
      setPaying(false);
      setActivated(null);
      setMode(isPaid ? 'pay' : 'code');
    }
  }, [isOpen, plan?.id, defaultAgencyName, defaultEmail, isPaid]);

  if (!isOpen || !plan) return null;

  const isCustom = !plan.selfServe || !plan.durationDays;
  const previewExpiry = plan.durationDays
    ? new Date(Date.now() + plan.durationDays * 24 * 60 * 60 * 1000).toISOString()
    : null;

  const inputClass = 'w-full px-3 py-2.5 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-900 dark:text-white placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-primary-600/25 focus:border-primary-600 transition-all';

  const handleSubmitCode = async (e: React.FormEvent) => {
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

  const handlePay = async (e: React.FormEvent) => {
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
    if (!/^\+?[0-9]{10,15}$/.test(phone.replace(/\s/g, ''))) {
      setError('Enter a valid mobile number (for example 01712345678).');
      return;
    }

    setPaying(true);
    try {
      const result = await startPlanPayment({
        planId: plan.id,
        agencyName: agencyName.trim(),
        email: contactEmail.trim().toLowerCase(),
        phone: phone.trim(),
      });
      savePendingPayment({
        orderId: result.orderId,
        planId: plan.id,
        agencyName: agencyName.trim(),
        email: contactEmail.trim().toLowerCase(),
        createdAt: new Date().toISOString(),
      });
      window.location.assign(result.redirectUrl);
    } catch (err: any) {
      setError(err?.message || 'Could not start the payment. Please try again.');
      setPaying(false);
    }
  };

  if (activated) {
    return (
      <div
        className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/50 animate-fade-in"
        role="dialog"
        aria-modal="true"
        onClick={onClose}
      >
        <div
          className="w-full max-w-md rounded-lg bg-white dark:bg-[#101211] border border-zinc-200 dark:border-zinc-800 shadow-xl p-6 animate-card-in"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="w-12 h-12 rounded-lg bg-primary-50 dark:bg-primary-950/60 text-primary-800 dark:text-primary-200 flex items-center justify-center mb-4">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-zinc-900 dark:text-white">Plan activated</h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            {activated.planName} is now active for this workspace.
          </p>

          <div className="mt-5 rounded-lg border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Plan</span>
              <span className="text-xs font-semibold text-zinc-900 dark:text-white">{activated.planName} • {activated.price}</span>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Active from</span>
              <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">{formatExpiry(activated.startedAt)}</span>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Expires</span>
              <span className="text-xs font-semibold text-primary-800 dark:text-primary-200">{formatExpiry(activated.expiresAt)}</span>
            </div>
            {activated.agencyName && (
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Agency</span>
                <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 text-right">{activated.agencyName}</span>
              </div>
            )}
          </div>

          <div className="mt-3 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 flex items-start gap-2">
            <Lock className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
            <p className="text-[11px] text-amber-800 dark:text-amber-200 leading-relaxed">
              On <strong>{formatExpiry(activated.expiresAt)}</strong>, all users are locked automatically. Renew before that date and time to keep access.
            </p>
          </div>

          <div className="mt-5 flex items-center gap-2">
            {onSignIn && (
              <button
                type="button"
                onClick={() => { onClose(); onSignIn(); }}
                className="flex-1 py-2.5 px-4 rounded-lg bg-primary-700 text-white text-xs font-semibold hover:bg-primary-800 transition-colors flex items-center justify-center gap-1.5"
              >
                Sign in now <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className={`${onSignIn ? '' : 'flex-1'} py-2.5 px-4 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors`}
            >
              Done
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isCustom) {
    return (
      <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/50 animate-fade-in" role="dialog" aria-modal="true" onClick={onClose}>
        <div className="w-full max-w-md rounded-lg bg-white dark:bg-[#101211] border border-zinc-200 dark:border-zinc-800 shadow-xl p-6 animate-card-in" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-zinc-900 dark:text-white">{plan.name} plan</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">{plan.description}</p>
            </div>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800" aria-label="Close">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="mt-4 p-4 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
            {plan.name} is a custom contract. Our team will set your start date, expiry date and contract terms with you.
          </div>
          <button type="button" onClick={onClose} className="mt-5 w-full py-2.5 px-4 rounded-lg bg-primary-700 text-white text-xs font-semibold hover:bg-primary-800 transition-colors">
            Close
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/50 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={`Activate ${plan.name} plan`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-lg bg-white dark:bg-[#101211] border border-zinc-200 dark:border-zinc-800 shadow-xl p-6 animate-card-in max-h-[90vh] overflow-y-auto custom-scrollbar"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-zinc-900 dark:text-white">
              {isPaid ? (mode === 'pay' ? `Get ${plan.name}` : `Activate ${plan.name}`) : `Activate ${plan.name}`}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">{plan.description}</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60">
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-primary-700 dark:text-primary-300">Selected plan</div>
              <div className="text-lg font-bold text-zinc-900 dark:text-white">{plan.name}</div>
            </div>
            <div className="text-right">
              <div className="text-lg font-bold text-zinc-900 dark:text-white tabular-nums">{plan.price}</div>
              <div className="text-[10px] text-zinc-500 dark:text-zinc-400">{plan.period}</div>
            </div>
          </div>
          <div className="mt-3 pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5 text-[11px]">
            <div className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
              <CalendarClock className="w-3.5 h-3.5 text-primary-700 dark:text-primary-300" />
              <span>Expires {previewExpiry ? formatExpiry(previewExpiry) : '—'}</span>
            </div>
            <div className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
              <Lock className="w-3.5 h-3.5 text-amber-600" />
              <span>Auto-locks all users at expiry</span>
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-200 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {isPaid && mode === 'pay' ? (
          <form onSubmit={handlePay} className="mt-4 space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider">Agency name</label>
              <input
                type="text"
                value={agencyName}
                onChange={(e) => setAgencyName(e.target.value)}
                placeholder="Your agency or company"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider">Work email</label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="billing@agency.com"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider">Mobile number</label>
              <div className="relative">
                <Smartphone className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01712345678"
                  className={`${inputClass} pl-9`}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={paying}
              className="w-full py-2.5 px-4 rounded-lg bg-primary-700 text-white text-xs font-semibold hover:bg-primary-800 disabled:opacity-60 transition-colors flex items-center justify-center gap-1.5"
            >
              {paying ? 'Redirecting to secure payment...' : `Pay ${plan.price} securely`} <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
              You pay on SSLCommerz. After payment, you return here and receive a one-time activation code. Only a valid code can change the workspace plan.
            </p>

            <button
              type="button"
              onClick={() => { setMode('code'); setError(''); }}
              className="w-full py-2.5 px-4 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
            >
              I already have an activation code
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmitCode} className="mt-4 space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider">Agency name</label>
              <input
                type="text"
                value={agencyName}
                onChange={(e) => setAgencyName(e.target.value)}
                placeholder="Your agency or company"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider">Work email</label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="billing@agency.com"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider">Activation code</label>
              <input
                type="text"
                value={activationCode}
                onChange={(e) => setActivationCode(e.target.value.toUpperCase())}
                placeholder="RC-XXXX-XXXX-XXXX"
                autoCapitalize="characters"
                autoComplete="off"
                className={`${inputClass} font-mono font-semibold tracking-wider`}
              />
              <p className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                You receive a one-time code after payment is verified. Only a valid code can change the workspace plan.
              </p>
            </div>

            <div className="mt-4 p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-primary-700 dark:text-primary-300 flex-shrink-0 mt-0.5" />
              <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Plan changes are checked by Supabase rules. Editing browser data cannot change the plan or unlock an expired workspace.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 px-4 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-2.5 px-4 rounded-lg bg-primary-700 text-white text-xs font-semibold hover:bg-primary-800 disabled:opacity-60 transition-colors flex items-center justify-center gap-1.5"
              >
                {submitting ? 'Activating...' : 'Confirm & activate'} <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {isPaid && (
              <button
                type="button"
                onClick={() => { setMode('pay'); setError(''); }}
                className="w-full py-2 px-4 text-[11px] font-semibold text-primary-700 dark:text-primary-300 hover:underline"
              >
                Pay online instead
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
};
