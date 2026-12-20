import React, { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CalendarClock,
  Check,
  CreditCard,
  Crown,
  FolderKanban,
  Lock,
  MapPin,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useBranding } from '../context/BrandingContext';
import { useToast } from '../components/ui/Toast';
import { PlanCheckoutModal } from '../components/PlanCheckoutModal';
import {
  PLANS,
  Plan,
  formatExpiry,
  getPlanForSubscription,
  isSubscriptionExpired,
} from '../services/subscriptionService';

interface PublicSiteProps {
  onSignIn: () => void;
}

const STEPS = [
  {
    title: 'Choose a plan',
    text: 'Compare Starter, Pro and Enterprise. See the price, features and expiry rule before you activate.',
  },
  {
    title: 'Activate with your code',
    text: 'After payment is verified, enter your agency details and one-time activation code. Only a valid code can change the plan.',
  },
  {
    title: 'Run your team',
    text: 'Track cases, agents, collections, live GPS and reports in one simple workspace.',
  },
  {
    title: 'Auto-lock at expiry',
    text: 'On the expiry date and time, every user is signed out and blocked automatically.',
  },
];

const REASONS = [
  {
    icon: FolderKanban,
    title: 'Built for recovery agencies',
    text: 'Track bank and MNC files, expiry dates, agents and collections in one place.',
  },
  {
    icon: MapPin,
    title: 'Live agent tracking',
    text: 'See agent locations and device sessions across your team.',
  },
  {
    icon: BarChart3,
    title: 'Reports that matter',
    text: 'Agent performance, expiry matrix and collection reports ready to export.',
  },
  {
    icon: ShieldCheck,
    title: 'Role-based access',
    text: 'Admins, managers, CS and agents see only what they need.',
  },
  {
    icon: CreditCard,
    title: 'Simple plan control',
    text: 'Every purchase shows the plan, start date and expiry date in plain language.',
  },
  {
    icon: Lock,
    title: 'Automatic expiry lock',
    text: 'No manual cleanup. The workspace locks itself when the plan ends.',
  },
];

