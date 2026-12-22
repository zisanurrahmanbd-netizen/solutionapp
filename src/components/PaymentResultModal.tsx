import React, { useEffect, useState } from 'react';
import { CheckCircle2, Copy, AlertCircle, CalendarClock, Loader2, ArrowRight, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  fetchPaymentStatus,
  getPendingPayment,
  clearPendingPayment,
  readPaymentReturn,
  PaymentStatus,
} from '../services/paymentService';
import { PlanId } from '../services/subscriptionService';

interface PaymentResultModalProps {
  onSignIn?: () => void;
}

export const PaymentResultModal: React.FC<PaymentResultModalProps> = ({ onSignIn }) => {
  const { activatePlan, user } = useAuth();
  const initial = readPaymentReturn();
  const [params, setParams] = useState<{ result: string; orderId: string } | null>(initial);
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<PaymentStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [activating, setActivating] = useState(false);
  const [activated, setActivated] = useState(false);
  const [activationError, setActivationError] = useState('');
  const [activationSuccess, setActivationSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!params) return;
    const pending = getPendingPayment();
    if (pending && pending.orderId === params.orderId) {
      setEmail(pending.email);
    }
  }, [params?.orderId]);

  useEffect(() => {
    if (!params?.orderId || !email.trim()) return;
    if (params.result === 'failed' || params.result === 'cancelled') return;
    if (status?.status === 'paid') return;

    let cancelled = false;
    const run = async (attempt = 0) => {
      if (cancelled) return;
      setLoading(true);
      setError('');
      try {
        const next = await fetchPaymentStatus(params.orderId, email.trim().toLowerCase());
        if (cancelled) return;
        setStatus(next);
        if (next.status === 'paid') {
          clearPendingPayment();
        } else if (attempt < 5 && (next.status === 'pending' || next.status === 'failed' && params.result === 'success')) {
          setTimeout(() => run(attempt + 1), 2000);
        }
      } catch (err: any) {
        if (cancelled) return;
        if (attempt < 5) {
          setTimeout(() => run(attempt + 1), 2000);
        } else {
          setError(err?.message || 'Could not check the payment. Try again later.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    run();
    return () => { cancelled = true; };
  }, [params?.orderId, email, params?.result]);

  const close = () => {
    setParams(null);
    setStatus(null);
    setError('');
    window.history.replaceState({}, '', window.location.pathname + window.location.hash);
  };

  const check = async () => {
    if (!params?.orderId) return;
    if (!email.trim()) {
      setError('Enter the email used at checkout.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const next = await fetchPaymentStatus(params.orderId, email.trim().toLowerCase());
      setStatus(next);
      if (next.status === 'paid') clearPendingPayment();
    } catch (err: any) {
      setError(err?.message || 'Could not check the payment.');
    } finally {
      setLoading(false);
    }
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const activate = async () => {
    if (!status?.activationCode || !status.planId) return;
    setActivating(true);
    setActivationError('');
    try {
      const subscription = await activatePlan(status.planId as PlanId, {
        agencyName: status.agencyName || '',
        contactEmail: email.trim().toLowerCase(),
        activationCode: status.activationCode,
      });
      setActivated(true);
      setActivationSuccess(`${subscription.planName} is now active and expires on ${new Date(subscription.expiresAt).toLocaleString()}.`);
    } catch (err: any) {
      setActivationError(err?.message || 'Could not activate the plan. You can enter the code later in Plans & Billing.');
    } finally {
      setActivating(false);
    }
  };

  if (!params || !params.orderId) return null;

  const isFailure = params.result === 'failed' || params.result === 'cancelled' || params.result === 'error';

  return (
    <div
      className="fixed inset-0 z-[160] flex items-center justify-center p-4 bg-black/50 animate-fade-in"
      role="dialog"
      aria-modal="true"
      onClick={close}
    >
      <div
        className="w-full max-w-md rounded-lg bg-white dark:bg-[#101211] border border-zinc-200 dark:border-zinc-800 shadow-xl p-6 animate-card-in max-h-[90vh] overflow-y-auto custom-scrollbar"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-zinc-900 dark:text-white">
              {isFailure ? 'Payment not completed' : 'Payment result'}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Order {params.orderId}
            </p>
          </div>
          <button type="button" onClick={close} className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        {isFailure ? (
          <div className="mt-4 p-4 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
            {params.result === 'cancelled'
              ? 'You cancelled the payment. No charge was made. You can try again from the pricing section.'
              : 'The payment did not finish. You can try again from the pricing section. If the money was taken, keep your order number and contact support.'}
          </div>
        ) : (
          <>
            {!email && (
              <div className="mt-4 space-y-3">
                <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider">
                  Email used at checkout
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="billing@agency.com"
                  className="w-full px-3 py-2.5 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-900 dark:text-white placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-primary-600/25 focus:border-primary-600 transition-all"
                />
                <button
                  type="button"
                  onClick={check}
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-lg bg-primary-700 text-white text-xs font-semibold hover:bg-primary-800 disabled:opacity-60 transition-colors flex items-center justify-center gap-1.5"
                >
                  {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  {loading ? 'Checking...' : 'Get my code'}
                </button>
              </div>
            )}

            {email && (
              <div className="mt-4 space-y-3">
                {loading && !status && (
                  <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Checking payment...
                  </div>
                )}

                {status && (
                  <>
                    <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-4 space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Plan</span>
                        <span className="text-xs font-semibold text-zinc-900 dark:text-white">{status.planName} • {status.amount} {status.currency}</span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Agency</span>
                        <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 text-right">{status.agencyName}</span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Status</span>
                        <span className={`text-xs font-semibold ${status.status === 'paid' ? 'text-primary-700 dark:text-primary-300' : 'text-zinc-700 dark:text-zinc-200'}`}>
                          {status.status === 'paid' ? 'Paid' : status.status}
                        </span>
                      </div>
                      {status.status === 'paid' && status.validUntil && (
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Code valid until</span>
                          <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">{new Date(status.validUntil).toLocaleString()}</span>
                        </div>
                      )}
                    </div>

                    {status.status === 'paid' && status.activationCode && (
                      <div className="rounded-lg border border-primary-200 dark:border-primary-800 bg-primary-50 dark:bg-primary-950/40 p-4">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-primary-700 dark:text-primary-300 mb-2">
                          Your one-time activation code
                        </div>
                        <div className="flex items-center gap-2">
                          <code className="flex-1 text-sm font-mono font-bold tracking-wider text-zinc-900 dark:text-white break-all">
                            {status.activationCode}
                          </code>
                          <button
                            type="button"
                            onClick={() => copyCode(status.activationCode!)}
                            className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                            aria-label="Copy code"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                        </div>
                        {copied && (
                          <p className="text-[10px] text-primary-700 dark:text-primary-300 mt-2">Copied.</p>
                        )}
                        <p className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-2 leading-relaxed">
                          Save this code. Enter it in Plans & Billing to activate or renew the workspace.
                        </p>
                      </div>
                    )}

                    {status.status === 'paid' && !activated && (
                      <button
                        type="button"
                        onClick={activate}
                        disabled={activating}
                        className="w-full py-2.5 px-4 rounded-lg bg-primary-700 text-white text-xs font-semibold hover:bg-primary-800 disabled:opacity-60 transition-colors flex items-center justify-center gap-1.5"
                      >
                        {activating ? 'Activating...' : 'Activate plan now'} <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {activationError && (
                      <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-200 text-xs flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0 mt-0.5" />
                        <span>{activationError}</span>
                      </div>
                    )}

                    {activationSuccess && (
                      <div className="p-3 rounded-lg bg-primary-50 dark:bg-primary-950/40 border border-primary-200 dark:border-primary-800 text-primary-800 dark:text-primary-200 text-xs">
                        {activationSuccess}
                      </div>
                    )}

                    {status.status === 'pending' && (
                      <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 text-xs flex items-start gap-2">
                        <CalendarClock className="w-4 h-4 text-zinc-500 flex-shrink-0 mt-0.5" />
                        <span>Payment is still being confirmed. This page checks again automatically. Keep this order number.</span>
                      </div>
                    )}

                    {status.status !== 'paid' && status.status !== 'pending' && (
                      <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-200 text-xs">
                        This payment is {status.status}. You can try again from the pricing section.
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {error && (
              <div className="mt-4 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-200 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
          </>
        )}

        <div className="mt-5 flex items-center gap-2">
          {activated && onSignIn && !user && (
            <button
              type="button"
              onClick={() => { close(); onSignIn(); }}
              className="flex-1 py-2.5 px-4 rounded-lg bg-primary-700 text-white text-xs font-semibold hover:bg-primary-800 transition-colors flex items-center justify-center gap-1.5"
            >
              Sign in now <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={close}
            className={`${activated && onSignIn && !user ? '' : 'flex-1'} py-2.5 px-4 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors`}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
