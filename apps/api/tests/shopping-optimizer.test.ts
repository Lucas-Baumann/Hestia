import { describe, expect, it } from 'vitest';
import { computeBestStoreForShoppingList } from '../src/modules/shopping-list/shopping-optimizer.service.js';

describe('computeBestStoreForShoppingList', () => {
  it('picks the cheapest store for the basket and calculates savings vs most expensive', () => {
    const rec = computeBestStoreForShoppingList(
      [
        { productId: 'p-cafe', quantity: 2, fallbackUnitPrice: 18, checked: false },
        { productId: 'p-leite', quantity: 6, fallbackUnitPrice: 5, checked: false },
      ],
      [
        {
          productId: 'p-cafe',
          storeId: 's-assai',
          storeName: 'ASSAI ATACADISTA LTDA',
          unitPrice: 17.5,
          purchasedAt: new Date('2026-11-20Z'),
        },
        {
          productId: 'p-leite',
          storeId: 's-assai',
          storeName: 'ASSAI ATACADISTA LTDA',
          unitPrice: 4.5,
          purchasedAt: new Date('2026-11-20Z'),
        },
        {
          productId: 'p-cafe',
          storeId: 's-super',
          storeName: 'SUPERNOSO COMERCIO LTDA',
          unitPrice: 20.0,
          purchasedAt: new Date('2026-11-22Z'),
        },
        {
          productId: 'p-leite',
          storeId: 's-super',
          storeName: 'SUPERNOSO COMERCIO LTDA',
          unitPrice: 5.0,
          purchasedAt: new Date('2026-11-22Z'),
        },
      ],
    );

    expect(rec).not.toBeNull();
    // Assai: 2*17.5 + 6*4.5 = 35 + 27 = 62
    // Super: 2*20 + 6*5 = 40 + 30 = 70 -> savings = 8
    expect(rec?.bestStore.storeId).toBe('s-assai');
    expect(rec?.bestStore.projectedTotal).toBe(62);
    expect(rec?.savingsVsWorst).toBe(8);
    expect(rec?.ranking).toHaveLength(2);
  });

  it('returns null when fewer than 2 stores have price history', () => {
    const rec = computeBestStoreForShoppingList(
      [{ productId: 'p-cafe', quantity: 1, fallbackUnitPrice: 18, checked: false }],
      [
        {
          productId: 'p-cafe',
          storeId: 's-only',
          storeName: 'Mercado Unico',
          unitPrice: 18,
          purchasedAt: new Date('2026-11-20Z'),
        },
      ],
    );
    expect(rec).toBeNull();
  });

  it('converts g to kg when comparing weighted shopping list items against per-kg store prices', () => {
    const rec = computeBestStoreForShoppingList(
      [
        {
          productId: 'p-presunto',
          quantity: 300,
          unit: 'g',
          priceUnit: 'KG',
          fallbackUnitPrice: 45,
          checked: false,
        },
        {
          productId: 'p-linguica',
          quantity: 2.4,
          unit: 'kg',
          priceUnit: 'KG',
          fallbackUnitPrice: 28,
          checked: false,
        },
      ],
      [
        {
          productId: 'p-presunto',
          storeId: 's-a',
          storeName: 'Mercado A',
          unitPrice: 40,
          purchasedAt: new Date('2026-12-01Z'),
        },
        {
          productId: 'p-linguica',
          storeId: 's-a',
          storeName: 'Mercado A',
          unitPrice: 25,
          purchasedAt: new Date('2026-12-01Z'),
        },
        {
          productId: 'p-presunto',
          storeId: 's-b',
          storeName: 'Mercado B',
          unitPrice: 50,
          purchasedAt: new Date('2026-12-01Z'),
        },
        {
          productId: 'p-linguica',
          storeId: 's-b',
          storeName: 'Mercado B',
          unitPrice: 30,
          purchasedAt: new Date('2026-12-01Z'),
        },
      ],
    );

    // Mercado A: 0.3 * 40 + 2.4 * 25 = 12 + 60 = 72
    // Mercado B: 0.3 * 50 + 2.4 * 30 = 15 + 72 = 87 -> savings = 15
    expect(rec?.bestStore.storeId).toBe('s-a');
    expect(rec?.bestStore.projectedTotal).toBe(72);
    expect(rec?.savingsVsWorst).toBe(15);
  });
});
