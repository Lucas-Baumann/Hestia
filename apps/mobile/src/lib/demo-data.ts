import type {
  CategoryDTO,
  ExpenseDTO,
  MeResponseDTO,
  MonthlySummaryDTO,
  ProductPriceDetailDTO,
  ReceiptDetailDTO,
  ReceiptListItemDTO,
  RecurringBillDTO,
  ShoppingItemDTO,
} from './api';

export const DEMO_ME: MeResponseDTO = {
  id: 'demo-user-1',
  name: 'Lucas',
  email: 'demo@hestia.app',
  createdAt: '2026-06-01T12:00:00.000Z',
  households: [
    {
      id: 'demo-house-1',
      name: 'Nosso Lar',
      inviteCode: 'HST-DEMO26',
      role: 'OWNER',
      joinedAt: '2026-06-01T12:00:00.000Z',
    },
  ],
};

export const DEMO_CATEGORIES: CategoryDTO[] = [
  { id: 'cat-mercado', name: 'Mercado', color: '#DC2626', icon: 'shopping-cart', monthlyBudget: 1200 },
  { id: 'cat-moradia', name: 'Moradia', color: '#2563EB', icon: 'home', monthlyBudget: null },
  { id: 'cat-contas', name: 'Contas', color: '#F59E0B', icon: 'zap', monthlyBudget: 450 },
  { id: 'cat-internet', name: 'Internet & TV', color: '#8B5CF6', icon: 'wifi', monthlyBudget: null },
  { id: 'cat-transporte', name: 'Transporte', color: '#06B6D4', icon: 'car', monthlyBudget: 400 },
  { id: 'cat-lazer', name: 'Lazer', color: '#10B981', icon: 'sparkles', monthlyBudget: 350 },
];

export const DEMO_RECURRING_BILLS: RecurringBillDTO[] = [
  {
    id: 'rec-bill-1',
    categoryId: 'cat-moradia',
    name: 'Aluguel',
    dueDay: 10,
    isVariableAmount: false,
    defaultAmount: '1850.00',
    active: true,
    category: DEMO_CATEGORIES[1]!,
  },
  {
    id: 'rec-bill-2',
    categoryId: 'cat-internet',
    name: 'Internet Fibra 500Mb',
    dueDay: 15,
    isVariableAmount: false,
    defaultAmount: '119.90',
    active: true,
    category: DEMO_CATEGORIES[3]!,
  },
  {
    id: 'rec-bill-3',
    categoryId: 'cat-contas',
    name: 'Energia Elétrica',
    dueDay: 22,
    isVariableAmount: true,
    defaultAmount: null,
    active: true,
    category: DEMO_CATEGORIES[2]!,
  },
  {
    id: 'rec-bill-4',
    categoryId: 'cat-contas',
    name: 'Água e Saneamento',
    dueDay: 25,
    isVariableAmount: true,
    defaultAmount: null,
    active: true,
    category: DEMO_CATEGORIES[2]!,
  },
];

const demoExpensesByMonth = new Map<string, ExpenseDTO[]>();

