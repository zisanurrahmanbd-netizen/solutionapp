import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { LanguageToggle } from '../components/LanguageToggle';
import { useBranding } from '../context/BrandingContext';
import { sendOtpToEmail } from '../services/emailService';
import { formatExpiry } from '../services/subscriptionService';
import {
  Lock, Mail, Eye, EyeOff, ArrowRight,
  Sun, Moon, ShieldCheck, KeyRound, RefreshCw, CheckCircle2, AlertCircle
} from 'lucide-react';

type Step = 'credentials' | 'otp';

interface LoginProps {
  onShowPlans?: () => void;
}

export const Login: React.FC<LoginProps> = ({ onShowPlans }) => {
  const { login, verifyOtp, generateOtp, subscription, subscriptionExpired } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { branding } = useBranding();
  const { t } = useLanguage();

  const [email, setEmail]               = useState('');
  const [password, setPassword]         = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [step, setStep]                 = useState<Step>('credentials');
  const [otpEmail, setOtpEmail]         = useState('');
  const [otpCode, setOtpCode]           = useState('');
  const [otpSending, setOtpSending]     = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const otpInputRef = useRef<HTMLInputElement>(null);

  const [error, setError]     = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = setTimeout(() => setResendCooldown(prev => prev - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCooldown]);

  useEffect(() => {
    if (step === 'otp') {
      setTimeout(() => otpInputRef.current?.focus(), 150);
    }
  }, [step]);

  useEffect(() => {
    const handleDeactivated = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      setStep('credentials');
      setError(detail?.message || 'Your account has been deactivated. Please contact your administrator.');
    };
    window.addEventListener('account_deactivated', handleDeactivated);
    return () => window.removeEventListener('account_deactivated', handleDeactivated);
  }, []);

  const handleCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const cleanEmail = email.trim().toLowerCase();
    const res = await login(cleanEmail, password);
    setLoading(false);

    if (res.result === 'ok') {
      return;
    }
    if (res.result === 'otp_required') {
      setOtpEmail(cleanEmail);
      await handleDispatchOtp(cleanEmail);
      setStep('otp');
      setResendCooldown(60);
      return;
    }
    setError(res.error || 'Login failed.');
  };

  const handleDispatchOtp = async (targetEmail: string) => {
    setOtpSending(true);
    setError('');
    const code = generateOtp(targetEmail);
    try {
      const result = await sendOtpToEmail(targetEmail, code, branding.headerText || 'Bank Recovery System');
      if (!result.success) {
        if (result.formFirstActivation) {
          setError(
            `First-time setup for ${targetEmail}: FormSubmit sent a one-time "Activate" email. ` +
            'Open that email and tap Activate, then tap Resend Code — codes land instantly after that.'
          );
        } else if (result.rateLimited) {
          setError(
            'FormSubmit is rate-limiting this network right now. Wait about a minute, then tap Resend Code.'
          );
        } else {
          setError(
            `Could not send the verification email to ${targetEmail}. ` +
            (result.details?.length ? `(${result.details.join(' · ')}) ` : '') +
            'Check your internet connection, then tap Resend Code.'
          );
        }
      }
    } catch (err) {
      console.warn('Dispatch note:', err);
      setError('Could not send the verification email. Check your internet connection, then tap Resend Code.');
    } finally {
      setOtpSending(false);
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const res = await verifyOtp(otpEmail, otpCode.trim());
    setLoading(false);

    if (!res.success) {
      setError(res.error || 'Invalid verification code.');
      return;
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || otpSending) return;
    setOtpCode('');
    setError('');
    await handleDispatchOtp(otpEmail);
    setResendCooldown(60);
  };

  const handleBackToLogin = () => {
    setStep('credentials');
    setOtpCode('');
    setError('');
  };

  const inputClass = 'w-full pl-10 pr-3 py-2.5 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-900 dark:text-white placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-primary-600/25 focus:border-primary-600 transition-all';

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-white dark:bg-[#0b0d0c] text-zinc-900 dark:text-zinc-100">
      {/* Left: brand panel */}
      <div className="relative hidden lg:flex flex-col justify-between p-10 bg-zinc-900 text-white">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-primary-600 flex items-center justify-center text-white text-lg overflow-hidden">
            {branding.customLogoUrl ? (
              <img src={branding.customLogoUrl} alt="Logo" className="w-full h-full object-cover" onError={(e) => (e.currentTarget.style.display = 'none')} />
            ) : (
              <i className={`fa-solid ${branding.logoIcon || 'fa-vault'}`}></i>
            )}
          </div>
          <div>
            <div className="text-white font-bold tracking-tight text-base">{branding.headerText || 'RecoveryCORE'}</div>
            <div className="text-zinc-400 text-[11px] font-medium uppercase tracking-[0.12em]">{branding.underText || 'Recovery Operations'}</div>
          </div>
        </div>

        <div className="max-w-md space-y-6">
          <div className="w-10 h-px bg-primary-500" />
          <h1 className="text-3xl font-bold text-white leading-tight tracking-tight">
            Recovery work, kept in order.
          </h1>
          <p className="text-zinc-400 text-sm leading-relaxed">
            Track files, agents, collections and live GPS across every bank in one workspace. Built for teams that need clear numbers and controlled access.
          </p>
          <div className="border-t border-zinc-800 pt-4 space-y-3">
            {['Multi-company workspaces', 'Plan-based functions and limits', 'Live agent tracking', 'CSV / PDF exports'].map((f) => (
              <div key={f} className="flex items-center gap-2.5 text-xs text-zinc-300">
                <span className="w-1 h-1 rounded-full bg-primary-400" />
                {f}
              </div>
            ))}
          </div>
        </div>

        <div className="text-zinc-500 text-[11px]">
          © {new Date().getFullYear()} {branding.headerText || 'RecoveryCORE'} — Secure workspace
        </div>
      </div>

      {/* Right: form */}
      <div className="flex items-center justify-center p-4 sm:p-6 relative">
        <div className="absolute top-4 right-4 sm:top-6 sm:right-6 flex items-center gap-2">
          <LanguageToggle />
          <button
            type="button"
            onClick={toggleTheme}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
          >
            {theme === 'dark' ? (
              <span className="inline-flex items-center gap-1.5 text-amber-400">
                <Sun className="w-4 h-4" />
                <span className="hidden sm:inline">{t('top.light_mode', 'Light Mode')}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-primary-700">
                <Moon className="w-4 h-4" />
                <span className="hidden sm:inline">{t('top.dark_mode', 'Dark Mode')}</span>
              </span>
            )}
          </button>
        </div>

        <div className="w-full max-w-md">
          <div className="mb-7">
            <div className="lg:hidden flex items-center gap-2.5 mb-6">
              <div className="w-9 h-9 rounded-lg bg-primary-700 text-white flex items-center justify-center overflow-hidden">
                {branding.customLogoUrl ? (
                  <img src={branding.customLogoUrl} alt="Logo" className="w-full h-full object-cover" onError={(e) => (e.currentTarget.style.display = 'none')} />
                ) : (
                  <i className={`fa-solid ${branding.logoIcon || 'fa-vault'}`}></i>
                )}
              </div>
              <div className="text-sm font-bold">{branding.headerText || 'RecoveryCORE'}</div>
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
              {step === 'otp'
                ? t('login.otp_title', '2-Step Verification')
                : (branding.loginTitle || t('login.signin_title', 'Welcome back'))}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5">
              {step === 'otp'
                ? t('login.otp_subtitle', 'Enter the 6-digit security code sent to your Gmail')
                : (branding.loginSubtitle || 'Sign in to your workspace to continue')}
            </p>
          </div>

          <div className="bg-white dark:bg-[#101211] border border-zinc-200 dark:border-zinc-800 rounded-lg p-6 sm:p-7">

            {subscriptionExpired && !error && (
              <div className="mb-5 p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-200">
                <div className="flex items-start gap-2">
                  <Lock className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-xs font-semibold">Workspace plan expired</p>
                    <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-1 leading-relaxed">
                      Your {subscription.planName} plan ended on {formatExpiry(subscription.expiresAt)}. All users are locked until the plan is renewed.
                    </p>
                    {onShowPlans && (
                      <button
                        type="button"
                        onClick={onShowPlans}
                        className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 text-white text-[11px] font-semibold hover:bg-amber-700 transition-colors"
                      >
                        View plans & renew <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div className="mb-5 p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-200 text-xs flex items-center gap-2 animate-fade-in">
                <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {step === 'credentials' && (
              <form onSubmit={handleCredentials} className="space-y-4" autoComplete="off">
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider">
                    {t('login.email', 'Email Address')}
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-400">
                      <Mail className="w-4 h-4" />
                    </div>
                    <input
                      type="email"
                      required
                      autoComplete="off"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider">
                    {t('login.password', 'Password')}
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-400">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className={`${inputClass} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-zinc-400 hover:text-zinc-600 dark:hover:text-white transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4 text-primary-700" /> : <Eye className="w-4 h-4 text-zinc-400" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-lg bg-primary-700 hover:bg-primary-800 disabled:opacity-60 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 mt-2"
                >
                  <span>{loading ? t('login.checking', 'Authenticating...') : t('login.submit', 'Sign In')}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <div className="mt-4 p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-start gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-primary-700 dark:text-primary-300 flex-shrink-0 mt-0.5" />
                  <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    {t('login.security_note', '2-Step Verification protected: A one-time code will be dispatched to your registered Gmail on new login.')}
                  </p>
                </div>
              </form>
            )}

            {step === 'otp' && (
              <form onSubmit={handleOtpSubmit} className="space-y-5">
                {!error && (
                  <div className="flex items-start gap-3 p-4 rounded-lg bg-primary-50 dark:bg-primary-950/40 border border-primary-200 dark:border-primary-900/60">
                    <div className="w-9 h-9 rounded-lg bg-primary-100 dark:bg-primary-900/60 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <Mail className="w-4 h-4 text-primary-800 dark:text-primary-200" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-semibold text-primary-900 dark:text-primary-100">
                          {otpSending ? t('login.otp_sending', 'Dispatching code to Gmail...') : t('login.otp_sent', 'Code Dispatched to Gmail')}
                        </p>
                        <CheckCircle2 className="w-3.5 h-3.5 text-primary-600" />
                      </div>
                      <p className="text-[11px] text-zinc-600 dark:text-zinc-300 mt-1">
                        Sent to <span className="font-semibold text-primary-800 dark:text-primary-200 font-mono">{otpEmail}</span>
                      </p>
                      <p className="text-[10px] text-zinc-500 mt-1 leading-relaxed">
                        Check your <strong className="text-zinc-600 dark:text-zinc-300">Inbox</strong> or <strong className="text-zinc-600 dark:text-zinc-300">Spam / Junk folder</strong>. Your code arrives in the email with a <strong className="text-zinc-600 dark:text-zinc-300">🔐 code in the subject</strong> — ignore any "Confirm your email address" email; that one has no code.
                      </p>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider">
                    {t('login.otp_label', '6-Digit Verification Code')}
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-400">
                      <KeyRound className="w-4 h-4" />
                    </div>
                    <input
                      ref={otpInputRef}
                      type="text"
                      required
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      pattern="[0-9]{6}"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000"
                      className="w-full pl-10 pr-3.5 py-3 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-xl font-mono font-semibold tracking-[0.4em] text-zinc-900 dark:text-white placeholder-zinc-300 focus:outline-none focus:ring-2 focus:ring-primary-600/25 focus:border-primary-600 transition-all text-center"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-zinc-500 mt-1.5">
                    <span>{t('login.otp_expires', 'Code is valid for 10 minutes')}</span>
                    <span>{otpCode.length}/6 digits</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading || otpCode.length !== 6}
                  className="w-full py-2.5 px-4 rounded-lg bg-primary-700 hover:bg-primary-800 disabled:opacity-60 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{loading ? t('login.verifying', 'Verifying...') : t('login.verify_otp', 'Verify & Sign In')}</span>
                </button>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={resendCooldown > 0 || otpSending}
                    className="text-xs text-primary-700 dark:text-primary-300 hover:underline font-semibold flex items-center gap-1.5 disabled:opacity-50 disabled:no-underline"
                  >
                    <RefreshCw className={`w-3 h-3 ${otpSending ? 'animate-spin' : ''}`} />
                    <span>
                      {otpSending
                        ? 'Sending...'
                        : resendCooldown > 0
                        ? `Resend Code (${resendCooldown}s)`
                        : t('login.resend_otp', 'Resend Code')}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleBackToLogin}
                    className="text-xs text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-200 font-medium"
                  >
                    ← {t('login.back_to_login', 'Back to Login')}
                  </button>
                </div>
              </form>
            )}
          </div>

          <p className="text-center text-[10px] text-zinc-500 mt-6">
            {t('login.secure_footer', 'Secured with 2-step email verification • Authorized personnel only')}
          </p>
          {onShowPlans && (
            <div className="text-center mt-4">
              <button
                type="button"
                onClick={onShowPlans}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary-700 dark:text-primary-300 hover:underline"
              >
                View plans & pricing <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
