import React, { useState, useEffect } from 'react';
import { useAuth, isOwner } from './context/AuthContext';
import { useCompany } from './hooks/useCompany';
import { startBackgroundPinger } from './services/hrService';
import { Layout } from './components/Layout';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { CasesList } from './pages/CasesList';
import { CaseDetail } from './pages/CaseDetail';
import { TrackingMap } from './pages/TrackingMap';
import { BankContactsPage } from './pages/BankContacts';
import { AgentPerformancePage } from './pages/AgentPerformance';
import { AgentProfilesPage } from './pages/AgentProfiles';
import { ExpiryTrackerPage } from './pages/ExpiryTracker';
import { FlaggedCasesPage } from './pages/FlaggedCases';
import { TeamManagementPage } from './pages/TeamManagement';
import { ExcelUploadPage } from './pages/ExcelUpload';
import { DeviceLoginsPage } from './pages/DeviceLogins';
import { TotalCashCollected } from './pages/TotalCashCollected';
import { FileUpdateExportPage } from './pages/FileUpdateExport';
import { QuickActions } from './components/QuickActions';
import { WorkHubPage } from './pages/WorkHub';
import { PowerBIDashboard } from './pages/PowerBIDashboard';
import { BulkMessagesPage } from './pages/BulkMessages';
import { BillingPage } from './pages/Billing';
import { CompaniesPage } from './pages/Companies';
import { PublicSite } from './pages/PublicSite';
import { AppModule, setCompanyScope, DEFAULT_COMPANY_ID } from './services/companyService';
import { formatExpiry } from './services/subscriptionService';
import { Lock, Building2 } from 'lucide-react';

const PAGE_MODULES: Record<string, AppModule> = {
  dashboard: 'dashboard',
  powerbi: 'powerbi',
  agent_profiles: 'agent_profiles',
  cases: 'cases',
  map: 'map',
  workhub: 'workhub',
  excel_upload: 'excel_upload',
  contacts: 'contacts',
  reports_perf: 'reports_perf',
  reports_expiry: 'reports_expiry',
  reports_legal: 'reports_legal',
  file_export: 'file_export',
  bulk_messages: 'bulk_messages',
  billing: 'billing',
  companies: 'companies',
  cash_collected: 'cash_collected',
  team: 'team',
  device_logins: 'device_logins',
};

