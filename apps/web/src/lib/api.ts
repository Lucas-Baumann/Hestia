import type { ExpenseStatus } from '@hestia/shared';
import {
  DEMO_CATEGORIES,
  DEMO_PRODUCTS,
  DEMO_RECEIPT_DETAILS,
  DEMO_USER,
  getDemoExpenses,
  getDemoReceipts,
  getDemoSummary,
  searchDemoProducts,
} from './demo-data';

const BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3333').replace(/\/$/, '');

const TOKEN_KEY = 'hestia_web_token';
const HOUSEHOLD_KEY = 'hestia_web_household_id';
const DEMO_KEY = 'hestia_web_demo_mode';

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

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
  }>;
  upcomingBills: ExpenseDTO[];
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

let authToken: string | null = localStorage.getItem(TOKEN_KEY);
let householdId: string | null = localStorage.getItem(HOUSEHOLD_KEY);
let demoMode: boolean = localStorage.getItem(DEMO_KEY) === 'true';

export function isDemoMode(): boolean {
  return demoMode;
}

export function setDemoMode(enabled: boolean) {
  demoMode = enabled;
  if (enabled) {
    localStorage.setItem(DEMO_KEY, 'true');
  } else {
    localStorage.removeItem(DEMO_KEY);
  }
}

export function setWebCredentials(token: string | null, houseId: string | null) {
  authToken = token;
  householdId = houseId;
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);

  if (houseId) localStorage.setItem(HOUSEHOLD_KEY, houseId);
  else localStorage.removeItem(HOUSEHOLD_KEY);
}

export function getStoredCredentials() {
  return { token: authToken, householdId };
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(init.headers as Record<string, string> | undefined),
  };

  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  if (householdId) {
    headers['x-household-id'] = householdId;
  }

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers,
    });
  } catch {
    throw new ApiError(
      `Não foi possível conectar à API (${BASE_URL}). Verifique se o back-end está rodando ou use o Modo Demo.`,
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

export const api = {
  baseUrl: BASE_URL,

  // Auth
  login: (body: { email: string; password: string }) =>
    request<{ token: string; user: UserDTO }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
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
  me: async (): Promise<MeResponseDTO> => {
    if (demoMode) return DEMO_USER;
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

  // Categories
  listCategories: async (): Promise<CategoryDTO[]> => {
    if (demoMode) return DEMO_CATEGORIES;
    return request<CategoryDTO[]>('/categories');
  },

  // Expenses
  getSummary: async (month: string): Promise<MonthlySummaryDTO> => {
    if (demoMode) return getDemoSummary(month);
    return request<MonthlySummaryDTO>(`/expenses/summary?month=${encodeURIComponent(month)}`);
  },
  listExpenses: async (month: string): Promise<ExpenseDTO[]> => {
    if (demoMode) return [...getDemoExpenses(month)];
    return request<ExpenseDTO[]>(`/expenses?month=${encodeURIComponent(month)}`);
  },
  createExpense: async (body: {
    categoryId: string;
    title: string;
    amount: number;
    dueDate: string;
    status: ExpenseStatus;
  }): Promise<ExpenseDTO> => {
    if (demoMode) {
      const month = body.dueDate.slice(0, 7);
      const list = getDemoExpenses(month);
      const cat = DEMO_CATEGORIES.find((c) => c.id === body.categoryId) ?? DEMO_CATEGORIES[0];
      const created: ExpenseDTO = {
        id: `exp-demo-${Date.now()}`,
        categoryId: cat.id,
        recurringBillId: null,
        receiptId: null,
        title: body.title,
        amount: body.amount.toFixed(2),
        dueDate: new Date(body.dueDate).toISOString(),
        paidAt: body.status === 'PAID' ? new Date().toISOString() : null,
        status: body.status,
        category: cat,
        createdByUser: { id: 'demo-user-1', name: 'Lucas' },
        paidByUser: body.status === 'PAID' ? { id: 'demo-user-1', name: 'Lucas' } : null,
      };
      list.unshift(created);
      return created;
    }
    return request<ExpenseDTO>('/expenses', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  payExpense: async (id: string, amount?: number, month?: string): Promise<ExpenseDTO> => {
    if (demoMode && month) {
      const list = getDemoExpenses(month);
      const target = list.find((e) => e.id === id);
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
  deleteExpense: async (id: string, month?: string): Promise<void> => {
    if (demoMode && month) {
      const list = getDemoExpenses(month);
      const idx = list.findIndex((e) => e.id === id);
      if (idx >= 0) list.splice(idx, 1);
      return;
    }
    return request<void>(`/expenses/${id}`, { method: 'DELETE' });
  },
  generateMonthlyBills: async (referenceMonth: string) => {
    if (demoMode) {
      return { referenceMonth, createdCount: 0, skippedCount: 4 };
    }
    return request<{ referenceMonth: string; createdCount: number; skippedCount: number }>(
      '/recurring-bills/generate',
      {
        method: 'POST',
        body: JSON.stringify({ referenceMonth }),
      },
    );
  },

  // Receipts
  listReceipts: async (): Promise<ReceiptListItemDTO[]> => {
    if (demoMode) return getDemoReceipts();
    return request<ReceiptListItemDTO[]>('/receipts?limit=50');
  },
  getReceipt: async (id: string): Promise<ReceiptDetailDTO> => {
    if (demoMode) {
      return DEMO_RECEIPT_DETAILS[id] ?? DEMO_RECEIPT_DETAILS['rec-demo-1'];
    }
    return request<ReceiptDetailDTO>(`/receipts/${id}`);
  },

  // Products & Prices
  listProductPrices: async (search?: string): Promise<ProductPriceItemDTO[]> => {
    if (demoMode) return searchDemoProducts(search);
    return request<ProductPriceItemDTO[]>(
      `/products/prices${search ? `?search=${encodeURIComponent(search)}` : ''}`,
    );
  },
  getProductPriceDetail: async (id: string): Promise<ProductPriceDetailDTO> => {
    if (demoMode) {
      return DEMO_PRODUCTS.find((p) => p.id === id) ?? DEMO_PRODUCTS[0];
    }
    return request<ProductPriceDetailDTO>(`/products/${id}/prices`);
  },
};
