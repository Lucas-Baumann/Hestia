import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type {
  CreateExpenseInput,
  CreateReceiptInput,
  CreateRecurringBillInput,
  ExpenseStatus,
  ParsedReceiptItem,
} from '@hestia/shared';

const BASE_URL = (process.env.EXPO_PUBLIC_API_URL || 'http://192.168.1.91:3333').replace(/\/$/, '');
const TOKEN_KEY = 'hestia_jwt_token';
const HOUSEHOLD_KEY = 'hestia_household_id';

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
}

const g = globalThis as unknown as HestiaGlobalCreds;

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
  if (path.startsWith('/auth/login') || path.startsWith('/auth/register') || path.startsWith('/auth/check-email')) {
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

export const api = {
  // Auth
  checkEmail: (email: string) =>
    request<{ available: boolean }>(`/auth/check-email?email=${encodeURIComponent(email.trim().toLowerCase())}`),
  register: (body: { name: string; email: string; password: string }) =>
    request<{ token: string; user: UserDTO }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  login: (body: { email: string; password: string }) =>
    request<{ token: string; user: UserDTO }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  me: () => request<MeResponseDTO>('/auth/me'),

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
  listCategories: () => request<CategoryDTO[]>('/categories'),

  // Recurring Bills
  listRecurringBills: () => request<RecurringBillDTO[]>('/recurring-bills'),
  createRecurringBill: (body: CreateRecurringBillInput) =>
    request<RecurringBillDTO>('/recurring-bills', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateRecurringBill: (
    id: string,
    body: Partial<CreateRecurringBillInput> & { active?: boolean },
  ) =>
    request<RecurringBillDTO>(`/recurring-bills/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteRecurringBill: (id: string) =>
    request<void>(`/recurring-bills/${id}`, { method: 'DELETE' }),
  generateMonthlyBills: (referenceMonth?: string) =>
    request<{ referenceMonth: string; createdCount: number; skippedCount: number }>(
      '/recurring-bills/generate',
      {
        method: 'POST',
        body: JSON.stringify(referenceMonth ? { referenceMonth } : {}),
      },
    ),

  // Expenses
  getSummary: (month: string) =>
    request<MonthlySummaryDTO>(`/expenses/summary?month=${encodeURIComponent(month)}`),
  listExpenses: (month: string) =>
    request<ExpenseDTO[]>(`/expenses?month=${encodeURIComponent(month)}`),
  createExpense: (body: CreateExpenseInput) =>
    request<ExpenseDTO>('/expenses', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateExpense: (
    id: string,
    body: {
      categoryId?: string;
      title?: string;
      amount?: number | null;
      dueDate?: Date;
      status?: ExpenseStatus;
    },
  ) =>
    request<ExpenseDTO>(`/expenses/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  payExpense: (id: string, amount?: number) =>
    request<ExpenseDTO>(`/expenses/${id}/pay`, {
      method: 'PATCH',
      body: JSON.stringify(amount !== undefined ? { amount } : {}),
    }),
  deleteExpense: (id: string) =>
    request<void>(`/expenses/${id}`, { method: 'DELETE' }),

  // Receipts & NFC-e
  parseNfce: (url: string) =>
    request<ParsedNfceDTO>('/receipts/parse-nfce', {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),
  parseNfceHtml: (url: string, html: string) =>
    request<ParsedNfceDTO>('/receipts/parse-html', {
      method: 'POST',
      body: JSON.stringify({ url, html }),
    }),
  createReceipt: (body: CreateReceiptInput) =>
    request<ReceiptDetailDTO>('/receipts', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  listReceipts: () => request<ReceiptListItemDTO[]>('/receipts?limit=50'),
  getReceipt: (id: string) => request<ReceiptDetailDTO>(`/receipts/${id}`),
  deleteReceipt: (id: string) =>
    request<void>(`/receipts/${id}`, { method: 'DELETE' }),

  // Products & Prices
  listProductPrices: (search?: string) =>
    request<ProductPriceItemDTO[]>(
      `/products/prices${search ? `?search=${encodeURIComponent(search)}` : ''}`,
    ),
  getProductPriceDetail: (id: string) =>
    request<ProductPriceDetailDTO>(`/products/${id}/prices`),
  renameProduct: (id: string, canonicalName: string) =>
    request<{ id: string; canonicalName: string }>(`/products/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ canonicalName }),
    }),
};
