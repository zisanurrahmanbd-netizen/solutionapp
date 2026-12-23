import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { useBranding } from '../context/BrandingContext';
import { sendOtpToEmail } from '../services/emailService';
import { formatExpiry } from '../services/subscriptionService';
import {
  Lock, Mail, Eye, EyeOff, ArrowRight,
  Sun, Moon, ShieldCheck, KeyRound, RefreshCw, CheckCircle2, AlertCircle,
  Building2, SlidersHorizontal, MapPin, Download
} from 'lucide-react';

type Step = 'credentials' | 'otp';

interface LoginProps {
  onShowPlans?: () => void;
}

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;

const PILL_CLASS =
  'inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/45 bg-white/15 px-3.5 py-2.5 text-[13px] font-semibold text-white backdrop-blur-md transition hover:bg-white/25 sm:px-4 sm:text-sm';

const DOCK_ITEMS = [
  { Icon: Building2, label: 'Multi-company workspaces' },
  { Icon: SlidersHorizontal, label: 'Plan-based functions and limits' },
  { Icon: MapPin, label: 'Live agent tracking' },
  { Icon: Download, label: 'CSV / PDF exports' },
];

export const Login: React.FC<LoginProps> = ({ onShowPlans }) => {
  const { login, verifyOtp, generateOtp, subscription, subscriptionExpired } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { branding } = useBranding();
  const { t, language, toggleLanguage } = useLanguage();

  const [email, setEmail]               = useState('');
  const [password, setPassword]         = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberDevice, setRememberDevice] = useState<boolean>(() => {
    try { return localStorage.getItem('recovery_remember_device') !== '0'; } catch (_) { return true; }
  });
  const [forgotNote, setForgotNote]     = useState(false);

  const [step, setStep]                 = useState<Step>('credentials');
  const [otpEmail, setOtpEmail]         = useState('');
  const [otpCode, setOtpCode]           = useState('');
  const [otpSending, setOtpSending]     = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const otpInputRef = useRef<HTMLInputElement>(null);

  const [error, setError]     = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    try { localStorage.setItem('recovery_remember_device', rememberDevice ? '1' : '0'); } catch (_) {}
  }, [rememberDevice]);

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
    setForgotNote(false);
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

  const fieldClass =
    'h-[56px] w-full rounded-full border border-white/60 bg-white/10 pl-[52px] text-[15px] text-white placeholder-white/85 outline-none transition focus:border-white focus:bg-white/15 focus:ring-2 focus:ring-white/25';

  return (
    <div
      className="relative min-h-screen w-full overflow-hidden bg-[#1d4a2c] text-white"
      style={{ fontFamily: '"Plus Jakarta Sans", "Inter Variable", Inter, system-ui, sans-serif' }}
    >
      {/* Full-screen background photo */}
      <div className="absolute inset-0" aria-hidden="true">
        <img
          src={asset('images/login-hills.jpg')}
          alt=""
          className="h-full w-full object-cover object-center"
        />
        <div className={`absolute inset-0 ${theme === 'dark' ? 'bg-[#06160c]/25' : 'bg-[#06160c]/10'}`} />
        <div className="absolute inset-0 bg-gradient-to-b from-[#08200f]/20 via-transparent to-[#06160c]/45" />
      </div>

      <div className="relative z-10 flex min-h-screen flex-col">
        {/* Top bar */}
        <header className="flex items-center justify-between gap-3 px-4 pt-5 sm:px-8">
          <button type="button" onClick={onShowPlans} className={PILL_CLASS}>
            <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-white/15">
              {branding.customLogoUrl ? (
                <img
                  src={branding.customLogoUrl}
                  alt="Logo"
                  className="h-full w-full object-cover"
                  onError={(e) => (e.currentTarget.style.display = 'none')}
                />
              ) : (
                <i className="fa-solid fa-chart-pie text-[13px]"></i>
              )}
            </span>
            Solution
          </button>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={toggleLanguage}
              title={language === 'en' ? 'Switch to Bangla (বাংলায় পরিবর্তন করুন)' : 'Switch to English (ইংরেজিতে পরিবর্তন করুন)'}
              className={PILL_CLASS}
            >
              <span className={language === 'en' ? 'font-extrabold' : 'font-medium opacity-75'}>EN</span>
              <span className="opacity-60">/</span>
              <span className={language === 'bn' ? 'font-extrabold' : 'font-medium opacity-75'}>বাংলা</span>
            </button>
            <button type="button" onClick={toggleTheme} className={PILL_CLASS}>
              {theme === 'dark' ? (
                <>
                  <Sun className="h-4 w-4" />
                  <span>Light mode</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4" />
                  <span>Dark mode</span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* Center content */}
        <main className="flex flex-1 flex-col items-center justify-center px-4 py-6 sm:px-6">
          <h1 className="mb-5 text-center text-[32px] font-semibold leading-tight tracking-[-0.03em] text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.45)] sm:mb-6 sm:text-[44px] lg:text-[50px]">
            Recovery work, kept in order.
          </h1>

          <div
            className="w-full max-w-[520px] rounded-[32px] border border-white/45 px-5 py-6 shadow-[0_32px_90px_rgba(4,20,10,0.55)] backdrop-blur-2xl sm:rounded-[38px] sm:px-10 sm:py-8"
            style={{
              background:
                'linear-gradient(160deg, rgba(126,168,96,0.60) 0%, rgba(58,102,52,0.66) 45%, rgba(38,78,42,0.74) 100%)',
            }}
          >
            <div className="flex justify-center">
              <div className="flex h-[62px] w-[62px] items-center justify-center overflow-hidden rounded-[20px] bg-gradient-to-b from-[#e9f8ad] to-[#cfe26f] text-[#173617] shadow-[0_12px_30px_rgba(6,28,10,0.35)]">
                {branding.customLogoUrl ? (
                  <img
                    src={branding.customLogoUrl}
                    alt="Logo"
                    className="h-full w-full object-cover"
                    onError={(e) => (e.currentTarget.style.display = 'none')}
                  />
                ) : (
                  <i className="fa-solid fa-chart-pie text-[24px]"></i>
                )}
              </div>
            </div>

            <h2 className="mt-4 text-center text-[26px] font-semibold tracking-[-0.02em] text-white sm:text-[30px]">
              {step === 'otp'
                ? t('login.otp_title', '2-Step Verification')
                : 'Welcome back'}
            </h2>
            <p className="mt-2 text-center text-[13.5px] leading-relaxed text-white/85 sm:text-sm">
              {step === 'otp'
                ? t('login.otp_subtitle', 'Enter the 6-digit security code sent to your Gmail')
                : 'Multi-bank loan and credit card recovery tracking'}
            </p>

            <div className="mt-6">
              {subscriptionExpired && !error && (
                <div className="mb-5 rounded-2xl border border-amber-200/50 bg-amber-950/45 p-3.5 text-amber-50">
                  <div className="flex items-start gap-2">
                    <Lock className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-200" />
                    <div className="flex-1">
                      <p className="text-xs font-semibold">Workspace plan expired</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-amber-100/90">
                        Your {subscription.planName} plan ended on {formatExpiry(subscription.expiresAt)}. All users are locked until the plan is renewed.
                      </p>
                      {onShowPlans && (
                        <button
                          type="button"
                          onClick={onShowPlans}
                          className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-200 px-3.5 py-1.5 text-[11px] font-semibold text-amber-950 transition hover:bg-amber-100"
                        >
                          View plans & renew <ArrowRight className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {error && (
                <div className="animate-fade-in mb-5 flex items-start gap-2 rounded-2xl border border-rose-200/50 bg-rose-950/55 px-4 py-3 text-[12px] leading-relaxed text-rose-50">
                  <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-rose-200" />
                  <span>{error}</span>
                </div>
              )}

              {step === 'credentials' && (
                <form onSubmit={handleCredentials} className="space-y-3.5" autoComplete="off">
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-white/90" />
                    <input
                      type="email"
                      required
                      autoComplete="off"
                      aria-label="Email address"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email address"
                      className={`${fieldClass} pr-5`}
                    />
                  </div>

                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-white/90" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      aria-label="Password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password"
                      className={`${fieldClass} pr-14`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute inset-y-0 right-0 flex items-center pr-6 text-white/90 transition hover:text-white"
                    >
                      {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-0.5 text-[13px] text-white/95">
                    <label className="flex cursor-pointer select-none items-center gap-2">
                      <input
                        type="checkbox"
                        checked={rememberDevice}
                        onChange={(e) => setRememberDevice(e.target.checked)}
                        className="h-[15px] w-[15px] cursor-pointer accent-[#d7ec86]"
                      />
                      <span>{t('login.remember', 'Remember this device')}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setForgotNote((v) => !v)}
                      className="font-semibold text-white transition hover:text-[#e9f8ad] hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>

                  {forgotNote && (
                    <p className="rounded-2xl border border-white/30 bg-white/10 px-4 py-2.5 text-[12px] leading-relaxed text-white/90">
                      Password reset is done by your administrator. Contact your company owner to get a new password.
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="mt-1 flex h-[56px] w-full items-center justify-center gap-2 rounded-full bg-gradient-to-b from-[#e9f8ad] to-[#cfe26f] px-6 text-[16px] font-extrabold text-[#1b2f0f] shadow-[0_18px_40px_rgba(6,28,10,0.35)] transition hover:brightness-[1.04] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {loading ? t('login.checking', 'Authenticating...') : t('login.submit', 'Sign in to dashboard')}
                  </button>

                  <p className="flex items-center justify-center gap-2 pt-1 text-center text-[12px] text-white/90">
                    <ShieldCheck className="h-4 w-4 flex-shrink-0" />
                    2-step verification: a code is sent to your Gmail
                  </p>

                  {onShowPlans && (
                    <div className="pt-1 text-center">
                      <button
                        type="button"
                        onClick={onShowPlans}
                        className="text-[13px] font-semibold text-white underline underline-offset-4 transition hover:text-[#e9f8ad]"
                      >
                        View plans and pricing
                      </button>
                    </div>
                  )}
                </form>
              )}

              {step === 'otp' && (
                <form onSubmit={handleOtpSubmit} className="space-y-4">
                  {!error && (
                    <div className="rounded-2xl border border-white/35 bg-white/10 p-4">
                      <div className="flex items-start gap-3">
                        <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-white/15">
                          <Mail className="h-4 w-4 text-white" />
                        </span>
                        <div className="flex-1">
                          <div className="flex items-center gap-1.5 text-[13px] font-semibold text-white">
                            {otpSending ? t('login.otp_sending', 'Dispatching code to Gmail...') : t('login.otp_sent', 'Code Dispatched to Gmail')}
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#e9f8ad]" />
                          </div>
                          <p className="mt-1 text-[12px] text-white/85">
                            Sent to <span className="font-mono font-semibold text-white">{otpEmail}</span>
                          </p>
                          <p className="mt-1 text-[11px] leading-relaxed text-white/75">
                            Check your <strong className="text-white">Inbox</strong> or <strong className="text-white">Spam / Junk folder</strong>. Your code arrives in the email with a <strong className="text-white">🔐 code in the subject</strong> — ignore any &quot;Confirm your email address&quot; email; that one has no code.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="mb-2 block text-[12px] font-semibold uppercase tracking-wider text-white/80">
                      {t('login.otp_label', '6-Digit Verification Code')}
                    </label>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-white/90" />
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
                        className="h-[62px] w-full rounded-full border border-white/60 bg-white/10 pl-[52px] pr-5 text-center text-2xl font-mono font-semibold tracking-[0.45em] text-white placeholder-white/40 outline-none transition focus:border-white focus:bg-white/15 focus:ring-2 focus:ring-white/25"
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between px-2 text-[11px] text-white/80">
                      <span>{t('login.otp_expires', 'Code is valid for 10 minutes')}</span>
                      <span>{otpCode.length}/6 digits</span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || otpCode.length !== 6}
                    className="flex h-[58px] w-full items-center justify-center gap-2 rounded-full bg-gradient-to-b from-[#e9f8ad] to-[#cfe26f] px-6 text-[16px] font-extrabold text-[#1b2f0f] shadow-[0_18px_40px_rgba(6,28,10,0.35)] transition hover:brightness-[1.04] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <ShieldCheck className="h-[18px] w-[18px]" />
                    <span>{loading ? t('login.verifying', 'Verifying...') : t('login.verify_otp', 'Verify & Sign In')}</span>
                  </button>

                  <div className="flex items-center justify-between gap-3 px-1 pt-1 text-[12.5px]">
                    <button
                      type="button"
                      onClick={handleResendOtp}
                      disabled={resendCooldown > 0 || otpSending}
                      className="inline-flex items-center gap-1.5 font-semibold text-white underline underline-offset-4 transition hover:text-[#e9f8ad] disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60"
                    >
                      <RefreshCw className={`h-3 w-3 ${otpSending ? 'animate-spin' : ''}`} />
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
                      className="font-medium text-white/85 transition hover:text-white"
                    >
                      ← {t('login.back_to_login', 'Back to Login')}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </main>

        {/* Bottom feature dock */}
        <div className="px-4 pb-5 sm:px-8 sm:pb-6">
          <div className="mx-auto grid max-w-[1180px] grid-cols-2 gap-x-4 gap-y-3 rounded-[28px] border border-white/45 bg-white/10 px-6 py-4 backdrop-blur-xl sm:flex sm:items-center sm:justify-between sm:gap-4 sm:rounded-full sm:px-10 sm:py-4">
            {DOCK_ITEMS.map(({ Icon, label }) => (
              <div key={label} className="flex items-center gap-2.5 text-[12.5px] font-semibold leading-snug text-white sm:text-[14px]">
                <Icon className="h-[18px] w-[18px] flex-shrink-0 text-white" strokeWidth={1.8} />
                <span>{label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
