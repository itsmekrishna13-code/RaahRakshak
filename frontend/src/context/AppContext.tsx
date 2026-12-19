import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiClient, getStoredApiBaseUrl, setStoredApiBaseUrl } from '../api/client';
import { consumeMagicLinkFromUrl } from '../api/supabaseAuth';
import type { AiStatusResponse, AppSettings, HealthResponse, NotificationItem } from '../types/api';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'info' | 'success' | 'warning' | 'error';
}

export interface OperatorSession {
  name: string;
  email: string;
  role: string;
}

export type ThemeMode = 'light' | 'dark';

const SESSION_STORAGE_KEY = 'raahrakshak_operator_session';
const THEME_STORAGE_KEY = 'raahrakshak_theme';

function readStoredTheme(): ThemeMode {
  try {
    const t = localStorage.getItem(THEME_STORAGE_KEY);
    return t === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function readStoredSession(): OperatorSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as OperatorSession;
  } catch {
    return null;
  }
}

interface AppContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
  setTheme: (next: ThemeMode) => void;

  operator: OperatorSession | null;
  isAuthenticated: boolean;
  loginOperator: (email: string, name?: string) => void;
  logoutOperator: () => void;

  health: HealthResponse | null;
  aiStatus: AiStatusResponse | null;
  backendOnline: boolean;
  checkingHealth: boolean;
  latencyMs: number | null;
  lastChecked: string | null;
  refreshHealth: (overrideUrl?: string) => Promise<boolean>;

  apiBaseUrl: string;
  updateApiBaseUrl: (nextUrl: string) => Promise<boolean>;

  notifications: NotificationItem[];
  unreadCount: number;
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;

  settings: AppSettings;
  updateAppSettings: (patch: Partial<AppSettings>) => Promise<void>;

  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const DEFAULT_SETTINGS: AppSettings = {
  default_confidence_threshold: 0.45,
  auto_save_inspections: false,
  default_map_layer: 'markers',
  table_density: 'comfortable',
  theme_high_contrast_grid: false,
  reduce_motion: false,
  notify_critical_alerts: true,
  notify_sound_enabled: false,
  confidence_alert_cutoff: 0.75,
  app_version: '1.0.0',
};

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeMode>(() => readStoredTheme());
  const [operator, setOperator] = useState<OperatorSession | null>(() => readStoredSession());
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [aiStatus, setAiStatus] = useState<AiStatusResponse | null>(null);
  const [backendOnline, setBackendOnline] = useState<boolean>(false);
  const [checkingHealth, setCheckingHealth] = useState<boolean>(true);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [lastChecked, setLastChecked] = useState<string | null>(null);
  const [apiBaseUrl, setApiBaseUrl] = useState<string>(() => getStoredApiBaseUrl());

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastTimers = useRef<Map<string, number>>(new Map());

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: ThemeMode = prev === 'light' ? 'dark' : 'light';
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.dataset.theme = theme;
  }, [theme]);

  const loginOperator = useCallback((email: string, name?: string) => {
    const cleanEmail = email.trim() || 'operator@raahrakshak.gov.in';
    const derivedName =
      name?.trim() ||
      cleanEmail
        .split('@')[0]
        .replace(/[._-]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
    const next: OperatorSession = {
      name: derivedName || 'Command Ops',
      email: cleanEmail,
      role: 'Lead Inspector',
    };
    setOperator(next);
    try {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const logoutOperator = useCallback(() => {
    setOperator(null);
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimers.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      toastTimers.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      const timer = window.setTimeout(() => dismissToast(id), 4500);
      toastTimers.current.set(id, timer);
    },
    [dismissToast]
  );

  // Automatically complete sign-in when returning from a Supabase Gmail verification magic link
  useEffect(() => {
    let active = true;
    consumeMagicLinkFromUrl()
      .then((user) => {
        if (!active || !user) return;
        loginOperator(user.email);
        pushToast({
          title: 'Email Verified & Signed In',
          description: `Authenticated ${user.email} via Supabase Auth.`,
          variant: 'success',
        });
      })
      .catch(() => {
        // ignore invalid/expired links
      });
    return () => {
      active = false;
    };
  }, [loginOperator, pushToast]);

  const refreshNotifications = useCallback(async () => {
    try {
      const res = await apiClient.getNotifications();
      setNotifications(res.items);
      setUnreadCount(res.unread_count);
    } catch {
      // ignore if backend offline
    }
  }, []);

  const refreshHealth = useCallback(async (overrideUrl?: string): Promise<boolean> => {
    setCheckingHealth(true);
    const started = performance.now();
    try {
      const [res, aiRes] = await Promise.all([
        apiClient.getHealth(overrideUrl),
        apiClient.getAiStatus(overrideUrl).catch(() => null),
      ]);
      const elapsed = Math.round(performance.now() - started);
      setHealth(res);
      setAiStatus(aiRes);
      setBackendOnline(res.status === 'healthy' || (aiRes?.available ?? false));
      setLatencyMs(elapsed);
      setLastChecked(new Date().toISOString());
      return true;
    } catch {
      setHealth(null);
      setAiStatus(null);
      setBackendOnline(false);
      setLatencyMs(null);
      setLastChecked(new Date().toISOString());
      return false;
    } finally {
      setCheckingHealth(false);
    }
  }, []);

  const updateApiBaseUrl = useCallback(
    async (nextUrl: string) => {
      const saved = setStoredApiBaseUrl(nextUrl);
      setApiBaseUrl(saved);
      const ok = await refreshHealth(saved);
      if (ok) {
        await refreshNotifications();
        try {
          const s = await apiClient.getSettings();
          setSettings(s);
        } catch {
          // ignore
        }
      }
      return ok;
    },
    [refreshHealth, refreshNotifications]
  );

  const markNotificationRead = useCallback(async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
    try {
      await apiClient.markNotificationRead(id);
    } catch {
      // ignore
    }
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
    try {
      await apiClient.markAllNotificationsRead();
    } catch {
      // ignore
    }
  }, []);

  const updateAppSettings = useCallback(
    async (patch: Partial<AppSettings>) => {
      setSettings((prev) => ({ ...prev, ...patch }));
      try {
        const updated = await apiClient.updateSettings(patch);
        setSettings(updated);
        pushToast({ title: 'Preferences saved', variant: 'success' });
      } catch (err) {
        pushToast({
          title: 'Failed to sync settings to backend',
          description: err instanceof Error ? err.message : 'Backend unavailable',
          variant: 'error',
        });
      }
    },
    [pushToast]
  );

  useEffect(() => {
    void (async () => {
      const ok = await refreshHealth();
      if (ok) {
        await refreshNotifications();
        try {
          const s = await apiClient.getSettings();
          setSettings(s);
        } catch {
          // fallback defaults
        }
      }
    })();

    const interval = window.setInterval(() => {
      void refreshHealth();
    }, 30000);

    return () => window.clearInterval(interval);
  }, [refreshHealth, refreshNotifications]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('hc-grid', settings.theme_high_contrast_grid);
    root.classList.toggle('reduce-motion', settings.reduce_motion);
  }, [settings.theme_high_contrast_grid, settings.reduce_motion]);

  return (
    <AppContext.Provider
      value={{
        theme,
        toggleTheme,
        setTheme,
        operator,
        isAuthenticated: Boolean(operator),
        loginOperator,
        logoutOperator,
        health,
        aiStatus,
        backendOnline,
        checkingHealth,
        latencyMs,
        lastChecked,
        refreshHealth,
        apiBaseUrl,
        updateApiBaseUrl,
        notifications,
        unreadCount,
        refreshNotifications,
        markNotificationRead,
        markAllNotificationsRead,
        settings,
        updateAppSettings,
        toasts,
        pushToast,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
