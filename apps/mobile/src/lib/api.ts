import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import {
  computeShoppingItemSubtotal,
  convertQuantityBetweenUnits,
  type CreateExpenseInput,
  type CreateReceiptInput,
  type CreateRecurringBillInput,
  type ExpenseStatus,
  type ParsedReceiptItem,
} from '@hestia/shared';

import {
  DEMO_CATEGORIES,
  DEMO_ME,
  DEMO_PRODUCTS,
  DEMO_RECEIPT_DETAILS,
  DEMO_RECEIPTS,
  DEMO_RECURRING_BILLS,
  DEMO_SHOPPING_ITEMS,
  getDemoExpenses,
  getDemoSummary,
} from './demo-data';

const BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL || 'https://hestia-api-mbgp.onrender.com'
).replace(/\/$/, '');
const TOKEN_KEY = 'hestia_jwt_token';
const HOUSEHOLD_KEY = 'hestia_household_id';
const DEMO_KEY = 'hestia_demo_mode';

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

interface HestiaGlobalCreds {
  __hestiaAuthToken?: string | null;
  __hestiaHouseholdId?: string | null;
  __hestiaDemoMode?: boolean;
}

const g = globalThis as unknown as HestiaGlobalCreds;

export function setApiDemoMode(enabled: boolean) {
  g.__hestiaDemoMode = enabled;
}

export function isApiDemoMode(): boolean {
  return Boolean(g.__hestiaDemoMode);
}

export function setApiCredentials(token: string | null, householdId: string | null) {
  g.__hestiaAuthToken = token;
  g.__hestiaHouseholdId = householdId;
}

