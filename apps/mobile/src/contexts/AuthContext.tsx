import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import {
  api,
  DEMO_KEY,
  setApiCredentials,
  setApiDemoMode,
  type HouseholdSummaryDTO,
  type UserDTO,
} from '../lib/api';
import { DEMO_ME } from '../lib/demo-data';

const TOKEN_KEY = 'hestia_jwt_token';
const HOUSEHOLD_KEY = 'hestia_household_id';
export const IS_DEMO_ONLY_BUILD = process.env.EXPO_PUBLIC_DEMO_ONLY === 'true';

async function getStored(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
  }
  return SecureStore.getItemAsync(key);
}

async function setStored(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') window.localStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function deleteStored(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') window.localStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

interface AuthContextValue {
  isLoading: boolean;
  isDemo: boolean;
  isDemoOnlyBuild: boolean;
  user: UserDTO | null;
  households: HouseholdSummaryDTO[];
  activeHousehold: HouseholdSummaryDTO | null;
  login: (email: string, password: string) => Promise<void>;
  register: (
    name: string,
    email: string,
    password: string,
  ) => Promise<{ requiresVerification: true; email: string; message: string }>;
  verifyEmail: (email: string, code: string) => Promise<void>;
  resendVerification: (email: string) => Promise<{ cooldownSeconds: number; message: string }>;
  enterDemoMode: () => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
  createHousehold: (name: string) => Promise<void>;
  joinHousehold: (inviteCode: string) => Promise<void>;
  selectHousehold: (householdId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [isLoading, setIsLoading] = useState(true);
  const [isDemo, setIsDemo] = useState(false);
  const [user, setUser] = useState<UserDTO | null>(null);
  const [households, setHouseholds] = useState<HouseholdSummaryDTO[]>([]);
  const [activeHousehold, setActiveHousehold] = useState<HouseholdSummaryDTO | null>(null);

  const hydrateSession = useCallback(async (token: string) => {
    const savedHouseholdId = await getStored(HOUSEHOLD_KEY);
    setApiCredentials(token, savedHouseholdId);
    const me = await api.me();
    setUser({
      id: me.id,
      name: me.name,
      email: me.email,
      createdAt: me.createdAt,
    });
    setHouseholds(me.households);

    const chosen =
      me.households.find((h) => h.id === savedHouseholdId) ?? me.households[0] ?? null;

    setActiveHousehold(chosen);
    setApiCredentials(token, chosen?.id ?? null);
    if (chosen) {
      await setStored(HOUSEHOLD_KEY, chosen.id);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const storedDemo = IS_DEMO_ONLY_BUILD ? 'true' : await getStored(DEMO_KEY);
        if (storedDemo === 'true') {
          setApiDemoMode(true);
          setIsDemo(true);
          setUser({
            id: DEMO_ME.id,
            name: DEMO_ME.name,
            email: DEMO_ME.email,
            createdAt: DEMO_ME.createdAt,
          });
          setHouseholds(DEMO_ME.households);
          setActiveHousehold(DEMO_ME.households[0] ?? null);
          return;
        }
        const token = await getStored(TOKEN_KEY);
        if (token) {
          await hydrateSession(token);
        }
      } catch {
        await deleteStored(TOKEN_KEY);
        await deleteStored(HOUSEHOLD_KEY);
        await deleteStored(DEMO_KEY);
        setApiDemoMode(false);
        setApiCredentials(null, null);
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [hydrateSession]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api.login({ email, password });
      await setStored(TOKEN_KEY, res.token);
      await hydrateSession(res.token);
    },
    [hydrateSession],
  );

  const register = useCallback(async (name: string, email: string, password: string) => {
    return api.register({ name, email, password });
  }, []);

  const verifyEmail = useCallback(
    async (email: string, code: string) => {
      const res = await api.verifyEmail({ email, code });
      await setStored(TOKEN_KEY, res.token);
      await hydrateSession(res.token);
    },
    [hydrateSession],
  );

  const resendVerification = useCallback(async (email: string) => {
    const res = await api.resendVerification(email);
    return { cooldownSeconds: res.cooldownSeconds, message: res.message };
  }, []);

  const enterDemoMode = useCallback(async () => {
    await setStored(DEMO_KEY, 'true');
    setApiDemoMode(true);
    setIsDemo(true);
    setUser({
      id: DEMO_ME.id,
      name: DEMO_ME.name,
      email: DEMO_ME.email,
      createdAt: DEMO_ME.createdAt,
    });
    setHouseholds(DEMO_ME.households);
    setActiveHousehold(DEMO_ME.households[0] ?? null);
  }, []);

  const logout = useCallback(async () => {
    await deleteStored(TOKEN_KEY);
    await deleteStored(HOUSEHOLD_KEY);
    await deleteStored(DEMO_KEY);
    setApiDemoMode(false);
    setIsDemo(false);
    setApiCredentials(null, null);
    setUser(null);
    setHouseholds([]);
    setActiveHousehold(null);
  }, []);

  const refreshMe = useCallback(async () => {
    const token = await getStored(TOKEN_KEY);
    if (token) {
      await hydrateSession(token);
    }
  }, [hydrateSession]);

  const createHousehold = useCallback(
    async (name: string) => {
      const created = await api.createHousehold(name);
      await setStored(HOUSEHOLD_KEY, created.id);
      await refreshMe();
    },
    [refreshMe],
  );

  const joinHousehold = useCallback(
    async (inviteCode: string) => {
      const res = await api.joinHousehold(inviteCode);
      await setStored(HOUSEHOLD_KEY, res.household.id);
      await refreshMe();
    },
    [refreshMe],
  );

  const selectHousehold = useCallback(
    async (householdId: string) => {
      const found = households.find((h) => h.id === householdId);
      if (!found) return;
      const token = await getStored(TOKEN_KEY);
      await setStored(HOUSEHOLD_KEY, found.id);
      setActiveHousehold(found);
      setApiCredentials(token, found.id);
    },
    [households],
  );

  return (
    <AuthContext.Provider
      value={{
        isLoading,
        isDemo,
        isDemoOnlyBuild: IS_DEMO_ONLY_BUILD,
        user,
        households,
        activeHousehold,
        login,
        register,
        verifyEmail,
        resendVerification,
        enterDemoMode,
        logout,
        refreshMe,
        createHousehold,
        joinHousehold,
        selectHousehold,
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