export function getDemoExpenses(month: string): ExpenseDTO[] {
  const cached = demoExpensesByMonth.get(month);
  if (cached) return cached;

  const [y, m] = month.split('-').map(Number);
  const year = y ?? 2026;
  const monthIdx = (m ?? 12) - 1;
  const isoDay = (day: number) => new Date(Date.UTC(year, monthIdx, day, 12, 0, 0)).toISOString();

  const items: ExpenseDTO[] = [
    {
      id: `exp-${month}-1`,
      categoryId: 'cat-moradia',
      recurringBillId: 'rec-bill-1',
      receiptId: null,
      title: 'Aluguel',
      amount: '1850.00',
      dueDate: isoDay(10),
      paidAt: isoDay(9),
      status: 'PAID',
      category: DEMO_CATEGORIES[1]!,
      createdByUser: { id: 'demo-user-1', name: 'Lucas' },
      paidByUser: { id: 'demo-user-1', name: 'Lucas' },
    },
    {
      id: `exp-${month}-2`,
      categoryId: 'cat-mercado',
      recurringBillId: null,
      receiptId: 'rec-demo-1',
      title: 'Mercado — Assaí Atacadista',
      amount: '482.40',
      dueDate: isoDay(12),
      paidAt: isoDay(12),
      status: 'PAID',
      category: DEMO_CATEGORIES[0]!,
      createdByUser: { id: 'demo-user-2', name: 'Ana' },
      paidByUser: { id: 'demo-user-2', name: 'Ana' },
    },
    {
      id: `exp-${month}-3`,
      categoryId: 'cat-internet',
      recurringBillId: 'rec-bill-2',
      receiptId: null,
      title: 'Internet Fibra 500Mb',
      amount: '119.90',
      dueDate: isoDay(15),
      paidAt: null,
      status: 'PENDING',
      category: DEMO_CATEGORIES[3]!,
      createdByUser: { id: 'demo-user-1', name: 'Lucas' },
      paidByUser: null,
    },
    {
      id: `exp-${month}-4`,
      categoryId: 'cat-contas',
      recurringBillId: 'rec-bill-3',
      receiptId: null,
      title: 'Energia Elétrica',
      amount: null,
      dueDate: isoDay(22),
      paidAt: null,
      status: 'AWAITING_AMOUNT',
      category: DEMO_CATEGORIES[2]!,
      createdByUser: { id: 'demo-user-1', name: 'Lucas' },
      paidByUser: null,
    },
    {
      id: `exp-${month}-5`,
      categoryId: 'cat-mercado',
      recurringBillId: null,
      receiptId: 'rec-demo-2',
      title: 'Mercado — BH',
      amount: '295.90',
      dueDate: isoDay(18),
      paidAt: isoDay(18),
      status: 'PAID',
      category: DEMO_CATEGORIES[0]!,
      createdByUser: { id: 'demo-user-1', name: 'Lucas' },
      paidByUser: { id: 'demo-user-1', name: 'Lucas' },
    },
  ];

  demoExpensesByMonth.set(month, items);
  return items;
}

export function getDemoSummary(month: string): MonthlySummaryDTO {
  const list = getDemoExpenses(month);
  let totalPaid = 0;
  let totalPending = 0;
  let awaitingAmountCount = 0;

  const catMap = new Map<
    string,
    {
      categoryId: string;
      name: string;
      color: string;
      icon: string;
      total: number;
      count: number;
      monthlyBudget: number | null;
    }
  >();

  for (const exp of list) {
    const val = exp.amount ? Number(exp.amount) : 0;
    if (exp.status === 'PAID') totalPaid += val;
    else if (exp.status === 'PENDING') totalPending += val;
    else awaitingAmountCount += 1;

    const catDef = DEMO_CATEGORIES.find((c) => c.id === exp.categoryId);
    const existing = catMap.get(exp.categoryId);
    if (existing) {
      existing.total = Number((existing.total + val).toFixed(2));
      existing.count += 1;
    } else {
      catMap.set(exp.categoryId, {
        categoryId: exp.category.id,
        name: catDef?.name ?? exp.category.name,
        color: catDef?.color ?? exp.category.color,
        icon: catDef?.icon ?? exp.category.icon,
        total: Number(val.toFixed(2)),
        count: 1,
        monthlyBudget: catDef?.monthlyBudget ?? null,
      });
    }
  }

  const categoryBudgets = DEMO_CATEGORIES.filter(
    (c) => typeof c.monthlyBudget === 'number' && c.monthlyBudget > 0,
  )
    .map((c) => {
      const budget = c.monthlyBudget!;
      const spent = Number((catMap.get(c.id)?.total ?? 0).toFixed(2));
      return {
        categoryId: c.id,
        name: c.name,
        color: c.color,
        icon: c.icon,
        spent,
        budget,
        percentUsed: Number(((spent / budget) * 100).toFixed(1)),
      };
    })
    .sort((a, b) => b.percentUsed - a.percentUsed);

  return {
    month,
    totalPaid: Number(totalPaid.toFixed(2)),
    totalPending: Number(totalPending.toFixed(2)),
    totalPlanned: Number((totalPaid + totalPending).toFixed(2)),
    awaitingAmountCount,
    byCategory: Array.from(catMap.values()).sort((a, b) => b.total - a.total),
    categoryBudgets,
    upcomingBills: list.filter((e) => e.status !== 'PAID').slice(0, 5),
  };
}

