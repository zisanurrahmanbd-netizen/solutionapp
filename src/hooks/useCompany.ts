import { useEffect, useState } from 'react';
import {
  Company,
  AppModule,
  getCompanies,
  getActiveCompany,
  getActiveCompanyId,
  setActiveCompanyId,
  subscribeCompanies,
  saveCompany,
  deleteCompany,
  getCompanyModules,
  isCompanyExpired,
  getCompanyPlan,
} from '../services/companyService';

/** React view of the company store. Re-renders when companies or the active company change. */
export function useCompany() {
  const [companies, setCompanies] = useState<Company[]>(() => getCompanies());
  const [activeCompanyId, setActiveId] = useState<number>(() => getActiveCompanyId());

  useEffect(() => {
    const refresh = () => {
      setCompanies(getCompanies());
      setActiveId(getActiveCompanyId());
    };
    return subscribeCompanies(refresh);
  }, []);

  const activeCompany = companies.find((c) => c.id === activeCompanyId) || getActiveCompany();
  const modules = getCompanyModules(activeCompany);
  const expired = isCompanyExpired(activeCompany);
  const plan = getCompanyPlan(activeCompany);

  return {
    companies,
    activeCompany,
    activeCompanyId,
    plan,
    modules,
    expired,
    canUseModule: (module: AppModule) => modules.includes(module),
    setActiveCompanyId,
    saveCompany,
    deleteCompany,
  };
}
