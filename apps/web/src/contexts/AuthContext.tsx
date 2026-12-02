import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  api,
  getStoredCredentials,
  isDemoMode,
  setDemoMode,
  setWebCredentials,
  type HouseholdSummaryDTO,
  type MeResponseDTO,
} from '../lib/api';

interface AuthContextValue {
  user: MeResponseDTO | null;
  activeHousehold: HouseholdSummaryDTO | null;
  loading: boolean;
  demo: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (
    name: string,
    email: string,
    password: string,
  ) => Promise<{ requiresVerification: true; email: string; message: string }>;
  verifyEmail: (email: string, code: string) => Promise<void>;
  resendVerification: (email: string) => Promise<{ cooldownSeconds: number; message: string }>;
  enterDemo: () => Promise<void>;
  logout: () => void;
  selectHousehold: (id: string) => void;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<MeResponseDTO | null>(null);
  const [activeHousehold, setActiveHousehold] = useState<HouseholdSummaryDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [demo, setDemo] = useState(isDemoMode());

  const loadSession = useCallback(async () => {
    const { token, householdId } = getStoredCredentials();
    if (!isDemoMode() && !token) {
      setUser(null);
      setActiveHousehold(null);
      setLoading(false);
      return;
    }

    try {
      const me = await api.me();
      setUser(me);
      const chosen =
        me.households.find((h) => h.id === householdId) ?? me.households[0] ?? null;
      setActiveHousehold(chosen);
      if (!isDemoMode() && chosen) {
        setWebCredentials(token, chosen.id);
      }
    } catch {
      setDemoMode(false);
      setDemo(false);
      setWebCredentials(null, null);
      setUser(null);
      setActiveHousehold(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  const login = async (email: string, password: string) => {
    setDemoMode(false);
    setDemo(false);
    const res = await api.login({ email, password });
    setWebCredentials(res.token, null);
    await loadSession();
  };

  const register = async (name: string, email: string, password: string) => {
    setDemoMode(false);
    setDemo(false);
    return api.register({ name, email, password });
  };

  const verifyEmail = async (email: string, code: string) => {
    setDemoMode(false);
    setDemo(false);
    const res = await api.verifyEmail({ email, code });
    setWebCredentials(res.token, null);
    await loadSession();
  };

  const resendVerification = async (email: string) => {
    const res = await api.resendVerification(email);
    return { cooldownSeconds: res.cooldownSeconds, message: res.message };
  };

  const enterDemo = async () => {
    setDemoMode(true);
    setDemo(true);
    setLoading(true);
    await loadSession();
  };

  const logout = () => {
    setDemoMode(false);
    setDemo(false);
    setWebCredentials(null, null);
    setUser(null);
    setActiveHousehold(null);
  };

  const selectHousehold = (id: string) => {
    if (!user) return;
    const found = user.households.find((h) => h.id === id);
    if (!found) return;
    setActiveHousehold(found);
    if (!demo) {
      const { token } = getStoredCredentials();
      setWebCredentials(token, found.id);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        activeHousehold,
        loading,
        demo,
        login,
        register,
        verifyEmail,
        resendVerification,
        enterDemo,
        logout,
        selectHousehold,
        refreshMe: loadSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
