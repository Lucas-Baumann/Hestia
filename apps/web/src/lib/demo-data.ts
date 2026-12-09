import type {
  CategoryDTO,
  ExpenseDTO,
  MeResponseDTO,
  MonthlySummaryDTO,
  ProductPriceDetailDTO,
  ProductPriceItemDTO,
  ReceiptDetailDTO,
  ReceiptListItemDTO,
  RecurringBillDTO,
  ShoppingItemDTO,
} from './api';
import { getCurrentMonth, shiftMonth } from './format';

export const DEMO_USER: MeResponseDTO = {
  id: 'demo-user-1',
  name: 'Lucas & Marina',
  email: 'demo@hestia.app',
  createdAt: '2026-01-10T12:00:00.000Z',
  households: [
    {
      id: 'demo-house-1',
      name: 'Nosso Lar',
      inviteCode: 'HST-DEMO26',
      role: 'OWNER',
      joinedAt: '2026-01-10T12:00:00.000Z',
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
    id: 'rb-1',
    categoryId: 'cat-moradia',
    name: 'Aluguel + Condomínio',
    dueDay: 5,
    isVariableAmount: false,
    defaultAmount: '2200.00',
    active: true,
    category: DEMO_CATEGORIES[1],
  },
  {
    id: 'rb-2',
    categoryId: 'cat-contas',
    name: 'Energia Elétrica',
    dueDay: 18,
    isVariableAmount: true,
    defaultAmount: null,
    active: true,
    category: DEMO_CATEGORIES[2],
  },
  {
    id: 'rb-3',
    categoryId: 'cat-contas',
    name: 'Água e Saneamento',
    dueDay: 20,
    isVariableAmount: true,
    defaultAmount: null,
    active: true,
    category: DEMO_CATEGORIES[2],
  },
  {
    id: 'rb-4',
    categoryId: 'cat-internet',
    name: 'Internet Fibra 500Mb',
    dueDay: 15,
    isVariableAmount: false,
    defaultAmount: '129.90',
    active: true,
    category: DEMO_CATEGORIES[3],
  },
];

const byId = Object.fromEntries(DEMO_CATEGORIES.map((c) => [c.id, c]));

function buildExpensesForMonth(month: string): ExpenseDTO[] {
  const current = getCurrentMonth();
  const isCurrent = month === current;
  const [y, m] = month.split('-');
  const seed = Number(m) % 5;

  const mercado1 = 428.9 + seed * 22;
  const mercado2 = 312.4 + seed * 15;
  const energia = 184.5 + seed * 12;
  const agua = 82.3 + seed * 4;

  return [
    {
      id: `exp-aluguel-${month}`,
      categoryId: 'cat-moradia',
      recurringBillId: 'rb-1',
      receiptId: null,
      title: 'Aluguel + Condomínio',
      amount: '2200.00',
      dueDate: `${y}-${m}-05T12:00:00.000Z`,
      paidAt: `${y}-${m}-04T15:00:00.000Z`,
      status: 'PAID',
      category: byId['cat-moradia'],
      createdByUser: { id: 'demo-user-1', name: 'Lucas' },
      paidByUser: { id: 'demo-user-1', name: 'Lucas' },
    },
    {
      id: `exp-mercado-1-${month}`,
      categoryId: 'cat-mercado',
      recurringBillId: null,
      receiptId: `rec-1-${month}`,
      title: 'Supernosso — Compra da Semana',
      amount: mercado1.toFixed(2),
      dueDate: `${y}-${m}-08T18:30:00.000Z`,
      paidAt: `${y}-${m}-08T18:30:00.000Z`,
      status: 'PAID',
      category: byId['cat-mercado'],
      createdByUser: { id: 'demo-user-2', name: 'Marina' },
      paidByUser: { id: 'demo-user-2', name: 'Marina' },
    },
    {
      id: `exp-internet-${month}`,
      categoryId: 'cat-internet',
      recurringBillId: 'rb-2',
      receiptId: null,
      title: 'Internet Fibra 500Mb',
      amount: '119.90',
      dueDate: `${y}-${m}-15T12:00:00.000Z`,
      paidAt: isCurrent ? null : `${y}-${m}-15T11:00:00.000Z`,
      status: isCurrent ? 'PENDING' : 'PAID',
      category: byId['cat-internet'],
      createdByUser: { id: 'demo-user-1', name: 'Lucas' },
      paidByUser: isCurrent ? null : { id: 'demo-user-1', name: 'Lucas' },
    },
    {
      id: `exp-energia-${month}`,
      categoryId: 'cat-contas',
      recurringBillId: 'rb-3',
      receiptId: null,
      title: 'Energia Elétrica (CEMIG)',
      amount: isCurrent ? null : energia.toFixed(2),
      dueDate: `${y}-${m}-18T12:00:00.000Z`,
      paidAt: isCurrent ? null : `${y}-${m}-17T10:00:00.000Z`,
      status: isCurrent ? 'AWAITING_AMOUNT' : 'PAID',
      category: byId['cat-contas'],
      createdByUser: { id: 'demo-user-1', name: 'Lucas' },
      paidByUser: isCurrent ? null : { id: 'demo-user-2', name: 'Marina' },
    },
    {
      id: `exp-agua-${month}`,
      categoryId: 'cat-contas',
      recurringBillId: 'rb-4',
      receiptId: null,
      title: 'Água (COPASA)',
      amount: agua.toFixed(2),
      dueDate: `${y}-${m}-20T12:00:00.000Z`,
      paidAt: isCurrent ? null : `${y}-${m}-19T14:00:00.000Z`,
      status: isCurrent ? 'PENDING' : 'PAID',
      category: byId['cat-contas'],
      createdByUser: { id: 'demo-user-2', name: 'Marina' },
      paidByUser: isCurrent ? null : { id: 'demo-user-2', name: 'Marina' },
    },
    {
      id: `exp-mercado-2-${month}`,
      categoryId: 'cat-mercado',
      recurringBillId: null,
      receiptId: `rec-2-${month}`,
      title: 'Assaí Atacadista — Reposição',
      amount: mercado2.toFixed(2),
      dueDate: `${y}-${m}-22T16:15:00.000Z`,
      paidAt: `${y}-${m}-22T16:15:00.000Z`,
      status: 'PAID',
      category: byId['cat-mercado'],
      createdByUser: { id: 'demo-user-1', name: 'Lucas' },
      paidByUser: { id: 'demo-user-1', name: 'Lucas' },
    },
    {
      id: `exp-transporte-${month}`,
      categoryId: 'cat-transporte',
      recurringBillId: null,
      receiptId: null,
      title: 'Combustível — Posto Ipiranga',
      amount: (210 + seed * 18).toFixed(2),
      dueDate: `${y}-${m}-12T09:00:00.000Z`,
      paidAt: `${y}-${m}-12T09:00:00.000Z`,
      status: 'PAID',
      category: byId['cat-transporte'],
      createdByUser: { id: 'demo-user-1', name: 'Lucas' },
      paidByUser: { id: 'demo-user-1', name: 'Lucas' },
    },
    {
      id: `exp-lazer-${month}`,
      categoryId: 'cat-lazer',
      recurringBillId: null,
      receiptId: null,
      title: 'Jantar + Cinema de Sábado',
      amount: (165 + seed * 14).toFixed(2),
      dueDate: `${y}-${m}-14T21:00:00.000Z`,
      paidAt: `${y}-${m}-14T21:00:00.000Z`,
      status: 'PAID',
      category: byId['cat-lazer'],
      createdByUser: { id: 'demo-user-2', name: 'Marina' },
      paidByUser: { id: 'demo-user-2', name: 'Marina' },
    },
  ];
}

// Mutable demo store so paying/adding/deleting expenses works live during demo!
const demoExpensesCache = new Map<string, ExpenseDTO[]>();

export function getDemoExpenses(month: string): ExpenseDTO[] {
  if (!demoExpensesCache.has(month)) {
    demoExpensesCache.set(month, buildExpensesForMonth(month));
  }
  return demoExpensesCache.get(month)!;
}

export function getDemoSummary(month: string): MonthlySummaryDTO {
  const expenses = getDemoExpenses(month);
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

  for (const e of expenses) {
    const val = e.amount ? Number(e.amount) : 0;
    if (e.status === 'PAID') totalPaid += val;
    else if (e.status === 'PENDING') totalPending += val;
    else if (e.status === 'AWAITING_AMOUNT') awaitingAmountCount += 1;

    const catDef = DEMO_CATEGORIES.find((c) => c.id === e.categoryId);
    const existing = catMap.get(e.categoryId) ?? {
      categoryId: e.categoryId,
      name: catDef?.name ?? e.category.name,
      color: catDef?.color ?? e.category.color,
      icon: catDef?.icon ?? e.category.icon,
      total: 0,
      count: 0,
      monthlyBudget: catDef?.monthlyBudget ?? null,
    };
    existing.total += val;
    existing.count += 1;
    catMap.set(e.categoryId, existing);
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
    totalPaid,
    totalPending,
    totalPlanned: totalPaid + totalPending,
    awaitingAmountCount,
    byCategory: Array.from(catMap.values()).sort((a, b) => b.total - a.total),
    categoryBudgets,
    upcomingBills: expenses.filter((e) => e.status !== 'PAID'),
  };
}

export function getDemoReceipts(): ReceiptListItemDTO[] {
  const cur = getCurrentMonth();
  const prev = shiftMonth(cur, -1);
  return [
    {
      id: 'rec-demo-1',
      purchasedAt: `${cur}-22T16:15:00.000Z`,
      totalAmount: 312.4,
      source: 'NFCE_QR',
      itemsCount: 8,
      createdByUser: { id: 'demo-user-1', name: 'Lucas' },
      store: { id: 'st-assai', name: 'Assaí Atacadista', cnpj: '06.057.223/0001-71' },
    },
    {
      id: 'rec-demo-2',
      purchasedAt: `${cur}-08T18:30:00.000Z`,
      totalAmount: 428.9,
      source: 'NFCE_QR',
      itemsCount: 11,
      createdByUser: { id: 'demo-user-2', name: 'Marina' },
      store: { id: 'st-supernosso', name: 'Supernosso', cnpj: '17.463.456/0001-20' },
    },
    {
      id: 'rec-demo-3',
      purchasedAt: `${prev}-25T11:20:00.000Z`,
      totalAmount: 276.5,
      source: 'NFCE_QR',
      itemsCount: 7,
      createdByUser: { id: 'demo-user-2', name: 'Marina' },
      store: { id: 'st-bh', name: 'Supermercados BH', cnpj: '04.641.376/0001-36' },
    },
    {
      id: 'rec-demo-4',
      purchasedAt: `${prev}-11T17:45:00.000Z`,
      totalAmount: 148.2,
      source: 'MANUAL',
      itemsCount: 4,
      createdByUser: { id: 'demo-user-1', name: 'Lucas' },
      store: { id: 'st-rex', name: 'Supermercado Rex', cnpj: null },
    },
  ];
}

export const DEMO_RECEIPT_DETAILS: Record<string, ReceiptDetailDTO> = {
  'rec-demo-1': {
    id: 'rec-demo-1',
    purchasedAt: `${getCurrentMonth()}-22T16:15:00.000Z`,
    totalAmount: 312.4,
    source: 'NFCE_QR',
    nfceUrl: 'https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/qrcode.xhtml',
    store: { id: 'st-assai', name: 'Assaí Atacadista', cnpj: '06.057.223/0001-71' },
    items: [
      { id: 'i1', productId: 'prod-cafe', canonicalName: 'Café Pilão Tradicional 500g', unit: 'UN', rawName: 'CAFE PILAO TRAD 500G VAC', quantity: 2, unitPrice: 17.9, totalPrice: 35.8 },
      { id: 'i2', productId: 'prod-azeite', canonicalName: 'Azeite Gallo Extra Virgem 500ml', unit: 'UN', rawName: 'AZEITE GALLO EV 500ML', quantity: 1, unitPrice: 36.9, totalPrice: 36.9 },
      { id: 'i3', productId: 'prod-arroz', canonicalName: 'Arroz Prato Fino Tipo 1 5kg', unit: 'UN', rawName: 'ARROZ PRATO FINO 5KG', quantity: 1, unitPrice: 31.5, totalPrice: 31.5 },
      { id: 'i4', productId: 'prod-leite', canonicalName: 'Leite Integral Itambé 1L', unit: 'UN', rawName: 'LEITE UHT INT ITAMBE 1L', quantity: 12, unitPrice: 4.59, totalPrice: 55.08 },
      { id: 'i5', productId: 'prod-coca', canonicalName: 'Coca-Cola Retornável 2L', unit: 'UN', rawName: 'REFRIG COCA COLA RET 2L', quantity: 3, unitPrice: 7.99, totalPrice: 23.97 },
    ],
  },
  'rec-demo-2': {
    id: 'rec-demo-2',
    purchasedAt: `${getCurrentMonth()}-08T18:30:00.000Z`,
    totalAmount: 428.9,
    source: 'NFCE_QR',
    nfceUrl: 'https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/qrcode.xhtml',
    store: { id: 'st-supernosso', name: 'Supernosso', cnpj: '17.463.456/0001-20' },
    items: [
      { id: 'i6', productId: 'prod-cafe', canonicalName: 'Café Pilão Tradicional 500g', unit: 'UN', rawName: 'CAFE PILAO 500G', quantity: 1, unitPrice: 19.5, totalPrice: 19.5 },
      { id: 'i7', productId: 'prod-azeite', canonicalName: 'Azeite Gallo Extra Virgem 500ml', unit: 'UN', rawName: 'AZEITE GALLO EXTRA VIRGEM 500ML', quantity: 1, unitPrice: 42.9, totalPrice: 42.9 },
      { id: 'i8', productId: 'prod-leite', canonicalName: 'Leite Integral Itambé 1L', unit: 'UN', rawName: 'LEITE ITAMBE INT 1L', quantity: 6, unitPrice: 4.99, totalPrice: 29.94 },
    ],
  },
};

export const DEMO_PRODUCTS: ProductPriceDetailDTO[] = [
  {
    id: 'prod-cafe',
    canonicalName: 'Café Pilão Tradicional 500g',
    normalizedKey: 'cafe pilao tradicional 500g',
    unit: 'UN',
    analytics: {
      purchaseCount: 5,
      lastPrice: 17.9,
      lastPurchasedAt: `${getCurrentMonth()}-22T16:15:00.000Z`,
      lastStoreName: 'Assaí Atacadista',
      previousPrice: 19.5,
      variationPercent: -8.2,
      lowestPrice: 17.4,
      lowestPriceStoreName: 'Assaí Atacadista',
      highestPrice: 21.2,
      averagePrice: 19.1,
      cheapestStore: {
        storeId: 'st-assai',
        storeName: 'Assaí Atacadista',
        averagePrice: 17.65,
        lastPrice: 17.9,
        lowestPrice: 17.4,
        purchaseCount: 2,
      },
      storeComparison: [
        { storeId: 'st-assai', storeName: 'Assaí Atacadista', averagePrice: 17.65, lastPrice: 17.9, lowestPrice: 17.4, purchaseCount: 2 },
        { storeId: 'st-bh', storeName: 'Supermercados BH', averagePrice: 18.9, lastPrice: 18.9, lowestPrice: 18.9, purchaseCount: 1 },
        { storeId: 'st-supernosso', storeName: 'Supernosso', averagePrice: 20.35, lastPrice: 19.5, lowestPrice: 19.5, purchaseCount: 2 },
      ],
    },
    history: [
      { receiptId: 'r-h1', purchasedAt: `${shiftMonth(getCurrentMonth(), -4)}-10T12:00:00.000Z`, storeId: 'st-supernosso', storeName: 'Supernosso', rawName: 'CAFE PILAO 500G', quantity: 1, unitPrice: 21.2, totalPrice: 21.2 },
      { receiptId: 'r-h2', purchasedAt: `${shiftMonth(getCurrentMonth(), -3)}-14T12:00:00.000Z`, storeId: 'st-bh', storeName: 'Supermercados BH', rawName: 'CAFE PILAO TRAD 500G', quantity: 2, unitPrice: 18.9, totalPrice: 37.8 },
      { receiptId: 'r-h3', purchasedAt: `${shiftMonth(getCurrentMonth(), -2)}-19T12:00:00.000Z`, storeId: 'st-assai', storeName: 'Assaí Atacadista', rawName: 'CAFE PILAO VAC 500G', quantity: 2, unitPrice: 17.4, totalPrice: 34.8 },
      { receiptId: 'rec-demo-2', purchasedAt: `${getCurrentMonth()}-08T18:30:00.000Z`, storeId: 'st-supernosso', storeName: 'Supernosso', rawName: 'CAFE PILAO 500G', quantity: 1, unitPrice: 19.5, totalPrice: 19.5 },
      { receiptId: 'rec-demo-1', purchasedAt: `${getCurrentMonth()}-22T16:15:00.000Z`, storeId: 'st-assai', storeName: 'Assaí Atacadista', rawName: 'CAFE PILAO TRAD 500G VAC', quantity: 2, unitPrice: 17.9, totalPrice: 35.8 },
    ],
  },
  {
    id: 'prod-azeite',
    canonicalName: 'Azeite Gallo Extra Virgem 500ml',
    normalizedKey: 'azeite gallo extra virgem 500ml',
    unit: 'UN',
    analytics: {
      purchaseCount: 4,
      lastPrice: 42.9,
      lastPurchasedAt: `${getCurrentMonth()}-08T18:30:00.000Z`,
      lastStoreName: 'Supernosso',
      previousPrice: 36.9,
      variationPercent: 16.3,
      lowestPrice: 35.9,
      lowestPriceStoreName: 'Assaí Atacadista',
      highestPrice: 42.9,
      averagePrice: 38.65,
      cheapestStore: {
        storeId: 'st-assai',
        storeName: 'Assaí Atacadista',
        averagePrice: 36.4,
        lastPrice: 36.9,
        lowestPrice: 35.9,
        purchaseCount: 2,
      },
      storeComparison: [
        { storeId: 'st-assai', storeName: 'Assaí Atacadista', averagePrice: 36.4, lastPrice: 36.9, lowestPrice: 35.9, purchaseCount: 2 },
        { storeId: 'st-bh', storeName: 'Supermercados BH', averagePrice: 38.9, lastPrice: 38.9, lowestPrice: 38.9, purchaseCount: 1 },
        { storeId: 'st-supernosso', storeName: 'Supernosso', averagePrice: 42.9, lastPrice: 42.9, lowestPrice: 42.9, purchaseCount: 1 },
      ],
    },
    history: [
      { receiptId: 'r-a1', purchasedAt: `${shiftMonth(getCurrentMonth(), -3)}-09T12:00:00.000Z`, storeId: 'st-assai', storeName: 'Assaí Atacadista', rawName: 'AZEITE GALLO 500ML', quantity: 1, unitPrice: 35.9, totalPrice: 35.9 },
      { receiptId: 'r-a2', purchasedAt: `${shiftMonth(getCurrentMonth(), -2)}-15T12:00:00.000Z`, storeId: 'st-bh', storeName: 'Supermercados BH', rawName: 'AZEITE GALLO EV 500ML', quantity: 1, unitPrice: 38.9, totalPrice: 38.9 },
      { receiptId: 'r-a3', purchasedAt: `${shiftMonth(getCurrentMonth(), -1)}-12T12:00:00.000Z`, storeId: 'st-assai', storeName: 'Assaí Atacadista', rawName: 'AZEITE GALLO EV 500ML', quantity: 1, unitPrice: 36.9, totalPrice: 36.9 },
      { receiptId: 'rec-demo-2', purchasedAt: `${getCurrentMonth()}-08T18:30:00.000Z`, storeId: 'st-supernosso', storeName: 'Supernosso', rawName: 'AZEITE GALLO EXTRA VIRGEM 500ML', quantity: 1, unitPrice: 42.9, totalPrice: 42.9 },
    ],
  },
  {
    id: 'prod-leite',
    canonicalName: 'Leite Integral Itambé 1L',
    normalizedKey: 'leite integral itambe 1l',
    unit: 'UN',
    analytics: {
      purchaseCount: 5,
      lastPrice: 4.59,
      lastPurchasedAt: `${getCurrentMonth()}-22T16:15:00.000Z`,
      lastStoreName: 'Assaí Atacadista',
      previousPrice: 4.99,
      variationPercent: -8.0,
      lowestPrice: 4.49,
      lowestPriceStoreName: 'Supermercados BH',
      highestPrice: 5.29,
      averagePrice: 4.82,
      cheapestStore: {
        storeId: 'st-bh',
        storeName: 'Supermercados BH',
        averagePrice: 4.49,
        lastPrice: 4.49,
        lowestPrice: 4.49,
        purchaseCount: 1,
      },
      storeComparison: [
        { storeId: 'st-bh', storeName: 'Supermercados BH', averagePrice: 4.49, lastPrice: 4.49, lowestPrice: 4.49, purchaseCount: 1 },
        { storeId: 'st-assai', storeName: 'Assaí Atacadista', averagePrice: 4.64, lastPrice: 4.59, lowestPrice: 4.59, purchaseCount: 2 },
        { storeId: 'st-supernosso', storeName: 'Supernosso', averagePrice: 5.14, lastPrice: 4.99, lowestPrice: 4.99, purchaseCount: 2 },
      ],
    },
    history: [
      { receiptId: 'r-l1', purchasedAt: `${shiftMonth(getCurrentMonth(), -3)}-05T12:00:00.000Z`, storeId: 'st-supernosso', storeName: 'Supernosso', rawName: 'LEITE ITAMBE 1L', quantity: 6, unitPrice: 5.29, totalPrice: 31.74 },
      { receiptId: 'r-l2', purchasedAt: `${shiftMonth(getCurrentMonth(), -2)}-11T12:00:00.000Z`, storeId: 'st-bh', storeName: 'Supermercados BH', rawName: 'LEITE UHT ITAMBE 1L', quantity: 12, unitPrice: 4.49, totalPrice: 53.88 },
      { receiptId: 'r-l3', purchasedAt: `${shiftMonth(getCurrentMonth(), -1)}-18T12:00:00.000Z`, storeId: 'st-assai', storeName: 'Assaí Atacadista', rawName: 'LEITE UHT INT ITAMBE 1L', quantity: 12, unitPrice: 4.69, totalPrice: 56.28 },
      { receiptId: 'rec-demo-2', purchasedAt: `${getCurrentMonth()}-08T18:30:00.000Z`, storeId: 'st-supernosso', storeName: 'Supernosso', rawName: 'LEITE ITAMBE INT 1L', quantity: 6, unitPrice: 4.99, totalPrice: 29.94 },
      { receiptId: 'rec-demo-1', purchasedAt: `${getCurrentMonth()}-22T16:15:00.000Z`, storeId: 'st-assai', storeName: 'Assaí Atacadista', rawName: 'LEITE UHT INT ITAMBE 1L', quantity: 12, unitPrice: 4.59, totalPrice: 55.08 },
    ],
  },
  {
    id: 'prod-arroz',
    canonicalName: 'Arroz Prato Fino Tipo 1 5kg',
    normalizedKey: 'arroz prato fino tipo 1 5kg',
    unit: 'UN',
    analytics: {
      purchaseCount: 3,
      lastPrice: 31.5,
      lastPurchasedAt: `${getCurrentMonth()}-22T16:15:00.000Z`,
      lastStoreName: 'Assaí Atacadista',
      previousPrice: 33.9,
      variationPercent: -7.1,
      lowestPrice: 31.5,
      lowestPriceStoreName: 'Assaí Atacadista',
      highestPrice: 34.5,
      averagePrice: 33.3,
      cheapestStore: {
        storeId: 'st-assai',
        storeName: 'Assaí Atacadista',
        averagePrice: 31.5,
        lastPrice: 31.5,
        lowestPrice: 31.5,
        purchaseCount: 1,
      },
      storeComparison: [
        { storeId: 'st-assai', storeName: 'Assaí Atacadista', averagePrice: 31.5, lastPrice: 31.5, lowestPrice: 31.5, purchaseCount: 1 },
        { storeId: 'st-bh', storeName: 'Supermercados BH', averagePrice: 33.9, lastPrice: 33.9, lowestPrice: 33.9, purchaseCount: 1 },
        { storeId: 'st-supernosso', storeName: 'Supernosso', averagePrice: 34.5, lastPrice: 34.5, lowestPrice: 34.5, purchaseCount: 1 },
      ],
    },
    history: [
      { receiptId: 'r-ar1', purchasedAt: `${shiftMonth(getCurrentMonth(), -2)}-10T12:00:00.000Z`, storeId: 'st-supernosso', storeName: 'Supernosso', rawName: 'ARROZ PRATO FINO 5KG', quantity: 1, unitPrice: 34.5, totalPrice: 34.5 },
      { receiptId: 'r-ar2', purchasedAt: `${shiftMonth(getCurrentMonth(), -1)}-16T12:00:00.000Z`, storeId: 'st-bh', storeName: 'Supermercados BH', rawName: 'ARROZ PRATO FINO T1 5KG', quantity: 1, unitPrice: 33.9, totalPrice: 33.9 },
      { receiptId: 'rec-demo-1', purchasedAt: `${getCurrentMonth()}-22T16:15:00.000Z`, storeId: 'st-assai', storeName: 'Assaí Atacadista', rawName: 'ARROZ PRATO FINO 5KG', quantity: 1, unitPrice: 31.5, totalPrice: 31.5 },
    ],
  },
  {
    id: 'prod-coca',
    canonicalName: 'Coca-Cola Retornável 2L',
    normalizedKey: 'coca cola retornavel 2l',
    unit: 'UN',
    analytics: {
      purchaseCount: 3,
      lastPrice: 7.99,
      lastPurchasedAt: `${getCurrentMonth()}-22T16:15:00.000Z`,
      lastStoreName: 'Assaí Atacadista',
      previousPrice: 8.29,
      variationPercent: -3.6,
      lowestPrice: 7.99,
      lowestPriceStoreName: 'Assaí Atacadista',
      highestPrice: 8.8,
      averagePrice: 8.36,
      cheapestStore: {
        storeId: 'st-assai',
        storeName: 'Assaí Atacadista',
        averagePrice: 7.99,
        lastPrice: 7.99,
        lowestPrice: 7.99,
        purchaseCount: 1,
      },
      storeComparison: [
        { storeId: 'st-assai', storeName: 'Assaí Atacadista', averagePrice: 7.99, lastPrice: 7.99, lowestPrice: 7.99, purchaseCount: 1 },
        { storeId: 'st-rex', storeName: 'Supermercado Rex', averagePrice: 8.55, lastPrice: 8.29, lowestPrice: 8.29, purchaseCount: 2 },
      ],
    },
    history: [
      { receiptId: 'r-c1', purchasedAt: `${shiftMonth(getCurrentMonth(), -2)}-20T12:00:00.000Z`, storeId: 'st-rex', storeName: 'Supermercado Rex', rawName: 'COCA RETORNAVEL', quantity: 2, unitPrice: 8.8, totalPrice: 17.6 },
      { receiptId: 'r-c2', purchasedAt: `${shiftMonth(getCurrentMonth(), -1)}-11T12:00:00.000Z`, storeId: 'st-rex', storeName: 'Supermercado Rex', rawName: 'REFRIG COCA COLA RET 2L', quantity: 2, unitPrice: 8.29, totalPrice: 16.58 },
      { receiptId: 'rec-demo-1', purchasedAt: `${getCurrentMonth()}-22T16:15:00.000Z`, storeId: 'st-assai', storeName: 'Assaí Atacadista', rawName: 'REFRIG COCA COLA RET 2L', quantity: 3, unitPrice: 7.99, totalPrice: 23.97 },
    ],
  },
];

export function searchDemoProducts(search?: string): ProductPriceItemDTO[] {
  const q = search?.trim().toLowerCase();
  if (!q) return DEMO_PRODUCTS;
  return DEMO_PRODUCTS.filter(
    (p) => p.canonicalName.toLowerCase().includes(q) || p.normalizedKey.includes(q),
  );
}

export const DEMO_SHOPPING_ITEMS: ShoppingItemDTO[] = [
  {
    id: 'shop-demo-1',
    name: 'Café Pilão 500g',
    quantity: 2,
    unit: 'UN',
    productId: 'prod-cafe',
    estimatedUnitPrice: 17.9,
    estimatedSubtotal: 35.8,
    lastStoreName: 'Assaí Atacadista',
    checked: false,
    checkedAt: null,
    createdAt: new Date().toISOString(),
    addedByUser: { id: 'demo-user-1', name: 'Lucas' },
    checkedByUser: null,
  },
  {
    id: 'shop-demo-2',
    name: 'Leite Integral Itambé 1L',
    quantity: 6,
    unit: 'UN',
    productId: 'prod-leite',
    estimatedUnitPrice: 4.59,
    estimatedSubtotal: 27.54,
    lastStoreName: 'Assaí Atacadista',
    checked: false,
    checkedAt: null,
    createdAt: new Date().toISOString(),
    addedByUser: { id: 'demo-user-2', name: 'Ana' },
    checkedByUser: null,
  },
  {
    id: 'shop-demo-3',
    name: 'Arroz Prato Fino Tipo 1 5kg',
    quantity: 1,
    unit: 'UN',
    productId: 'prod-arroz',
    estimatedUnitPrice: 31.5,
    estimatedSubtotal: 31.5,
    lastStoreName: 'Assaí Atacadista',
    checked: true,
    checkedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    addedByUser: { id: 'demo-user-1', name: 'Lucas' },
    checkedByUser: { id: 'demo-user-2', name: 'Ana' },
  },
];
