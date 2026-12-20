import React, { useState, useEffect } from 'react';
import { useAuth } from './context/AuthContext';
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
import { PublicSite } from './pages/PublicSite';

export const App: React.FC = () => {
  const { user, updateUserLocation } = useAuth();
  const [currentPage, setCurrentPage] = useState<string>('dashboard');

  // NOTE: Google Sheet sync has been fully removed — data comes from the
  // Daily File Upload page (admin uploads the .xlsx). Supabase realtime
  // propagates every change to all devices instantly.
  const [selectedCaseId, setSelectedCaseId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [publicView, setPublicView] = useState<'home' | 'login'>(() => {
    try { return window.location.hash === '#login' ? 'login' : 'home'; } catch (_) { return 'home'; }
  });

  // ── 24/7 Agent Tracking: background GPS pinger ─────────────────────────
  // Records every location update to location_pings (trail history) and
  // keeps updating the users table last_latitude/longitude via AuthContext.
  // IMPORTANT: all hooks must run unconditionally on every render (before
  // any early return) — otherwise React throws error #310 when `user`
  // changes from null to a logged-in user (e.g. right after login).
  //
  // When the user exits the app (closes the tab / minimizes), the pinger keeps
  // the last GPS fix in module scope and flushes it on pagehide / beforeunload
  // via navigator.sendBeacon (falling back to the Supabase queue). On most
  // modern browsers a SW stays alive for ~30s while the page shuts down, so a
  // lightweight beacon is the safest way to push a final fix without relying on
  // the page JS surviving shutdown.
  useEffect(() => {
    if (!user) return;
    const cleanup = startBackgroundPinger(user.id, updateUserLocation);
    return cleanup;
  }, [user?.id, updateUserLocation]); // eslint-disable-line react-hooks/exhaustive-deps

  // When the plan expires, the app locks and returns to the sign-in screen.
  useEffect(() => {
    const onSubscriptionExpired = () => setPublicView('login');
    window.addEventListener('subscription_expired', onSubscriptionExpired);
    return () => window.removeEventListener('subscription_expired', onSubscriptionExpired);
  }, []);

  if (!user) {
    return publicView === 'login'
      ? <Login onShowPlans={() => { setPublicView('home'); window.scrollTo({ top: 0, behavior: 'auto' }); }} />
      : <PublicSite onSignIn={() => { setPublicView('login'); window.scrollTo({ top: 0, behavior: 'auto' }); }} />;
  }

  const handleSelectCase = (id: number) => {
    setSelectedCaseId(id);
    setCurrentPage('case_detail');
  };

  const handleBackToCases = () => {
    setSelectedCaseId(null);
    setCurrentPage('cases');
  };

  const renderContent = () => {
    if (currentPage === 'case_detail' && selectedCaseId) {
      return <CaseDetail caseId={selectedCaseId} onBack={handleBackToCases} />;
    }

    switch (currentPage) {
      case 'dashboard':
        return <Dashboard onSelectCase={handleSelectCase} onNavigate={setCurrentPage} />;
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
        if (user?.role !== 'admin') return <Dashboard onSelectCase={handleSelectCase} onNavigate={setCurrentPage} />;
        return <BillingPage />;
      case 'cash_collected':
        return <TotalCashCollected onSelectCase={handleSelectCase} />;
      case 'team':
        return <TeamManagementPage />;
      case 'device_logins':
        return <DeviceLoginsPage />;
      default:
        return <Dashboard onSelectCase={handleSelectCase} onNavigate={setCurrentPage} />;
    }
  };

  return (
    <Layout
      currentPage={currentPage}
      onNavigate={(page) => {
        if (page === 'billing' && user?.role !== 'admin') page = 'dashboard';
        setSelectedCaseId(null);
        setCurrentPage(page);
      }}
      onSearch={setSearchQuery}
    >
      {renderContent()}
      <QuickActions onNavigate={(page) => {
        setSelectedCaseId(null);
        setCurrentPage(page);
      }} />
    </Layout>
  );
};
