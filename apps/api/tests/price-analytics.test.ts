import { describe, expect, it } from 'vitest';
import { computeProductPriceAnalytics } from '../src/modules/products/price-analytics.service.js';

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