export const App: React.FC = () => {
  const { user, updateUserLocation } = useAuth();
  const { activeCompany, plan, canUseModule, expired: companyExpired } = useCompany();
  const [currentPage, setCurrentPage] = useState<string>('dashboard');

  // NOTE: Google Sheet sync has been fully removed — data comes from the
  // Daily File Upload page (admin uploads the .xlsx). Supabase realtime
  // propagates every change to all devices instantly.
  const [selectedCaseId, setSelectedCaseId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [publicView, setPublicView] = useState<'home' | 'login'>(() => {
    try { return window.location.hash === '#login' ? 'login' : 'home'; } catch (_) { return 'home'; }
  });

  // Keep the URL hash in sync with the public screen. Changing the language
  // remounts the app, and the remount reads the hash to pick the screen.
  const showPublicView = (view: 'home' | 'login') => {
    setPublicView(view);
    try {
      const base = window.location.pathname + window.location.search;
      window.history.replaceState(null, '', view === 'login' ? `${base}#login` : base);
    } catch (_) {}
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  // ── 24/7 Agent Tracking: background GPS pinger ─────────────────────────
  useEffect(() => {
    if (!user) return;
    const cleanup = startBackgroundPinger(user.id, updateUserLocation);
    return cleanup;
  }, [user?.id, updateUserLocation]); // eslint-disable-line react-hooks/exhaustive-deps

  // When the plan expires, the app locks and returns to the sign-in screen.
  useEffect(() => {
    const onSubscriptionExpired = () => showPublicView('login');
    window.addEventListener('subscription_expired', onSubscriptionExpired);
    return () => window.removeEventListener('subscription_expired', onSubscriptionExpired);
  }, []);

  // Company users see only their own company. The software owner sees all companies.
  useEffect(() => {
    if (!user) {
      setCompanyScope(null);
      return;
    }
    setCompanyScope(isOwner(user) ? null : (Number(user.company_id) || DEFAULT_COMPANY_ID));
  }, [user?.id, user?.email, user?.company_id]);

  if (!user) {
    return publicView === 'login'
      ? <Login onShowPlans={() => showPublicView('home')} />
      : <PublicSite onSignIn={() => showPublicView('login')} />;
  }

  const handleSelectCase = (id: number) => {
    setSelectedCaseId(id);
    setCurrentPage('case_detail');
  };

  const handleBackToCases = () => {
    setSelectedCaseId(null);
    setCurrentPage('cases');
  };

  const goTo = (page: string) => {
    setSelectedCaseId(null);
    setCurrentPage(page);
  };

  // Plan-based access: a company can use only the functions in its plan.
  const moduleKey = PAGE_MODULES[currentPage];
  const moduleBlocked = !!moduleKey && !canUseModule(moduleKey);
  const companyLocked = companyExpired && currentPage !== 'companies' && currentPage !== 'billing';

  // Owner-only pages: only the seller can open Companies & Plans or Plans & Billing.
  // Company admins (buyers) cannot add companies or see billing.
  const owner = isOwner(user);
  const adminPageBlocked = (currentPage === 'billing' || currentPage === 'companies') && !owner;

  const renderContent = () => {
    if (currentPage === 'case_detail' && selectedCaseId) {
      return <CaseDetail caseId={selectedCaseId} onBack={handleBackToCases} />;
    }

    if (adminPageBlocked) {
      return <Dashboard onSelectCase={handleSelectCase} onNavigate={goTo} />;
    }

    if (companyLocked) {
      return (
        <div className="max-w-xl mx-auto mt-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#101211] p-8 text-center">
          <div className="w-12 h-12 mx-auto rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-zinc-900 dark:text-white mt-4">
            {activeCompany?.name || 'Company'} is locked
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-2 leading-relaxed">
            The {plan.name} plan for {activeCompany?.name || 'this company'} ended on {formatExpiry(activeCompany?.expiresAt || '')}.
            All company functions are locked automatically until the plan is renewed.
          </p>
          {owner ? (
            <div className="mt-5 flex flex-col sm:flex-row gap-2 justify-center">
              <button
                onClick={() => goTo('companies')}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary-700 text-white text-xs font-semibold hover:bg-primary-800 transition-colors"
              >
                <Building2 className="w-4 h-4" /> Open Companies & Plans
              </button>
              <button
                onClick={() => goTo('billing')}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
              >
                Plans & Billing
              </button>
            </div>
          ) : (
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-4">Contact your service provider to renew the plan.</p>
          )}
        </div>
      );
    }

    if (moduleBlocked) {
      return (
        <div className="max-w-xl mx-auto mt-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#101211] p-8 text-center">
          <div className="w-12 h-12 mx-auto rounded-lg bg-primary-50 dark:bg-primary-950/50 text-primary-700 dark:text-primary-300 flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-zinc-900 dark:text-white mt-4">This function is not in the {plan.name} plan</h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-2 leading-relaxed">
            {activeCompany?.name || 'This company'} uses the {plan.name} plan. Contact your service provider to change the plan and unlock this function.
          </p>
          <button
            onClick={() => goTo('dashboard')}
            className="mt-5 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary-700 text-white text-xs font-semibold hover:bg-primary-800 transition-colors"
          >
            Back to dashboard
          </button>
        </div>
      );
    }

    switch (currentPage) {
      case 'dashboard':
        return <Dashboard onSelectCase={handleSelectCase} onNavigate={goTo} />;
      case 'powerbi':
        return <PowerBIDashboard />;
      case 'agent_profiles':
        return <AgentProfilesPage />;
      case 'cases':
        return <CasesList onSelectCase={handleSelectCase} searchQuery={searchQuery} />;
      case 'map':
        return <TrackingMap />;
      case 'workhub':
        return <WorkHubPage />;
      case 'excel_upload':
        return <ExcelUploadPage />;
      case 'contacts':
        return <BankContactsPage />;
      case 'reports_perf':
        return <AgentPerformancePage />;
      case 'reports_expiry':
        return <ExpiryTrackerPage />;
      case 'reports_legal':
        return <FlaggedCasesPage onSelectCase={handleSelectCase} />;
      case 'file_export':
        return <FileUpdateExportPage onSelectCase={handleSelectCase} />;
      case 'bulk_messages':
        return <BulkMessagesPage />;
      case 'billing':
        return <BillingPage />;
      case 'companies':
        return <CompaniesPage onNavigate={goTo} />;
      case 'cash_collected':
        return <TotalCashCollected onSelectCase={handleSelectCase} />;
      case 'team':
        return <TeamManagementPage />;
      case 'device_logins':
        return <DeviceLoginsPage />;
      default:
        return <Dashboard onSelectCase={handleSelectCase} onNavigate={goTo} />;
    }
  };

  return (
    <Layout
      currentPage={currentPage}
      onNavigate={goTo}
      onSearch={setSearchQuery}
    >
      {renderContent()}
      <QuickActions onNavigate={goTo} />
    </Layout>
  );
};