export const DEMO_RECEIPTS: ReceiptListItemDTO[] = [
  {
    id: 'rec-demo-1',
    purchasedAt: '2026-12-12T18:30:00.000Z',
    totalAmount: 482.4,
    source: 'NFCE_QR',
    itemsCount: 5,
    createdByUser: { id: 'demo-user-2', name: 'Ana' },
    store: { id: 'store-assai', name: 'Assaí Atacadista', cnpj: '06.057.223/0001-71' },
  },
  {
    id: 'rec-demo-2',
    purchasedAt: '2026-12-05T11:15:00.000Z',
    totalAmount: 295.9,
    source: 'NFCE_QR',
    itemsCount: 3,
    createdByUser: { id: 'demo-user-1', name: 'Lucas' },
    store: { id: 'store-bh', name: 'Supermercados BH', cnpj: '04.641.376/0001-36' },
  },
];

export const DEMO_RECEIPT_DETAILS: Record<string, ReceiptDetailDTO> = {
  'rec-demo-1': {
    id: 'rec-demo-1',
    purchasedAt: '2026-12-12T18:30:00.000Z',
    totalAmount: 482.4,
    source: 'NFCE_QR',
    nfceUrl: null,
    store: { id: 'store-assai', name: 'Assaí Atacadista', cnpj: '06.057.223/0001-71' },
    items: [
      {
        id: 'ri-1',
        productId: 'prod-cafe',
        canonicalName: 'Café Pilão 500g',
        unit: 'g',
        rawName: 'CAFE PILAO TRAD 500G',
        quantity: 2,
        unitPrice: 17.9,
        totalPrice: 35.8,
      },
      {
        id: 'ri-2',
        productId: 'prod-azeite',
        canonicalName: 'Azeite Gallo Extra Virgem 500ml',
        unit: 'ml',
        rawName: 'AZEITE GALLO EV 500ML',
        quantity: 1,
        unitPrice: 38.9,
        totalPrice: 38.9,
      },
      {
        id: 'ri-3',
        productId: 'prod-leite',
        canonicalName: 'Leite Integral Itambé 1L',
        unit: 'l',
        rawName: 'LEIT INT ITAMBE TP 1L',
        quantity: 12,
        unitPrice: 4.59,
        totalPrice: 55.08,
      },
      {
        id: 'ri-4',
        productId: 'prod-arroz',
        canonicalName: 'Arroz Prato Fino 5kg',
        unit: 'kg',
        rawName: 'ARR PRATO FINO T1 5KG',
        quantity: 2,
        unitPrice: 31.5,
        totalPrice: 63.0,
      },
    ],
  },
  'rec-demo-2': {
    id: 'rec-demo-2',
    purchasedAt: '2026-12-05T11:15:00.000Z',
    totalAmount: 295.9,
    source: 'NFCE_QR',
    nfceUrl: null,
    store: { id: 'store-bh', name: 'Supermercados BH', cnpj: '04.641.376/0001-36' },
    items: [
      {
        id: 'ri-5',
        productId: 'prod-cafe',
        canonicalName: 'Café Pilão 500g',
        unit: 'g',
        rawName: 'CAF PILAO 500G VAC',
        quantity: 2,
        unitPrice: 19.5,
        totalPrice: 39.0,
      },
      {
        id: 'ri-6',
        productId: 'prod-leite',
        canonicalName: 'Leite Integral Itambé 1L',
        unit: 'l',
        rawName: 'LEITE ITAMBE 1LT',
        quantity: 6,
        unitPrice: 4.99,
        totalPrice: 29.94,
      },
    ],
  },
};

