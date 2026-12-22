import React, { useState } from 'react';
import { useAuth, getCompanyRole } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { Building2, Sun, Moon, LogOut, Search, Shield, ChevronDown, Palette, Crown } from 'lucide-react';
import { BrandingModal } from './BrandingModal';
import { RolePermissionsModal } from './RolePermissionsModal';
import { LanguageToggle } from './LanguageToggle';
import { useLanguage } from '../context/LanguageContext';
import { usePermissions } from '../context/PermissionsContext';
import { useCompany } from '../hooks/useCompany';
import { formatExpiry } from '../services/subscriptionService';
import { isCompanyExpired } from '../services/companyService';

interface NavbarProps {
  onSearch?: (query: string) => void;
  onMenuToggle?: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onSearch, onMenuToggle, isCollapsed, onToggleCollapse }) => {
  const { user, logout, users, subscription } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { t } = useLanguage();
  const { can } = usePermissions();
  const { companies, activeCompany, activeCompanyId, setActiveCompanyId, plan } = useCompany();
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showBrandingModal, setShowBrandingModal] = useState(false);
  const [showPermsModal, setShowPermsModal] = useState(false);

  const companyExpired = isCompanyExpired(activeCompany);

  return (
    <>
      <header className="sticky top-0 z-40 h-16 bg-white dark:bg-[#101211] border-b border-zinc-200 dark:border-zinc-800 px-4 sm:px-6 flex items-center justify-between transition-colors">
        <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
          {/* Mobile drawer toggle */}
          <button
            type="button"
            onClick={onMenuToggle}
            className="lg:hidden p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            title="Toggle Mobile Navigation"
          >
            <i className="fa-solid fa-bars text-lg"></i>
          </button>

          {/* Desktop collapse toggle */}
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:flex p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
          >
            <i className={`fa-solid ${isCollapsed ? 'fa-angles-right' : 'fa-angles-left'} text-sm`}></i>
          </button>

          <div className="relative w-full max-w-xs hidden sm:block">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
            <input
              type="text"
              placeholder={t('top.search_placeholder', 'Quick search file #, customer, phone...')}
              onChange={(e) => onSearch?.(e.target.value)}
              className="w-full pl-9 pr-4 py-1.5 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-primary-600/25 focus:border-primary-600 transition-all"
            />
          </div>

          {/* Active company + plan */}
          {activeCompany && (
            <div className="hidden md:flex items-center gap-2 pl-1 min-w-0">
              {user?.role === 'admin' && companies.length > 1 ? (
                <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
                  <Building2 className="w-3.5 h-3.5 text-primary-700 dark:text-primary-300 flex-shrink-0" />
                  <select
                    value={activeCompanyId}
                    onChange={(e) => setActiveCompanyId(Number(e.target.value))}
                    title="Active company"
                    className="text-xs font-semibold bg-transparent text-zinc-800 dark:text-zinc-100 focus:outline-none pr-1 max-w-[150px]"
                  >
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-100 max-w-[170px] truncate">
                  <Building2 className="w-3.5 h-3.5 text-primary-700 dark:text-primary-300 flex-shrink-0" />
                  {activeCompany.name}
                </span>
              )}
              <span
                title={`Expires ${formatExpiry(activeCompany.expiresAt)}`}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold uppercase tracking-wide ${
                  companyExpired
                    ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                    : 'bg-primary-50 text-primary-800 dark:bg-primary-950/60 dark:text-primary-200'
                }`}
              >
                <Crown className="w-3 h-3" />
                {plan.name}{companyExpired ? ' · Expired' : ''}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
          {/* Admin Permissions */}
          {user?.role === 'admin' && (
            <button
              onClick={() => setShowPermsModal(true)}
              title="Configure Role & User Access Permissions"
              className="px-2 sm:px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-semibold text-xs flex items-center gap-1.5 transition-colors border border-zinc-200 dark:border-zinc-800"
            >
              <Shield className="w-3.5 h-3.5 flex-shrink-0" />
              <span className="hidden xl:inline">{t('top.permissions', 'Permissions')}</span>
            </button>
          )}

          {/* Workspace plan badge */}
          <span className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-semibold uppercase tracking-wide border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300">
            Workspace: {subscription.planName}
          </span>

          {/* Branding */}
          {can('manage_branding') && (
            <button
              onClick={() => setShowBrandingModal(true)}
              title="Customize Logo, Head Text & Subtitle"
              className="px-2 sm:px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-semibold text-xs flex items-center gap-1.5 transition-colors border border-zinc-200 dark:border-zinc-800"
            >
              <Palette className="w-3.5 h-3.5 flex-shrink-0" />
              <span className="hidden xl:inline">{t('top.branding', 'Edit Logo & Brand')}</span>
            </button>
          )}

          <LanguageToggle />

          <button
            onClick={toggleTheme}
            title={theme === 'dark' ? t('top.light_mode', 'Light Mode') : t('top.dark_mode', 'Dark Mode')}
            className="p-2 rounded-lg bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white transition-colors border border-zinc-200 dark:border-zinc-800 flex-shrink-0"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-primary-700" />}
          </button>

          {/* User menu */}
          <div className="relative flex-shrink-0">
            <button
              onClick={() => setShowUserMenu(!showUserMenu)}
              className="flex items-center gap-1.5 sm:gap-2 p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <div className="w-8 h-8 rounded-lg bg-primary-700 text-white flex items-center justify-center font-semibold text-xs flex-shrink-0">
                {user?.name.charAt(0)}
              </div>
              <div className="hidden lg:block text-left max-w-[110px] xl:max-w-[150px]">
                <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 leading-tight truncate">{user?.name}</div>
                <div className="text-[10px] text-zinc-500 capitalize truncate">{getCompanyRole(user) === 'owner' ? 'Company Owner' : getCompanyRole(user)}</div>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-zinc-400 flex-shrink-0" />
            </button>

            {showUserMenu && (
              <div className="absolute right-0 mt-2 w-64 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-lg p-2 z-50 animate-fade-in">
                <div className="p-2 border-b border-zinc-100 dark:border-zinc-800">
                  <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">{user?.name}</p>
                  <p className="text-[11px] text-zinc-500 truncate">{user?.email}</p>
                  <div className="flex items-center gap-2 mt-1.5">
                    <span className="inline-block text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                      {getCompanyRole(user) === 'owner' ? 'Company Owner' : getCompanyRole(user)}
                    </span>
                    <span className="text-[10px] text-zinc-500">
                      {users.length} {users.length === 1 ? 'user' : 'users'} in system
                    </span>
                  </div>
                  <div className="mt-2 p-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold text-primary-800 dark:text-primary-200">
                      <Crown className="w-3 h-3" /> {subscription.planName} plan
                    </div>
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Expires {formatExpiry(subscription.expiresAt)}
                    </div>
                    {activeCompany && (
                      <div className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                        Company: {activeCompany.name} ({plan.name})
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 mt-1">
                  <button
                    onClick={logout}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-semibold text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <BrandingModal
        isOpen={showBrandingModal}
        onClose={() => setShowBrandingModal(false)}
      />
      <RolePermissionsModal
        isOpen={showPermsModal}
        onClose={() => setShowPermsModal(false)}
      />
    </>
  );
};
