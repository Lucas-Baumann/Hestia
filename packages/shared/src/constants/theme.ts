export const HESTIA_THEME = {
  brand: {
    primary: '#DC2626',
    primaryHover: '#EF4444',
    primaryDeep: '#991B1B',
  },
  dark: {
    background: '#0B0D12',
    surface: '#141821',
    border: '#232938',
    textPrimary: '#F8FAFC',
    textSecondary: '#94A3B8',
  },
  light: {
    background: '#F8FAFC',
    surface: '#FFFFFF',
    border: '#E2E8F0',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
  },
  semantic: {
    priceDown: '#10B981',
    priceUp: '#EF4444',
    warning: '#F59E0B',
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
