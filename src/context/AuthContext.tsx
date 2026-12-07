import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { Department, UserProfile } from '../types/database';

interface SignUpParams {
  email: string;
  password: string;
  fullName: string;
  department: Department;
  phone?: string;
  role?: string;
  employeeId?: string;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  passwordRecoveryMode: boolean;
  clearPasswordRecovery: () => void;
  activeDepartment: Department;
  setActiveDepartment: (dept: Department) => void;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (params: SignUpParams) => Promise<{ error: string | null }>;
  requestPasswordReset: (email: string) => Promise<{ error: string | null }>;
  updatePassword: (newPassword: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  session: null,
  user: null,
  profile: null,
  loading: true,
  passwordRecoveryMode: false,
  clearPasswordRecovery: () => {},
  activeDepartment: 'yuscoop',
  setActiveDepartment: () => {},
  signIn: async () => ({ error: null }),
  signUp: async () => ({ error: null }),
  requestPasswordReset: async () => ({ error: null }),
  updatePassword: async () => ({ error: null }),
  signOut: async () => {},
  refreshProfile: async () => {},
});

export const DEPARTMENT_LABELS: Record<Department, string> = {
  yuscoop: 'YUSFOOK Co-operative & Circle',
  real_estate: 'Real Estate',
  executive: 'Executive (CEO/MD)',
  hr: 'Human Resources',
  payments: 'Payments & Finance',
  it: 'Media & Information Technology',
};

export const DEPARTMENT_DESCRIPTIONS: Record<Department, string> = {
  yuscoop: 'Manage savings circles, Yuscoop finance, members, contributions and payouts.',
  real_estate: 'Manage estates, plots, customers, site inspections, sales and reports.',
  executive: 'Oversee all departments, review company-wide performance and strategic reports.',
  hr: 'Manage employees, leave, recruitment and performance.',
  payments: 'Manage payments, transactions, invoices and receipts.',
  it: 'Manage users, roles, system monitoring, support tickets and security.',
};

export function getDepartmentHome(dept?: Department | null): string {
  switch (dept) {
    case 'real_estate':
      return '/real-estate';
    case 'executive':
      return '/executive';
    case 'yuscoop':
    default:
      return '/yuscoop';
  }
}

function isRecoveryUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const hash = window.location.hash || '';
  const search = window.location.search || '';
  const path = window.location.pathname || '';
  return (
    hash.includes('type=recovery') ||
    search.includes('type=recovery') ||
    path === '/reset-password'
  );
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [passwordRecoveryMode, setPasswordRecoveryMode] = useState<boolean>(() => isRecoveryUrl());
  const [activeDepartment, setActiveDepartment] = useState<Department>('yuscoop');

  const fetchOrEnsureProfile = useCallback(async (u: User) => {
    const meta = (u.user_metadata || {}) as Record<string, string>;
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', u.id)
      .maybeSingle();

    if (data) {
      const p = data as UserProfile;
      const merged: UserProfile = {
        ...p,
        role: p.role || meta.role || 'associate',
        staff_id: p.staff_id || meta.staff_id || null,
        employee_id: p.staff_id || p.employee_id || meta.staff_id || meta.employee_id || null,
        phone: p.phone || meta.phone || null,
      };
      setProfile(merged);
      setActiveDepartment(merged.department || 'yuscoop');
      return;
    }

    const fallbackDept = (meta.department as Department) || 'yuscoop';
    const fallbackName = meta.full_name || u.email?.split('@')[0] || 'Staff Member';
    const fallbackRole = meta.role === 'admin' ? 'admin' : 'associate';
    const fallbackStaffId = meta.staff_id || meta.employee_id || `YC-${u.id.slice(0, 6).toUpperCase()}`;

    const dbPayload = {
      id: u.id,
      email: u.email || '',
      full_name: fallbackName,
      department: fallbackDept,
      role: fallbackRole,
      staff_id: fallbackStaffId,
      phone: meta.phone || null,
    };

    const { data: inserted } = await supabase
      .from('profiles')
      .upsert(dbPayload, { onConflict: 'id' })
      .select('*')
      .maybeSingle();

    const finalProfile: UserProfile = {
      ...((inserted as UserProfile) || dbPayload),
      employee_id: fallbackStaffId,
    };
    setProfile(finalProfile);
    setActiveDepartment(finalProfile.department || 'yuscoop');
  }, []);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      const s = data.session;
      setSession(s);
      setUser(s?.user ?? null);
      if (s?.user) {
        await fetchOrEnsureProfile(s.user);
      }
      if (mounted) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(async (event, nextSession) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecoveryMode(true);
      }
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user) {
        await fetchOrEnsureProfile(nextSession.user);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [fetchOrEnsureProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    setPasswordRecoveryMode(false);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error ? error.message : null };
  }, []);

  const signUp = useCallback(
    async ({ email, password, fullName, department, phone, role, employeeId }: SignUpParams) => {
      setPasswordRecoveryMode(false);
      const normalizedRole = role === 'admin' ? 'admin' : 'associate';
      const normalizedStaffId =
        employeeId?.trim() || `YC-${Math.floor(10000 + Math.random() * 90000)}`;

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
            department,
            staff_id: normalizedStaffId,
            role: normalizedRole,
            phone: phone?.trim() || null,
          },
        },
      });
      if (error) return { error: error.message };

      if (data.user && data.session && phone?.trim()) {
        await supabase
          .from('profiles')
          .update({ phone: phone.trim() })
          .eq('id', data.user.id);
      }
      return { error: null };
    },
    []
  );

  const requestPasswordReset = useCallback(async (email: string) => {
    const redirectTo =
      typeof window !== 'undefined' ? `${window.location.origin}/reset-password` : undefined;
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    return { error: error ? error.message : null };
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    return { error: error ? error.message : null };
  }, []);

  const clearPasswordRecovery = useCallback(() => {
    setPasswordRecoveryMode(false);
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setPasswordRecoveryMode(false);
    setProfile(null);
    setSession(null);
    setUser(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (user) await fetchOrEnsureProfile(user);
  }, [user, fetchOrEnsureProfile]);

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        loading,
        passwordRecoveryMode,
        clearPasswordRecovery,
        activeDepartment,
        setActiveDepartment,
        signIn,
        signUp,
        requestPasswordReset,
        updatePassword,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