async function readStoredValue(key: string): Promise<string | null> {
  try {
    if (Platform.OS === 'web') {
      return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
    }
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function ensureCredentialsLoaded(path: string) {
  if (
    path.startsWith('/auth/login') ||
    path.startsWith('/auth/register') ||
    path.startsWith('/auth/check-email') ||
    path.startsWith('/auth/verify-email') ||
    path.startsWith('/auth/resend-verification') ||
    path.startsWith('/auth/forgot-password') ||
    path.startsWith('/auth/reset-password')
  ) {
    return;
  }
  if (!g.__hestiaAuthToken) {
    g.__hestiaAuthToken = await readStoredValue(TOKEN_KEY);
  }
  if (!g.__hestiaHouseholdId) {
    g.__hestiaHouseholdId = await readStoredValue(HOUSEHOLD_KEY);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  await ensureCredentialsLoaded(path);

  const headers: Record<string, string> = {
    ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(init.headers as Record<string, string> | undefined),
  };

  if (g.__hestiaAuthToken) {
    headers.Authorization = `Bearer ${g.__hestiaAuthToken}`;
  }
  if (g.__hestiaHouseholdId) {
    headers['x-household-id'] = g.__hestiaHouseholdId;
  }

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers,
    });
  } catch {
    throw new ApiError(
      `Não foi possível conectar à API (${BASE_URL}). Verifique se o servidor está rodando na mesma rede Wi-Fi.`,
      0,
      'NETWORK_ERROR',
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new ApiError(
      data?.message || `Erro HTTP ${response.status}`,
      response.status,
      data?.error || 'API_ERROR',
    );
  }

  return data as T;
}

// Response DTOs
export interface UserDTO {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface HouseholdSummaryDTO {
  id: string;
  name: string;
  inviteCode: string;
  role: 'OWNER' | 'MEMBER';
  joinedAt: string;
}

export interface MeResponseDTO extends UserDTO {
  households: HouseholdSummaryDTO[];
}

export interface CategoryDTO {
  id: string;
  name: string;
  color: string;
  icon: string;
  monthlyBudget?: number | null;
}

export interface RecurringBillDTO {
  id: string;
  categoryId: string;
  name: string;
  dueDay: number;
  isVariableAmount: boolean;
  defaultAmount: string | null;
  active: boolean;
  category: CategoryDTO;
}

export interface ExpenseDTO {
  id: string;
  categoryId: string;
  recurringBillId: string | null;
  receiptId: string | null;
  title: string;
  amount: string | null;
  dueDate: string;
  paidAt: string | null;
  status: ExpenseStatus;
  category: CategoryDTO;
  createdByUser?: { id: string; name: string } | null;
  paidByUser?: { id: string; name: string } | null;
}

export interface MonthlySummaryDTO {
  month: string;
  totalPaid: number;
  totalPending: number;
  totalPlanned: number;
  awaitingAmountCount: number;
  byCategory: Array<{
    categoryId: string;
    name: string;
    color: string;
    icon: string;
    total: number;
    count: number;
    monthlyBudget?: number | null;
  }>;
  categoryBudgets: Array<{
    categoryId: string;
    name: string;
    color: string;
    icon: string;
    spent: number;
    budget: number;
    percentUsed: number;
  }>;
  upcomingBills: ExpenseDTO[];
}

export interface ParsedNfceDTO {
  uf: string;
  adapterUsed: string;
  store: {
    name: string;
    cnpj: string | null;
    city: string | null;
  };
  purchasedAt: string;
  totalAmount: number;
  nfceUrl: string;
  items: ParsedReceiptItem[];
}

export interface ReceiptListItemDTO {
  id: string;
  purchasedAt: string;
  totalAmount: number;
  source: 'NFCE_QR' | 'MANUAL';
  itemsCount: number;
  createdByUser?: { id: string; name: string } | null;
  store: {
    id: string;
    name: string;
    cnpj: string | null;
  };
}

export interface ReceiptDetailDTO {
  id: string;
  purchasedAt: string;
  totalAmount: number;
  source: 'NFCE_QR' | 'MANUAL';
  nfceUrl: string | null;
  store: {
    id: string;
    name: string;
    cnpj: string | null;
  };
  items: Array<{
    id: string;
    productId: string;
    canonicalName: string;
    unit: string | null;
    rawName: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
  }>;
}

export interface StorePriceSummaryDTO {
  storeId: string;
  storeName: string;
  averagePrice: number;
  lastPrice: number;
  lowestPrice: number;
  purchaseCount: number;
}

export interface ProductPriceItemDTO {
  id: string;
  canonicalName: string;
  normalizedKey: string;
  unit: string | null;
  analytics: {
    purchaseCount: number;
    lastPrice: number | null;
    lastPurchasedAt: string | null;
    lastStoreName: string | null;
    previousPrice: number | null;
    variationPercent: number | null;
    lowestPrice: number | null;
    lowestPriceStoreName: string | null;
    highestPrice: number | null;
    averagePrice: number | null;
    cheapestStore: StorePriceSummaryDTO | null;
    storeComparison: StorePriceSummaryDTO[];
  };
}

export interface ProductPriceDetailDTO extends ProductPriceItemDTO {
  history: Array<{
    receiptId: string;
    purchasedAt: string;
    storeId: string;
    storeName: string;
    rawName: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
  }>;
}

export interface ShoppingItemDTO {
  id: string;
  name: string;
  quantity: number;
  unit: string | null;
  priceUnit?: string | null;
  productId: string | null;
  estimatedUnitPrice: number | null;
  estimatedSubtotal: number | null;
  lastStoreName: string | null;
  checked: boolean;
  checkedAt: string | null;
  createdAt: string;
  addedByUser?: { id: string; name: string } | null;
  checkedByUser?: { id: string; name: string } | null;
}

export interface ShoppingListSummaryDTO {
  totalItems: number;
  checkedCount: number;
  remainingCount: number;
  estimatedTotal: number;
  checkedTotal: number;
  remainingTotal: number;
}

export interface ShoppingStoreRecommendationDTO {
  bestStore: {
    storeId: string;
    storeName: string;
    matchedItemsCount: number;
    totalItemsEvaluated: number;
    projectedTotal: number;
  };
  savingsVsWorst: number;
  ranking: Array<{
    storeId: string;
    storeName: string;
    matchedItemsCount: number;
    totalItemsEvaluated: number;
    projectedTotal: number;
  }>;
}

export interface ShoppingListResponseDTO {
  items: ShoppingItemDTO[];
  summary: ShoppingListSummaryDTO;
  storeRecommendation?: ShoppingStoreRecommendationDTO | null;
}

export interface HouseholdInflationDTO {
  basketVariationPercent: number | null;
  comparedProductsCount: number;
  baselineBasketTotal: number;
  currentBasketTotal: number;
  risingCount: number;
  fallingCount: number;
  stableCount: number;
  topRisers: Array<{
    productId: string;
    canonicalName: string;
    baselinePrice: number;
    currentPrice: number;
    variationPercent: number;
  }>;
  topFallers: Array<{
    productId: string;
    canonicalName: string;
    baselinePrice: number;
    currentPrice: number;
    variationPercent: number;
  }>;
}

export const api = {
  // Auth
  checkEmail: (email: string) =>
    request<{ available: boolean }>(`/auth/check-email?email=${encodeURIComponent(email.trim().toLowerCase())}`),
  register: (body: { name: string; email: string; password: string }) =>
    request<{ requiresVerification: true; email: string; message: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  verifyEmail: (body: { email: string; code: string }) =>
    request<{ token: string; user: UserDTO }>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  resendVerification: (email: string) =>
    request<{ ok: boolean; cooldownSeconds: number; message: string }>('/auth/resend-verification', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  forgotPassword: (email: string) =>
    request<{ ok: boolean; cooldownSeconds: number; message: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  resetPassword: (body: { email: string; code: string; newPassword: string }) =>
    request<{ ok: boolean; message: string }>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  login: (body: { email: string; password: string }) =>
    request<{ token: string; user: UserDTO }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  me: async () => {
    if (g.__hestiaDemoMode) return DEMO_ME;
    return request<MeResponseDTO>('/auth/me');
  },

  // Households
  createHousehold: (name: string) =>
    request<{ id: string; name: string; inviteCode: string }>('/households', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  joinHousehold: (inviteCode: string) =>
    request<{ household: { id: string; name: string; inviteCode: string }; alreadyMember: boolean }>(
      '/households/join',
      {
        method: 'POST',
        body: JSON.stringify({ inviteCode }),
      },
    ),
  getCurrentHousehold: async (): Promise<{
    id: string;
    name: string;
    inviteCode: string;
    members: Array<{
      role: 'OWNER' | 'MEMBER';
      joinedAt: string;
      user: { id: string; name: string; email: string };
    }>;
  }> => {
    if (g.__hestiaDemoMode) {
      return {
        id: DEMO_ME.households[0]!.id,
        name: DEMO_ME.households[0]!.name,
        inviteCode: DEMO_ME.households[0]!.inviteCode,
        members: [
          {
            role: 'OWNER',
            joinedAt: DEMO_ME.createdAt,
            user: { id: DEMO_ME.id, name: 'Lucas', email: 'demo@hestia.app' },
          },
          {
            role: 'MEMBER',
            joinedAt: DEMO_ME.createdAt,
            user: { id: 'demo-partner', name: 'Ana', email: 'ana@hestia.app' },
          },
        ],
      };
    }
    return request('/households/current');
  },
  renameHousehold: async (name: string): Promise<{ id: string; name: string; inviteCode: string }> => {
    if (g.__hestiaDemoMode) {
      if (DEMO_ME.households[0]) {
        DEMO_ME.households[0].name = name.trim();
      }
      return {
        id: DEMO_ME.households[0]!.id,
        name: name.trim(),
        inviteCode: DEMO_ME.households[0]!.inviteCode,
      };
    }
    return request('/households/current', {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    });
  },
  createCategory: async (body: {
    name: string;
    color: string;
    icon?: string;
    monthlyBudget?: number | null;
  }): Promise<CategoryDTO> => {
    if (g.__hestiaDemoMode) {
      const created: CategoryDTO = {
        id: `cat-demo-${Date.now()}`,
        name: body.name.trim(),
        color: body.color,
        icon: body.icon ?? 'tag',
        monthlyBudget: body.monthlyBudget ?? null,
      };
      DEMO_CATEGORIES.push(created);
      return created;
    }
    return request<CategoryDTO>('/categories', {
      method: 'POST',
      body: JSON.stringify({
        name: body.name.trim(),
        color: body.color,
        icon: body.icon ?? 'tag',
        ...(body.monthlyBudget !== undefined ? { monthlyBudget: body.monthlyBudget } : {}),
      }),
    });
  },
  updateCategory: async (
    id: string,
    body: { name?: string; color?: string; icon?: string; monthlyBudget?: number | null },
  ): Promise<CategoryDTO> => {
    if (g.__hestiaDemoMode) {
      const target = DEMO_CATEGORIES.find((c) => c.id === id);
      if (!target) throw new ApiError('Categoria não encontrada.', 404, 'CATEGORY_NOT_FOUND');
      if (body.name !== undefined) target.name = body.name.trim();
      if (body.color !== undefined) target.color = body.color;
      if (body.icon !== undefined) target.icon = body.icon;
      if (body.monthlyBudget !== undefined) target.monthlyBudget = body.monthlyBudget;
      return { ...target };
    }
    return request<CategoryDTO>(`/categories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },
  deleteCategory: async (id: string): Promise<void> => {
    if (g.__hestiaDemoMode) {
      const idx = DEMO_CATEGORIES.findIndex((c) => c.id === id);
      if (idx >= 0) DEMO_CATEGORIES.splice(idx, 1);
      return;
    }
    return request<void>(`/categories/${id}`, { method: 'DELETE' });
  },

  // Categories
  listCategories: async () => {
    if (g.__hestiaDemoMode) return DEMO_CATEGORIES;
    return request<CategoryDTO[]>('/categories');
  },

  // Recurring Bills
  listRecurringBills: async () => {
    if (g.__hestiaDemoMode) return DEMO_RECURRING_BILLS;
    return request<RecurringBillDTO[]>('/recurring-bills');
  },
  createRecurringBill: async (body: CreateRecurringBillInput) => {
    if (g.__hestiaDemoMode) {
      const cat = DEMO_CATEGORIES.find((c) => c.id === body.categoryId) ?? DEMO_CATEGORIES[0]!;
      const created: RecurringBillDTO = {
        id: `rec-demo-${Date.now()}`,
        categoryId: cat.id,
        name: body.name,
        dueDay: body.dueDay,
        isVariableAmount: body.isVariableAmount,
        defaultAmount: body.defaultAmount ? body.defaultAmount.toFixed(2) : null,
        active: true,
        category: cat,
      };
      DEMO_RECURRING_BILLS.push(created);
      return created;
    }
    return request<RecurringBillDTO>('/recurring-bills', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  updateRecurringBill: async (
    id: string,
    body: Partial<CreateRecurringBillInput> & { active?: boolean },
  ) => {
    if (g.__hestiaDemoMode) {
      const target = DEMO_RECURRING_BILLS.find((b) => b.id === id);
      if (target) {
        if (body.name) target.name = body.name;
        if (body.dueDay) target.dueDay = body.dueDay;
        if (body.isVariableAmount !== undefined) target.isVariableAmount = body.isVariableAmount;
        if (body.defaultAmount !== undefined) {
          target.defaultAmount = body.defaultAmount ? body.defaultAmount.toFixed(2) : null;
        }
        return { ...target };
      }
    }
    return request<RecurringBillDTO>(`/recurring-bills/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },
  deleteRecurringBill: async (id: string) => {
    if (g.__hestiaDemoMode) {
      const idx = DEMO_RECURRING_BILLS.findIndex((b) => b.id === id);
      if (idx >= 0) DEMO_RECURRING_BILLS.splice(idx, 1);
      return;
    }
    return request<void>(`/recurring-bills/${id}`, { method: 'DELETE' });
  },
  generateMonthlyBills: async (referenceMonth?: string) => {
    if (g.__hestiaDemoMode) {
      return { referenceMonth: referenceMonth ?? '2026-12', createdCount: 0, skippedCount: 4 };
    }
    return request<{ referenceMonth: string; createdCount: number; skippedCount: number }>(
      '/recurring-bills/generate',
      {
        method: 'POST',
        body: JSON.stringify(referenceMonth ? { referenceMonth } : {}),
      },
    );
  },

  // Expenses
  getSummary: async (month: string) => {
    if (g.__hestiaDemoMode) return getDemoSummary(month);
    return request<MonthlySummaryDTO>(`/expenses/summary?month=${encodeURIComponent(month)}`);
  },
  listExpenses: async (month: string) => {
    if (g.__hestiaDemoMode) return [...getDemoExpenses(month)];
    return request<ExpenseDTO[]>(`/expenses?month=${encodeURIComponent(month)}`);
  },
  createExpense: async (body: CreateExpenseInput) => {
    if (g.__hestiaDemoMode) {
      const due = new Date(body.dueDate);
      const month = `${due.getUTCFullYear()}-${String(due.getUTCMonth() + 1).padStart(2, '0')}`;
      const list = getDemoExpenses(month);
      const cat = DEMO_CATEGORIES.find((c) => c.id === body.categoryId) ?? DEMO_CATEGORIES[0]!;
      const created: ExpenseDTO = {
        id: `exp-demo-${Date.now()}`,
        categoryId: cat.id,
        recurringBillId: null,
        receiptId: null,
        title: body.title,
        amount: body.amount ? body.amount.toFixed(2) : null,
        dueDate: due.toISOString(),
        paidAt: null,
        status: body.amount ? 'PENDING' : 'AWAITING_AMOUNT',
        category: cat,
        createdByUser: { id: 'demo-user-1', name: 'Lucas' },
        paidByUser: null,
      };
      list.unshift(created);
      return created;
    }
    return request<ExpenseDTO>('/expenses', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  updateExpense: async (
    id: string,
    body: {
      categoryId?: string;
      title?: string;
      amount?: number | null;
      dueDate?: Date;
      status?: ExpenseStatus;
    },
  ) => {
    if (g.__hestiaDemoMode) {
      const month = id.match(/^exp-(\d{4}-\d{2})-/)?.[1] ?? '2026-12';
      const target = getDemoExpenses(month).find((e) => e.id === id);
      if (target) {
        if (body.title) target.title = body.title;
        if (body.amount !== undefined) {
          target.amount = body.amount !== null ? body.amount.toFixed(2) : null;
          if (target.status === 'AWAITING_AMOUNT' && body.amount !== null) {
            target.status = 'PENDING';
          }
        }
        if (body.status) target.status = body.status;
        return { ...target };
      }
    }
    return request<ExpenseDTO>(`/expenses/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },
  payExpense: async (id: string, amount?: number) => {
    if (g.__hestiaDemoMode) {
      const month = id.match(/^exp-(\d{4}-\d{2})-/)?.[1] ?? '2026-12';
      const target = getDemoExpenses(month).find((e) => e.id === id);
      if (target) {
        if (amount !== undefined) target.amount = amount.toFixed(2);
        target.status = 'PAID';
        target.paidAt = new Date().toISOString();
        target.paidByUser = { id: 'demo-user-1', name: 'Lucas' };
        return { ...target };
      }
    }
    return request<ExpenseDTO>(`/expenses/${id}/pay`, {
      method: 'PATCH',
      body: JSON.stringify(amount !== undefined ? { amount } : {}),
    });
  },
  deleteExpense: async (id: string) => {
    if (g.__hestiaDemoMode) {
      const month = id.match(/^exp-(\d{4}-\d{2})-/)?.[1] ?? '2026-12';
      const list = getDemoExpenses(month);
      const idx = list.findIndex((e) => e.id === id);
      if (idx >= 0) list.splice(idx, 1);
      return;
    }
    return request<void>(`/expenses/${id}`, { method: 'DELETE' });
  },

  // Receipts & NFC-e
  parseNfce: async (url: string): Promise<ParsedNfceDTO> => {
    if (g.__hestiaDemoMode) {
      return {
        uf: 'MG',
        adapterUsed: 'demo-mode',
        store: {
          name: 'ASSAI ATACADISTA LTDA',
          cnpj: '06.057.223/0001-71',
          city: 'Belo Horizonte',
        },
        purchasedAt: new Date().toISOString(),
        totalAmount: 77.78,
        nfceUrl: url,
        items: [
          {
            rawName: 'CAFE PILAO TRAD 500G',
            canonicalName: 'Café Pilão 500g',
            normalizedKey: 'cafe pilao 500g',
            quantity: 2,
            unit: 'un',
            unitPrice: 17.9,
            totalPrice: 35.8,
          },
          {
            rawName: 'AZEITE GALLO EV 500ML',
            canonicalName: 'Azeite Gallo Extra Virgem 500ml',
            normalizedKey: 'azeite gallo extra virgem 500ml',
            quantity: 1,
            unit: 'ml',
            unitPrice: 41.98,
            totalPrice: 41.98,
          },
        ],
      };
    }
    return request<ParsedNfceDTO>('/receipts/parse-nfce', {
      method: 'POST',
      body: JSON.stringify({ url }),
    });
  },
  parseNfceHtml: async (url: string, html: string): Promise<ParsedNfceDTO> => {
    if (g.__hestiaDemoMode) {
      return api.parseNfce(url);
    }
    return request<ParsedNfceDTO>('/receipts/parse-html', {
      method: 'POST',
      body: JSON.stringify({ url, html }),
    });
  },
  createReceipt: async (body: CreateReceiptInput) => {
    if (g.__hestiaDemoMode) {
      const id = `rec-demo-${Date.now()}`;
      const created: ReceiptListItemDTO = {
        id,
        purchasedAt: new Date(body.purchasedAt).toISOString(),
        totalAmount: body.totalAmount,
        source: body.source,
        itemsCount: body.items.length,
        createdByUser: { id: 'demo-user-1', name: 'Lucas' },
        store: { id: `store-${Date.now()}`, name: body.storeName, cnpj: body.storeCnpj ?? null },
      };
      DEMO_RECEIPTS.unshift(created);
      const detail: ReceiptDetailDTO = {
        id,
        purchasedAt: created.purchasedAt,
        totalAmount: created.totalAmount,
        source: created.source,
        nfceUrl: body.nfceUrl ?? null,
        store: created.store,
        items: body.items.map((it, i) => ({
          id: `item-${i}`,
          productId: 'prod-cafe',
          canonicalName: it.canonicalName,
          unit: it.unit ?? null,
          rawName: it.rawName,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          totalPrice: it.totalPrice,
        })),
      };
      DEMO_RECEIPT_DETAILS[id] = detail;
      return detail;
    }
    return request<ReceiptDetailDTO>('/receipts', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  listReceipts: async () => {
    if (g.__hestiaDemoMode) return [...DEMO_RECEIPTS];
    return request<ReceiptListItemDTO[]>('/receipts?limit=50');
  },
  getReceipt: async (id: string) => {
    if (g.__hestiaDemoMode) {
      return DEMO_RECEIPT_DETAILS[id] ?? DEMO_RECEIPT_DETAILS['rec-demo-1']!;
    }
    return request<ReceiptDetailDTO>(`/receipts/${id}`);
  },
  deleteReceipt: async (id: string) => {
    if (g.__hestiaDemoMode) {
      const idx = DEMO_RECEIPTS.findIndex((r) => r.id === id);
      if (idx >= 0) DEMO_RECEIPTS.splice(idx, 1);
      return;
    }
    return request<void>(`/receipts/${id}`, { method: 'DELETE' });
  },

  // Products & Prices
  listProductPrices: async (search?: string) => {
    if (g.__hestiaDemoMode) {
      const q = search?.trim().toLowerCase();
      return q
        ? DEMO_PRODUCTS.filter((p) => p.canonicalName.toLowerCase().includes(q))
        : DEMO_PRODUCTS;
    }
    return request<ProductPriceItemDTO[]>(
      `/products/prices${search ? `?search=${encodeURIComponent(search)}` : ''}`,
    );
  },
  getProductPriceDetail: async (id: string) => {
    if (g.__hestiaDemoMode) {
      return DEMO_PRODUCTS.find((p) => p.id === id) ?? DEMO_PRODUCTS[0]!;
    }
    return request<ProductPriceDetailDTO>(`/products/${id}/prices`);
  },
  getHouseholdInflation: async (): Promise<HouseholdInflationDTO> => {
    if (g.__hestiaDemoMode) {
      let baseline = 0;
      let current = 0;
      let risingCount = 0;
      let fallingCount = 0;
      let stableCount = 0;
      const movers: HouseholdInflationDTO['topRisers'] = [];

      for (const p of DEMO_PRODUCTS) {
        if (p.history.length < 2) continue;
        const first = p.history[0]!.unitPrice;
        const last = p.history[p.history.length - 1]!.unitPrice;
        baseline += first;
        current += last;
        const variationPercent = Number((((last - first) / first) * 100).toFixed(2));
        if (variationPercent > 0.5) risingCount += 1;
        else if (variationPercent < -0.5) fallingCount += 1;
        else stableCount += 1;
        movers.push({
          productId: p.id,
          canonicalName: p.canonicalName,
          baselinePrice: first,
          currentPrice: last,
          variationPercent,
        });
      }

      return {
        basketVariationPercent:
          baseline > 0 ? Number((((current - baseline) / baseline) * 100).toFixed(2)) : null,
        comparedProductsCount: movers.length,
        baselineBasketTotal: Number(baseline.toFixed(2)),
        currentBasketTotal: Number(current.toFixed(2)),
        risingCount,
        fallingCount,
        stableCount,
        topRisers: movers
          .filter((m) => m.variationPercent > 0)
          .sort((a, b) => b.variationPercent - a.variationPercent)
          .slice(0, 3),
        topFallers: movers
          .filter((m) => m.variationPercent < 0)
          .sort((a, b) => a.variationPercent - b.variationPercent)
          .slice(0, 3),
      };
    }
    return request<HouseholdInflationDTO>('/products/inflation');
  },
  renameProduct: async (id: string, canonicalName: string) => {
    if (g.__hestiaDemoMode) {
      const found = DEMO_PRODUCTS.find((p) => p.id === id);
      if (found) found.canonicalName = canonicalName;
      return { id, canonicalName };
    }
    return request<{ id: string; canonicalName: string }>(`/products/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ canonicalName }),
    });
  },
  mergeProducts: async (
    sourceProductId: string,
    targetProductId: string,
  ): Promise<{ targetProduct: { id: string; canonicalName: string }; movedItemsCount: number }> => {
    if (g.__hestiaDemoMode) {
      const sourceIdx = DEMO_PRODUCTS.findIndex((p) => p.id === sourceProductId);
      const target = DEMO_PRODUCTS.find((p) => p.id === targetProductId);
      if (sourceIdx < 0 || !target || sourceProductId === targetProductId) {
        throw new ApiError('Selecione dois produtos diferentes.', 400, 'SAME_PRODUCT');
      }
      const source = DEMO_PRODUCTS[sourceIdx]!;
      const movedItemsCount = source.history.length;
      const mergedHistory = [...target.history, ...source.history].sort((a, b) =>
        a.purchasedAt.localeCompare(b.purchasedAt),
      );
      target.history = mergedHistory;
      if (mergedHistory.length > 0) {
        const prices = mergedHistory.map((h) => h.unitPrice);
        const latest = mergedHistory[mergedHistory.length - 1]!;
        target.analytics = {
          ...target.analytics,
          lastPrice: latest.unitPrice,
          lastPurchasedAt: latest.purchasedAt,
          lowestPrice: Math.min(...prices),
          highestPrice: Math.max(...prices),
          averagePrice: Number(
            (prices.reduce((acc, v) => acc + v, 0) / prices.length).toFixed(2),
          ),
          purchaseCount: mergedHistory.length,
        };
      }
      for (const item of DEMO_SHOPPING_ITEMS) {
        if (item.productId === sourceProductId) {
          item.productId = targetProductId;
        }
      }
      DEMO_PRODUCTS.splice(sourceIdx, 1);
      return {
        targetProduct: { id: target.id, canonicalName: target.canonicalName },
        movedItemsCount,
      };
    }
    return request<{ targetProduct: { id: string; canonicalName: string }; movedItemsCount: number }>(
      '/products/merge',
      {
        method: 'POST',
        body: JSON.stringify({ sourceProductId, targetProductId }),
      },
    );
  },

  // Shopping List
  listShoppingItems: async (): Promise<ShoppingListResponseDTO> => {
    if (g.__hestiaDemoMode) {
      const sorted = [...DEMO_SHOPPING_ITEMS].sort(
        (a, b) => Number(a.checked) - Number(b.checked),
      );
      let estimatedTotal = 0;
      let checkedTotal = 0;
      let remainingTotal = 0;
      let checkedCount = 0;
      for (const it of sorted) {
        const sub = it.estimatedSubtotal ?? 0;
        estimatedTotal += sub;
        if (it.checked) {
          checkedCount += 1;
          checkedTotal += sub;
        } else {
          remainingTotal += sub;
        }
      }
      const activeItems = sorted.some((i) => !i.checked)
        ? sorted.filter((i) => !i.checked)
        : sorted;
      const comparable = activeItems.filter((i) => i.productId !== null);
      const storeNames = new Map<string, string>();
      const storePrices = new Map<string, number>();

      for (const p of DEMO_PRODUCTS) {
        for (const sc of p.analytics.storeComparison) {
          storeNames.set(sc.storeId, sc.storeName);
          storePrices.set(`${sc.storeId}::${p.id}`, sc.lastPrice);
        }
      }

      const ranking: ShoppingStoreRecommendationDTO['ranking'] = [];
      for (const [storeId, storeName] of storeNames.entries()) {
        let matchedItemsCount = 0;
        let projectedTotal = 0;
        for (const item of comparable) {
          const effectiveQty = convertQuantityBetweenUnits(
            item.quantity,
            item.unit,
            item.priceUnit ?? item.unit,
          );
          const sp = storePrices.get(`${storeId}::${item.productId}`);
          if (sp !== undefined) {
            matchedItemsCount += 1;
            projectedTotal += sp * effectiveQty;
          } else if (item.estimatedUnitPrice !== null) {
            projectedTotal += item.estimatedUnitPrice * effectiveQty;
          }
        }
        if (matchedItemsCount > 0) {
          ranking.push({
            storeId,
            storeName,
            matchedItemsCount,
            totalItemsEvaluated: comparable.length,
            projectedTotal: Number(projectedTotal.toFixed(2)),
          });
        }
      }
      ranking.sort(
        (a, b) => a.projectedTotal - b.projectedTotal || b.matchedItemsCount - a.matchedItemsCount,
      );

      const storeRecommendation: ShoppingStoreRecommendationDTO | null =
        ranking.length >= 2
          ? {
              bestStore: ranking[0]!,
              savingsVsWorst: Number(
                Math.max(
                  0,
                  ranking[ranking.length - 1]!.projectedTotal - ranking[0]!.projectedTotal,
                ).toFixed(2),
              ),
              ranking: ranking.slice(0, 4),
            }
          : null;

      return {
        items: sorted,
        summary: {
          totalItems: sorted.length,
          checkedCount,
          remainingCount: sorted.length - checkedCount,
          estimatedTotal: Number(estimatedTotal.toFixed(2)),
          checkedTotal: Number(checkedTotal.toFixed(2)),
          remainingTotal: Number(remainingTotal.toFixed(2)),
        },
        storeRecommendation,
      };
    }
    return request<ShoppingListResponseDTO>('/shopping-list');
  },
  addShoppingItem: async (body: {
    name: string;
    quantity?: number;
    unit?: string | null;
    productId?: string | null;
    estimatedUnitPrice?: number | null;
  }): Promise<ShoppingItemDTO> => {
    if (g.__hestiaDemoMode) {
      const qty = body.quantity ?? 1;
      const unitPrice = body.estimatedUnitPrice ?? null;
      const matchedProd = body.productId
        ? DEMO_PRODUCTS.find((p) => p.id === body.productId)
        : undefined;
      const priceUnit = matchedProd?.unit ?? null;
      const itemUnit = body.unit ?? priceUnit;
      const created: ShoppingItemDTO = {
        id: `shop-demo-${Date.now()}`,
        name: body.name.trim(),
        quantity: qty,
        unit: itemUnit,
        priceUnit,
        productId: body.productId ?? null,
        estimatedUnitPrice: unitPrice,
        estimatedSubtotal: computeShoppingItemSubtotal(qty, itemUnit, unitPrice, priceUnit),
        lastStoreName: matchedProd?.analytics.lastStoreName ?? null,
        checked: false,
        checkedAt: null,
        createdAt: new Date().toISOString(),
        addedByUser: { id: DEMO_ME.id, name: DEMO_ME.name },
        checkedByUser: null,
      };
      DEMO_SHOPPING_ITEMS.unshift(created);
      return created;
    }
    return request<ShoppingItemDTO>('/shopping-list', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  updateShoppingItem: async (
    id: string,
    body: {
      name?: string;
      quantity?: number;
      unit?: string | null;
      estimatedUnitPrice?: number | null;
      checked?: boolean;
    },
  ): Promise<ShoppingItemDTO> => {
    if (g.__hestiaDemoMode) {
      const found = DEMO_SHOPPING_ITEMS.find((i) => i.id === id);
      if (found) {
        if (body.name !== undefined) found.name = body.name;
        if (body.quantity !== undefined) found.quantity = body.quantity;
        if (body.estimatedUnitPrice !== undefined) found.estimatedUnitPrice = body.estimatedUnitPrice;
        if (body.checked !== undefined) {
          found.checked = body.checked;
          found.checkedAt = body.checked ? new Date().toISOString() : null;
          found.checkedByUser = body.checked ? { id: DEMO_ME.id, name: DEMO_ME.name } : null;
        }
        found.estimatedSubtotal = computeShoppingItemSubtotal(
          found.quantity,
          found.unit,
          found.estimatedUnitPrice,
          found.priceUnit,
        );
        return { ...found };
      }
      throw new ApiError('Item não encontrado', 404, 'SHOPPING_ITEM_NOT_FOUND');
    }
    return request<ShoppingItemDTO>(`/shopping-list/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },
  deleteShoppingItem: async (id: string): Promise<void> => {
    if (g.__hestiaDemoMode) {
      const idx = DEMO_SHOPPING_ITEMS.findIndex((i) => i.id === id);
      if (idx >= 0) DEMO_SHOPPING_ITEMS.splice(idx, 1);
      return;
    }
    return request<void>(`/shopping-list/${id}`, { method: 'DELETE' });
  },
  clearCheckedShoppingItems: async (): Promise<{ deletedCount: number }> => {
    if (g.__hestiaDemoMode) {
      let count = 0;
      for (let i = DEMO_SHOPPING_ITEMS.length - 1; i >= 0; i -= 1) {
        if (DEMO_SHOPPING_ITEMS[i]?.checked) {
          DEMO_SHOPPING_ITEMS.splice(i, 1);
          count += 1;
        }
      }
      return { deletedCount: count };
    }
    return request<{ deletedCount: number }>('/shopping-list/checked', { method: 'DELETE' });
  },
};

export { DEMO_KEY };
