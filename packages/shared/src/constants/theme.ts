export const HESTIA_THEME = {
  brand: {
    primary: '#DC2626',
    primaryHover: '#EF4444',
    primaryDeep: '#991B1B',
  },
  dark: {
    background: '#0B0D12',
    surface: '#141821',
    elevated: '#1B2130',
    border: '#232938',
    textPrimary: '#F8FAFC',
    textSecondary: '#94A3B8',
  },
  light: {
    background: '#F8FAFC',
    surface: '#FFFFFF',
    elevated: '#F1F5F9',
    border: '#E2E8F0',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
  },
  semantic: {
    priceDown: '#10B981',
    priceUp: '#EF4444',
    warning: '#F59E0B',
    paid: '#10B981',
    pending: '#F59E0B',
    awaitingAmount: '#F59E0B',
    danger: '#EF4444',
  },
} as const;

export const HESTIA_RADII = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 9999,
} as const;

export const HESTIA_TYPOGRAPHY = {
  fontFamily: {
    sans: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
  scale: {
    xs: 12,
    sm: 14,
    base: 16,
    lg: 18,
    xl: 22,
    '2xl': 28,
  },
  /** Always enable tabular-nums on currency values, totals, and % deltas. */
  financialFontVariant: 'tabular-nums',
} as const;

export const HESTIA_ICONOGRAPHY = {
  library: 'lucide',
  style: 'outline-badge',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  strokeWidth: {
    web: 1.75,
    mobile: 2,
  },
  sizes: {
    sm: 16,
    md: 20,
    lg: 24,
  },
  badge: {
    radius: 12,
    darkBgOpacity: 0.15,
    darkBorderOpacity: 0.25,
    lightBgOpacity: 0.1,
    lightBorderOpacity: 0.18,
  },
} as const;

/**
 * Canonical Lucide icon names shared across Mobile (lucide-react-native)
 * and Web (lucide-react) so dashboards and screens stay visually consistent.
 */
export const HESTIA_UI_ICONS = {
  nav: {
    dashboard: 'layout-dashboard',
    bills: 'receipt-text',
    scanReceipt: 'scan-line',
    prices: 'tag',
    history: 'history',
    household: 'users',
    settings: 'settings',
  },
  kpi: {
    monthlyTotal: 'wallet',
    savings: 'trending-down',
    priceIncrease: 'trending-up',
    awaitingBills: 'clock',
    bestMarket: 'store',
  },
  status: {
    paid: 'check-circle-2',
    pending: 'clock',
    awaitingAmount: 'circle-dashed',
    overdue: 'alert-triangle',
  },
  actions: {
    scanQr: 'scan-line',
    addExpense: 'plus',
    inviteMember: 'user-plus',
    compare: 'scale',
    mergeProduct: 'git-merge',
  },
} as const;

export const DEFAULT_HOUSEHOLD_CATEGORIES = [
  { name: 'Mercado', color: '#DC2626', icon: 'shopping-cart' },
  { name: 'Moradia', color: '#2563EB', icon: 'home' },
  { name: 'Contas', color: '#F59E0B', icon: 'zap' },
  { name: 'Internet & TV', color: '#8B5CF6', icon: 'wifi' },
  { name: 'Transporte', color: '#06B6D4', icon: 'car' },
  { name: 'Lazer', color: '#10B981', icon: 'sparkles' },
  { name: 'Outros', color: '#64748B', icon: 'tag' },
] as const;

export type HestiaTheme = typeof HESTIA_THEME;
export type HestiaCategoryPreset = (typeof DEFAULT_HOUSEHOLD_CATEGORIES)[number];
