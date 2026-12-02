import { describe, expect, it } from 'vitest';
import {
  computeHouseholdInflation,
  computeProductPriceAnalytics,
} from '../src/modules/products/price-analytics.service.js';

describe('computeProductPriceAnalytics', () => {
  it('returns null analytics for products with no purchase history', () => {
    const analytics = computeProductPriceAnalytics([]);
    expect(analytics.purchaseCount).toBe(0);
    expect(analytics.lastPrice).toBeNull();
    expect(analytics.variationPercent).toBeNull();
    expect(analytics.cheapestStore).toBeNull();
  });

  it('computes price variation %, historical min/max, and cheapest store accurately', () => {
    const analytics = computeProductPriceAnalytics([
      {
        unitPrice: 20.0,
        purchasedAt: new Date('2026-09-01T12:00:00Z'),
        storeId: 'store-a',
        storeName: 'Mercado Central',
      },
      {
        unitPrice: 16.0,
        purchasedAt: new Date('2026-10-01T12:00:00Z'),
        storeId: 'store-b',
        storeName: 'Atacadão Bairro',
      },
      {
        unitPrice: 18.0,
        purchasedAt: new Date('2026-11-01T12:00:00Z'),
        storeId: 'store-b',
        storeName: 'Atacadão Bairro',
      },
    ]);

    expect(analytics.purchaseCount).toBe(3);
    expect(analytics.lastPrice).toBe(18);
    expect(analytics.previousPrice).toBe(16);
    // (18 - 16) / 16 * 100 = +12.5%
    expect(analytics.variationPercent).toBe(12.5);
    expect(analytics.lowestPrice).toBe(16);
    expect(analytics.lowestPriceStoreName).toBe('Atacadão Bairro');
    expect(analytics.highestPrice).toBe(20);
    expect(analytics.averagePrice).toBe(18);
    expect(analytics.cheapestStore?.storeName).toBe('Atacadão Bairro');
    expect(analytics.cheapestStore?.averagePrice).toBe(17);
    expect(analytics.storeComparison).toHaveLength(2);
  });

  it('computes negative variation when product gets cheaper', () => {
    const analytics = computeProductPriceAnalytics([
      {
        unitPrice: 10.0,
        purchasedAt: new Date('2026-10-01T12:00:00Z'),
        storeId: 'store-a',
        storeName: 'Mercado A',
      },
      {
        unitPrice: 9.0,
        purchasedAt: new Date('2026-11-01T12:00:00Z'),
        storeId: 'store-a',
        storeName: 'Mercado A',
      },
    ]);

    expect(analytics.variationPercent).toBe(-10);
  });
});

describe('computeHouseholdInflation', () => {
  it('calculates basket inflation and top risers/fallers across recurring products', () => {
    const inflation = computeHouseholdInflation([
      {
        id: 'p1',
        canonicalName: 'Azeite 500ml',
        records: [
          { unitPrice: 30, purchasedAt: new Date('2026-09-01Z'), storeId: 's1', storeName: 'A' },
          { unitPrice: 36, purchasedAt: new Date('2026-11-01Z'), storeId: 's1', storeName: 'A' },
        ],
      },
      {
        id: 'p2',
        canonicalName: 'Café 500g',
        records: [
          { unitPrice: 20, purchasedAt: new Date('2026-09-01Z'), storeId: 's1', storeName: 'A' },
          { unitPrice: 18, purchasedAt: new Date('2026-11-01Z'), storeId: 's1', storeName: 'A' },
        ],
      },
      {
        id: 'p3',
        canonicalName: 'Item único (ignorado)',
        records: [
          { unitPrice: 50, purchasedAt: new Date('2026-11-01Z'), storeId: 's1', storeName: 'A' },
        ],
      },
    ]);

    // Baseline = 30 + 20 = 50; Current = 36 + 18 = 54 -> +8%
    expect(inflation.comparedProductsCount).toBe(2);
    expect(inflation.baselineBasketTotal).toBe(50);
    expect(inflation.currentBasketTotal).toBe(54);
    expect(inflation.basketVariationPercent).toBe(8);
    expect(inflation.risingCount).toBe(1);
    expect(inflation.fallingCount).toBe(1);
    expect(inflation.topRisers[0]?.canonicalName).toBe('Azeite 500ml');
    expect(inflation.topFallers[0]?.canonicalName).toBe('Café 500g');
  });
});