export const DEMO_PRODUCTS: ProductPriceDetailDTO[] = [
  {
    id: 'prod-cafe',
    canonicalName: 'Café Pilão 500g',
    normalizedKey: 'cafe pilao 500g',
    unit: 'g',
    analytics: {
      purchaseCount: 5,
      lastPrice: 17.9,
      lastPurchasedAt: '2026-12-12T18:30:00.000Z',
      lastStoreName: 'Assaí Atacadista',
      previousPrice: 19.5,
      variationPercent: -8.2,
      lowestPrice: 17.4,
      lowestPriceStoreName: 'Assaí Atacadista',
      highestPrice: 21.4,
      averagePrice: 19.1,
      cheapestStore: {
        storeId: 'store-assai',
        storeName: 'Assaí Atacadista',
        averagePrice: 17.65,
        lastPrice: 17.9,
        lowestPrice: 17.4,
        purchaseCount: 3,
      },
      storeComparison: [
        {
          storeId: 'store-assai',
          storeName: 'Assaí Atacadista',
          averagePrice: 17.65,
          lastPrice: 17.9,
          lowestPrice: 17.4,
          purchaseCount: 3,
        },
        {
          storeId: 'store-bh',
          storeName: 'Supermercados BH',
          averagePrice: 19.5,
          lastPrice: 19.5,
          lowestPrice: 19.5,
          purchaseCount: 2,
        },
      ],
    },
    history: [
      {
        receiptId: 'rec-demo-1',
        purchasedAt: '2026-12-12T18:30:00.000Z',
        storeId: 'store-assai',
        storeName: 'Assaí Atacadista',
        rawName: 'CAFE PILAO TRAD 500G',
        quantity: 2,
        unitPrice: 17.9,
        totalPrice: 35.8,
      },
      {
        receiptId: 'rec-demo-2',
        purchasedAt: '2026-12-05T11:15:00.000Z',
        storeId: 'store-bh',
        storeName: 'Supermercados BH',
        rawName: 'CAF PILAO 500G VAC',
        quantity: 2,
        unitPrice: 19.5,
        totalPrice: 39.0,
      },
    ],
  },
  {
    id: 'prod-azeite',
    canonicalName: 'Azeite Gallo Extra Virgem 500ml',
    normalizedKey: 'azeite gallo extra virgem 500ml',
    unit: 'ml',
    analytics: {
      purchaseCount: 4,
      lastPrice: 42.9,
      lastPurchasedAt: '2026-12-10T15:00:00.000Z',
      lastStoreName: 'Supernosso',
      previousPrice: 36.9,
      variationPercent: 16.3,
      lowestPrice: 35.9,
      lowestPriceStoreName: 'Assaí Atacadista',
      highestPrice: 42.9,
      averagePrice: 38.8,
      cheapestStore: {
        storeId: 'store-assai',
        storeName: 'Assaí Atacadista',
        averagePrice: 36.4,
        lastPrice: 36.9,
        lowestPrice: 35.9,
        purchaseCount: 2,
      },
      storeComparison: [
        {
          storeId: 'store-assai',
          storeName: 'Assaí Atacadista',
          averagePrice: 36.4,
          lastPrice: 36.9,
          lowestPrice: 35.9,
          purchaseCount: 2,
        },
        {
          storeId: 'store-supernosso',
          storeName: 'Supernosso',
          averagePrice: 41.2,
          lastPrice: 42.9,
          lowestPrice: 39.5,
          purchaseCount: 2,
        },
      ],
    },
    history: [
      {
        receiptId: 'rec-demo-1',
        purchasedAt: '2026-12-10T15:00:00.000Z',
        storeId: 'store-supernosso',
        storeName: 'Supernosso',
        rawName: 'AZEITE GALLO EV 500ML',
        quantity: 1,
        unitPrice: 42.9,
        totalPrice: 42.9,
      },
    ],
  },
  {
    id: 'prod-leite',
    canonicalName: 'Leite Integral Itambé 1L',
    normalizedKey: 'leite integral itambe 1l',
    unit: 'l',
    analytics: {
      purchaseCount: 5,
      lastPrice: 4.59,
      lastPurchasedAt: '2026-12-12T18:30:00.000Z',
      lastStoreName: 'Assaí Atacadista',
      previousPrice: 4.99,
      variationPercent: -8.0,
      lowestPrice: 4.49,
      lowestPriceStoreName: 'Supermercados BH',
      highestPrice: 5.19,
      averagePrice: 4.78,
      cheapestStore: {
        storeId: 'store-bh',
        storeName: 'Supermercados BH',
        averagePrice: 4.55,
        lastPrice: 4.59,
        lowestPrice: 4.49,
        purchaseCount: 3,
      },
      storeComparison: [
        {
          storeId: 'store-bh',
          storeName: 'Supermercados BH',
          averagePrice: 4.55,
          lastPrice: 4.59,
          lowestPrice: 4.49,
          purchaseCount: 3,
        },
        {
          storeId: 'store-assai',
          storeName: 'Assaí Atacadista',
          averagePrice: 4.79,
          lastPrice: 4.59,
          lowestPrice: 4.59,
          purchaseCount: 2,
        },
      ],
    },
    history: [
      {
        receiptId: 'rec-demo-1',
        purchasedAt: '2026-12-12T18:30:00.000Z',
        storeId: 'store-assai',
        storeName: 'Assaí Atacadista',
        rawName: 'LEIT INT ITAMBE TP 1L',
        quantity: 12,
        unitPrice: 4.59,
        totalPrice: 55.08,
      },
    ],
  },
  {
    id: 'prod-arroz',
    canonicalName: 'Arroz Prato Fino 5kg',
    normalizedKey: 'arroz prato fino 5kg',
    unit: 'kg',
    analytics: {
      purchaseCount: 3,
      lastPrice: 31.5,
      lastPurchasedAt: '2026-12-12T18:30:00.000Z',
      lastStoreName: 'Assaí Atacadista',
      previousPrice: 33.9,
      variationPercent: -7.1,
      lowestPrice: 31.5,
      lowestPriceStoreName: 'Assaí Atacadista',
      highestPrice: 34.5,
      averagePrice: 32.9,
      cheapestStore: {
        storeId: 'store-assai',
        storeName: 'Assaí Atacadista',
        averagePrice: 31.5,
        lastPrice: 31.5,
        lowestPrice: 31.5,
        purchaseCount: 2,
      },
      storeComparison: [
        {
          storeId: 'store-assai',
          storeName: 'Assaí Atacadista',
          averagePrice: 31.5,
          lastPrice: 31.5,
          lowestPrice: 31.5,
          purchaseCount: 2,
        },
      ],
    },
    history: [
      {
        receiptId: 'rec-demo-1',
        purchasedAt: '2026-12-12T18:30:00.000Z',
        storeId: 'store-assai',
        storeName: 'Assaí Atacadista',
        rawName: 'ARR PRATO FINO T1 5KG',
        quantity: 2,
        unitPrice: 31.5,
        totalPrice: 63.0,
      },
    ],
  },
];