export const PublicSite: React.FC<PublicSiteProps> = ({ onSignIn }) => {
  const { subscription } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { branding } = useBranding();
  const { showToast } = useToast();
  const [checkoutPlan, setCheckoutPlan] = useState<Plan | null>(null);

  const currentPlan = getPlanForSubscription(subscription);
  const expired = isSubscriptionExpired(subscription);
  const brandName = branding.headerText || 'RecoveryCORE';

  const choosePlan = (plan: Plan) => {
    if (!plan.selfServe) {
      showToast('Enterprise plans are set up by our team. Contact support to activate one.', { kind: 'info' });
      return;
    }
    setCheckoutPlan(plan);
  };

  return (
    <div className="min-h-screen scroll-smooth bg-zinc-50 dark:bg-[#07070c] text-zinc-900 dark:text-zinc-100 overflow-x-hidden">
      {/* Header */}
      <header className="sticky top-0 z-40 glass border-b border-indigo-100/60 dark:border-indigo-900/30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-brand-gradient text-white flex items-center justify-center text-lg shadow-lg shadow-indigo-500/40 overflow-hidden flex-shrink-0">
              {branding.customLogoUrl ? (
                <img src={branding.customLogoUrl} alt="Logo" className="w-full h-full object-cover" onError={(e) => (e.currentTarget.style.display = 'none')} />
              ) : (
                <i className={`fa-solid ${branding.logoIcon || 'fa-vault'}`}></i>
              )}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-white truncate">{brandName}</div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                {branding.underText || 'SaaS Recovery Platform'}
              </div>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-xs font-bold text-slate-600 dark:text-slate-300">
            <a href="#how" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">How it works</a>
            <a href="#why" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">Why choose us</a>
            <a href="#pricing" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">Pricing</a>
          </nav>

          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
              className="p-2 rounded-xl bg-white/70 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-slate-300 hover:border-indigo-300 dark:hover:border-indigo-700 transition-all"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-indigo-600" />}
            </button>
            <button
              type="button"
              onClick={onSignIn}
              className="px-3.5 sm:px-4 py-2 rounded-xl bg-brand-gradient text-white text-xs font-bold shadow-lg shadow-indigo-500/30 hover:opacity-90 transition-all flex items-center gap-1.5"
            >
              Sign in <ArrowRight className="w-3.5 h-3.5 hidden sm:block" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute -top-40 -left-24 w-[28rem] h-[28rem] rounded-full bg-indigo-500/20 blur-3xl animate-float" />
          <div className="absolute top-10 -right-28 w-[30rem] h-[30rem] rounded-full bg-violet-500/20 blur-3xl animate-float" style={{ animationDelay: '1.5s' }} />
        </div>

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-14 pb-16 sm:pt-20 sm:pb-24 grid lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-6 animate-page-in">
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold border border-indigo-200/70 dark:border-indigo-800/50">
              <Sparkles className="w-3.5 h-3.5" />
              Plans for every recovery agency
            </span>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.08] text-slate-900 dark:text-white">
              Run recovery operations.
              <span className="block text-gradient mt-1">Pay for the plan you need.</span>
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              One workspace for cases, agents, collections, live GPS and reports. Pick a plan, see the exact expiry date and let the workspace lock itself when the plan ends.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <a
                href="#pricing"
                className="px-5 py-3 rounded-2xl bg-brand-gradient text-white text-sm font-bold shadow-xl shadow-indigo-500/30 hover:opacity-90 transition-all flex items-center justify-center gap-2"
              >
                See plans & pricing <ArrowRight className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={onSignIn}
                className="px-5 py-3 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-sm font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-400 transition-all"
              >
                Sign in to your workspace
              </button>
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-500" /> Clear price and expiry up front</span>
              <span className="inline-flex items-center gap-1.5"><Lock className="w-3.5 h-3.5 text-amber-500" /> Auto-lock at expiry</span>
              <span className="inline-flex items-center gap-1.5"><RefreshCw className="w-3.5 h-3.5 text-indigo-500" /> Renew any time</span>
            </div>
          </div>

          {/* Plan status card */}
          <div className="relative animate-card-in">
            <div className="relative overflow-hidden rounded-3xl p-6 sm:p-7 bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 shadow-2xl hover-lift noise">
              <div className="absolute inset-x-0 top-0 h-1 bg-brand-gradient" />
              <div className="flex items-center justify-between gap-3 mb-5">
                <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">Workspace plan</div>
                <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${expired ? 'bg-rose-500/10 text-rose-600 dark:text-rose-300' : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'}`}>
                  {expired ? 'Expired' : 'Active'}
                </span>
              </div>

              <div className="flex items-center gap-4">
                <div className={`w-12 h-12 rounded-2xl text-white flex items-center justify-center shadow-lg ${expired ? 'bg-rose-500 shadow-rose-500/30' : 'bg-brand-gradient shadow-indigo-500/30'}`}>
                  {expired ? <Lock className="w-6 h-6" /> : <Crown className="w-6 h-6" />}
                </div>
                <div>
                  <div className="text-xl font-extrabold text-slate-900 dark:text-white">{currentPlan.name}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{subscription.price}{currentPlan.period ? ` ${currentPlan.period}` : ''}</div>
                </div>
              </div>

              <div className="mt-5 p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40">
                <div className="flex items-start gap-2.5">
                  <CalendarClock className="w-4 h-4 text-indigo-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
                      {expired ? 'Expired on' : 'Expires on'}
                    </div>
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white mt-0.5">
                      {formatExpiry(subscription.expiresAt)}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {expired ? 'Users are locked until the plan is renewed.' : 'Renew before this date and time to keep access.'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-3 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 flex items-start gap-2">
                <Lock className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                <p className="text-[11px] text-amber-800 dark:text-amber-200 leading-relaxed">
                  On the expiry date and time, all users are locked automatically. No admin action is needed.
                </p>
              </div>
            </div>

            <div className="hidden sm:flex absolute -bottom-5 -left-4 items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 shadow-xl">
              <span className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                <Users className="w-4 h-4" />
              </span>
              <div>
                <div className="text-[11px] font-extrabold text-slate-900 dark:text-white">One workspace</div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">Admins, managers, CS and agents</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="relative max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
        <div className="max-w-2xl mx-auto text-center mb-10">
          <div className="text-[11px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400 mb-2">How it works</div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">From plan choice to automatic lock, in four clear steps.</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-3">No hidden steps. You see the price, the expiry date and the lock rule before you activate.</p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {STEPS.map((step, index) => (
            <div key={step.title} className="p-5 rounded-3xl bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 shadow-sm hover-lift">
              <div className="flex items-center justify-between mb-4">
                <div className="w-9 h-9 rounded-xl bg-brand-gradient text-white text-sm font-black flex items-center justify-center shadow-lg shadow-indigo-500/25">
                  {index + 1}
                </div>
                {index === 0 && <CreditCard className="w-4 h-4 text-slate-300 dark:text-zinc-700" />}
                {index === 1 && <Zap className="w-4 h-4 text-slate-300 dark:text-zinc-700" />}
                {index === 2 && <Users className="w-4 h-4 text-slate-300 dark:text-zinc-700" />}
                {index === 3 && <Lock className="w-4 h-4 text-slate-300 dark:text-zinc-700" />}
              </div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{step.title}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mt-1.5">{step.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Why choose */}
      <section id="why" className="relative bg-white/60 dark:bg-zinc-950/40 border-y border-slate-200/70 dark:border-zinc-800/60">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <div className="max-w-2xl mb-10">
            <div className="text-[11px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400 mb-2">Why choose {brandName}</div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">Everything a recovery agency needs, without extra admin work.</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-3">Built for daily recovery operations, from file allocation to collection reports and plan expiry.</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {REASONS.map((reason) => {
              const Icon = reason.icon;
              return (
                <div key={reason.title} className="p-5 rounded-3xl bg-zinc-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 hover-lift">
                  <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{reason.title}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mt-1.5">{reason.text}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="relative max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
        <div className="max-w-2xl mx-auto text-center mb-10">
          <div className="text-[11px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400 mb-2">Pricing</div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">Choose the plan that matches your agency.</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-3">Each self-serve plan starts when you activate it and auto-locks all users on its expiry date and time.</p>
        </div>
        <div className="grid md:grid-cols-3 gap-5 items-stretch">
          {PLANS.map((plan) => (
            <div
              key={plan.id}
              className={`p-6 rounded-3xl border shadow-sm transition-all hover-lift flex flex-col ${plan.highlight ? 'border-indigo-400 dark:border-indigo-600 bg-gradient-to-br from-indigo-50/70 to-violet-50/50 dark:from-indigo-950/40 dark:to-violet-950/30 ring-2 ring-indigo-400/30' : 'bg-white dark:bg-zinc-950 border-slate-200 dark:border-zinc-800'}`}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="text-sm font-extrabold text-slate-900 dark:text-white">{plan.name}</div>
                {plan.highlight && (
                  <span className="px-2 py-0.5 rounded-full bg-brand-gradient text-white text-[10px] font-bold">Most popular</span>
                )}
              </div>
              <div className="flex items-baseline gap-1 mb-1">
                <span className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">{plan.price}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">{plan.period}</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">{plan.description}</p>
              <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 mb-4">
                <CalendarClock className="w-3 h-3" />
                <span>{plan.expiryLabel}</span>
              </div>
              <ul className="space-y-2 mb-6 flex-1">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                    <Check className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => choosePlan(plan)}
                className={`w-full py-2.5 rounded-xl text-xs font-bold transition-all ${plan.highlight ? 'bg-brand-gradient text-white shadow-lg shadow-indigo-500/30 hover:opacity-90' : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90'}`}
              >
                {plan.ctaLabel}
              </button>
            </div>
          ))}
        </div>
        <p className="text-center text-[11px] text-slate-500 dark:text-slate-400 mt-6 max-w-2xl mx-auto">
          Online card payment is not connected yet. After payment is verified, our team gives you a one-time activation code. Supabase rules check the code and enforce the expiry date and time using server time.
        </p>
      </section>

      {/* Final CTA */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-16">
        <div className="relative overflow-hidden rounded-3xl bg-brand-gradient noise p-8 sm:p-12 text-center text-white shadow-2xl shadow-indigo-500/25">
          <div className="absolute -top-16 -right-16 w-56 h-56 rounded-full bg-white/10 blur-2xl animate-float" />
          <div className="relative">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Ready to run your agency on one clear plan?</h2>
            <p className="text-sm text-white/80 mt-3 max-w-xl mx-auto">
              Start with a 14-day trial or choose Pro. Your plan, expiry date and lock rule are clear from day one.
            </p>
            <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
              <a
                href="#pricing"
                className="px-5 py-3 rounded-2xl bg-white text-indigo-700 text-sm font-bold hover:bg-indigo-50 transition-all inline-flex items-center justify-center gap-2"
              >
                See plans <ArrowRight className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={onSignIn}
                className="px-5 py-3 rounded-2xl bg-white/15 border border-white/25 text-white text-sm font-bold hover:bg-white/25 transition-all"
              >
                Sign in
              </button>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 dark:border-zinc-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400">
          <span>© {new Date().getFullYear()} {brandName}. All rights reserved.</span>
          <button type="button" onClick={onSignIn} className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline">
            Sign in to workspace
          </button>
        </div>
      </footer>

      <PlanCheckoutModal
        plan={checkoutPlan}
        isOpen={!!checkoutPlan}
        onClose={() => setCheckoutPlan(null)}
        onSignIn={onSignIn}
      />
    </div>
  );
};
