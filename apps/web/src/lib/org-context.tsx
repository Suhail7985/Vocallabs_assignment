'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useUserData, useAuthenticationStatus } from '@nhost/react';
import { useQuery } from '@apollo/client';
import { GET_MY_MEMBERSHIPS } from '@/graphql/queries';
import type { Role } from '@/lib/types';

export interface OrgMembership {
  id: string;
  role: Role;
  org_id: string;
  organization: {
    id: string;
    name: string;
    slug: string;
    quota_limit: number;
    quota_used: number;
    usage_this_month?: {
      quota_limit: number;
      quota_used: number;
      quota_remaining: number;
      completed_runs_this_month: number;
    } | null;
  };
}

interface OrgContextValue {
  memberships: OrgMembership[];
  currentOrg: OrgMembership | null;
  setCurrentOrgId: (orgId: string) => void;
  role: Role | null;
  loading: boolean;
  refresh: () => void;
}

const OrgContext = createContext<OrgContextValue | null>(null);
const STORAGE_KEY = 'vocallabs.currentOrgId';

export function OrgProvider({ children }: { children: ReactNode }) {
  const user = useUserData();
  const { isAuthenticated } = useAuthenticationStatus();
  const [currentOrgId, setCurrentOrgIdState] = useState<string | null>(null);

  const { data, loading, refetch } = useQuery(GET_MY_MEMBERSHIPS, {
    variables: { userId: user?.id },
    skip: !isAuthenticated || !user?.id,
  });

  const memberships: OrgMembership[] = useMemo(
    () => data?.org_members ?? [],
    [data]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) setCurrentOrgIdState(saved);
  }, []);

  useEffect(() => {
    if (!memberships.length) return;
    const exists = memberships.some((m) => m.org_id === currentOrgId);
    if (!currentOrgId || !exists) {
      const next = memberships[0].org_id;
      setCurrentOrgIdState(next);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(STORAGE_KEY, next);
      }
    }
  }, [memberships, currentOrgId]);

  const setCurrentOrgId = useCallback((orgId: string) => {
    setCurrentOrgIdState(orgId);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, orgId);
    }
  }, []);

  const currentOrg = memberships.find((m) => m.org_id === currentOrgId) ?? null;

  const value: OrgContextValue = {
    memberships,
    currentOrg,
    setCurrentOrgId,
    role: currentOrg?.role ?? null,
    loading,
    refresh: () => {
      void refetch();
    },
  };

  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>;
}

export function useOrg() {
  const ctx = useContext(OrgContext);
  if (!ctx) throw new Error('useOrg must be used within OrgProvider');
  return ctx;
}