export const DEMO_SHOPPING_ITEMS: ShoppingItemDTO[] = [
  {
    id: 'shop-demo-1',
    name: 'Café Pilão 500g',
    quantity: 2,
    unit: 'un',
    productId: 'prod-cafe',
    estimatedUnitPrice: 17.9,
    estimatedSubtotal: 35.8,
    lastStoreName: 'Assaí Atacadista',
    checked: false,
    checkedAt: null,
    createdAt: '2026-12-02T09:10:00.000Z',
    addedByUser: { id: 'demo-user', name: 'Lucas' },
    checkedByUser: null,
  },
  {
    id: 'shop-demo-2',
    name: 'Leite Integral Itambé 1L',
    quantity: 6,
    unit: 'L',
    productId: 'prod-leite',
    estimatedUnitPrice: 5.49,
    estimatedSubtotal: 32.94,
    lastStoreName: 'Supermercados BH',
    checked: false,
    checkedAt: null,
    createdAt: '2026-12-02T09:15:00.000Z',
    addedByUser: { id: 'demo-partner', name: 'Ana' },
    checkedByUser: null,
  },
  {
    id: 'shop-demo-3',
    name: 'Arroz Prato Fino 5kg',
    quantity: 1,
    unit: 'kg',
    productId: 'prod-arroz',
    estimatedUnitPrice: 31.5,
    estimatedSubtotal: 31.5,
    lastStoreName: 'Assaí Atacadista',
    checked: true,
    checkedAt: '2026-12-02T09:40:00.000Z',
    createdAt: '2026-12-02T08:50:00.000Z',
    addedByUser: { id: 'demo-user', name: 'Lucas' },
    checkedByUser: { id: 'demo-partner', name: 'Ana' },
  },
];
