import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { authApi, type AuthSessionResponse } from '../api/client';
import type { RegisterCustomerRequest, StoreUser, UpdateProfileRequest } from '../api/contracts';

interface CustomerAuthState {
  readonly user: StoreUser | null;
  readonly accessToken: string | null;
  readonly booting: boolean;
  login(email: string, password: string): Promise<void>;
  register(payload: RegisterCustomerRequest): Promise<void>;
  logout(): Promise<void>;
  setSession(session: AuthSessionResponse): void;
  updateProfile(payload: UpdateProfileRequest): Promise<StoreUser>;
  authFetch<T>(runner: (token: string) => Promise<T>): Promise<T>;
}

const Ctx = createContext<CustomerAuthState | null>(null);

export function CustomerAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<StoreUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    let cancelled = false;
    authApi
      .refresh()
      .then((s) => {
        if (!cancelled) {
          setUser(s.user);
          setAccessToken(s.access_token);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setUser(null);
          setAccessToken(null);
        }
      })
      .finally(() => {
        if (!cancelled) setBooting(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const setSession = (s: AuthSessionResponse) => {
    setUser(s.user);
    setAccessToken(s.access_token);
  };

  const login = async (email: string, password: string) => {
    const s = await authApi.login(email, password);
    setSession(s);
  };

  const register = async (payload: RegisterCustomerRequest) => {
    const s = await authApi.register(payload);
    setSession(s);
  };

  const logout = async () => {
    await authApi.logout().catch(() => undefined);
    setUser(null);
    setAccessToken(null);
  };

  const authFetch = async <T,>(runner: (token: string) => Promise<T>): Promise<T> => {
    if (!accessToken) {
      const s = await authApi.refresh();
      setSession(s);
      return runner(s.access_token);
    }
    try {
      return await runner(accessToken);
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('401') || msg.includes('token') || msg.includes('expir') || msg.includes('sesión')) {
        const s = await authApi.refresh();
        setSession(s);
        return runner(s.access_token);
      }
      throw err;
    }
  };

  const updateProfile = async (payload: UpdateProfileRequest): Promise<StoreUser> => {
    const res = await authFetch((token) => authApi.updateMe(payload, token));
    setUser(res.user);
    return res.user;
  };

  return (
    <Ctx.Provider
      value={{ user, accessToken, booting, login, register, logout, setSession, updateProfile, authFetch }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useCustomerAuth(): CustomerAuthState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useCustomerAuth debe usarse dentro de CustomerAuthProvider');
  return ctx;
}

if (import.meta.hot) {
  import.meta.hot.invalidate();
}
