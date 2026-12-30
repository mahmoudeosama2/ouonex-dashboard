import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from 'react';
import type { Role, AdminUser } from '@/lib/types';
import { api, invalidateCache } from '@/lib/api';

const TOKEN_KEY = 'ouonex_admin_token';
const ROLE_KEY = 'ouonex_admin_role';
const ADMIN_USER_KEY = 'ouonex_admin_user';

interface AuthCtx {
  token: string | null;
  role: Role | null;
  admin: AdminUser | null;
  login: (token: string, role: Role, admin?: AdminUser) => void;
  /** SEC-12: revokes the token server-side (POST /admin/auth/logout), then clears local state + GET cache. */
  logout: () => Promise<void>;
  isAuthenticated: boolean;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [role, setRole] = useState<Role | null>(() => (localStorage.getItem(ROLE_KEY) as Role | null) ?? null);
  const [admin, setAdmin] = useState<AdminUser | null>(() => {
    try {
      const raw = localStorage.getItem(ADMIN_USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const login = useCallback((t: string, r: Role, user?: AdminUser) => {
    invalidateCache();
    localStorage.setItem(TOKEN_KEY, t);
    localStorage.setItem(ROLE_KEY, r);
    if (user) {
      localStorage.setItem(ADMIN_USER_KEY, JSON.stringify(user));
    }
    setToken(t);
    setRole(r);
    setAdmin(user ?? null);
  }, []);

  const clearLocal = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ROLE_KEY);
    localStorage.removeItem(ADMIN_USER_KEY);
    invalidateCache();
    setToken(null);
    setRole(null);
    setAdmin(null);
  }, []);

  const logout = useCallback(async () => {
    try {
      if (localStorage.getItem(TOKEN_KEY)) {
        await api.auth.logout();
      }
    } catch {
      // Token may already be invalid/expired or the network is down; the local
      // session is still cleared below so the browser no longer holds it.
    } finally {
      clearLocal();
    }
  }, [clearLocal]);

  useEffect(() => {
    // Token already rejected by the server (401): just clear local state.
    const handleUnauthorized = () => {
      clearLocal();
    };
    window.addEventListener('ouonex:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('ouonex:unauthorized', handleUnauthorized);
  }, [clearLocal]);

  // Refresh admin profile (permissions, assigned_apps, referral_code) on session boot
  useEffect(() => {
    if (!token) return;
    let active = true;
    api.auth.me()
      .then((res) => {
        const fresh = res?.data?.admin;
        if (!active || !fresh) return;
        localStorage.setItem(ADMIN_USER_KEY, JSON.stringify(fresh));
        localStorage.setItem(ROLE_KEY, fresh.role);
        setAdmin(fresh);
        setRole(fresh.role);
      })
      .catch(() => {
        // Ignore transient network errors; 401 is handled by ouonex:unauthorized
      });
    return () => { active = false; };
  }, [token]);

  const v: AuthCtx = { token, role, admin, login, logout, isAuthenticated: !!token };
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be inside AuthProvider');
  return c;
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
