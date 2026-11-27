export interface ProductPriceRecord {
  unitPrice: number;
  purchasedAt: Date;
  storeId: string;
  storeName: string;
}

export interface StorePriceSummary {
  storeId: string;
  storeName: string;
  averagePrice: number;
  lastPrice: number;
  lowestPrice: number;
  purchaseCount: number;
}

export interface ProductPriceAnalytics {
  purchaseCount: number;
  lastPrice: number | null;
  lastPurchasedAt: Date | null;
  lastStoreName: string | null;
  previousPrice: number | null;
  variationPercent: number | null;
  lowestPrice: number | null;
  lowestPriceStoreName: string | null;
  lowestPriceAt: Date | null;
  highestPrice: number | null;
  averagePrice: number | null;
  cheapestStore: StorePriceSummary | null;
  storeComparison: StorePriceSummary[];
}

/**
 * Pure domain calculation for product price variation, historical min/max,
 * and cheapest store comparison.
 */
export function computeProductPriceAnalytics(
  records: ProductPriceRecord[],
): ProductPriceAnalytics {
  if (records.length === 0) {
    return {
      purchaseCount: 0,
      lastPrice: null,
      lastPurchasedAt: null,
      lastStoreName: null,
      previousPrice: null,
      variationPercent: null,
      lowestPrice: null,
      lowestPriceStoreName: null,
      lowestPriceAt: null,
      highestPrice: null,
      averagePrice: null,
      cheapestStore: null,
      storeComparison: [],
    };
  }

  const sorted = [...records].sort(
    (a, b) => a.purchasedAt.getTime() - b.purchasedAt.getTime(),
  );

  const last = sorted[sorted.length - 1]!;
  const previous = sorted.length >= 2 ? sorted[sorted.length - 2]! : null;

  const variationPercent =
    previous && previous.unitPrice > 0
      ? Number((((last.unitPrice - previous.unitPrice) / previous.unitPrice) * 100).toFixed(2))
      : null;

  let lowest = sorted[0]!;
  let highestPrice = sorted[0]!.unitPrice;
  let totalSum = 0;

  const storeMap = new Map<
    string,
    {
      storeId: string;
      storeName: string;
      sum: number;
      count: number;
      lowestPrice: number;
      lastPrice: number;
    }
  >();

  for (const rec of sorted) {
    totalSum += rec.unitPrice;
    if (rec.unitPrice < lowest.unitPrice) {
      lowest = rec;
    }
    if (rec.unitPrice > highestPrice) {
      highestPrice = rec.unitPrice;
    }

    const existing = storeMap.get(rec.storeId);
    if (existing) {
      existing.sum += rec.unitPrice;
      existing.count += 1;
      existing.lowestPrice = Math.min(existing.lowestPrice, rec.unitPrice);
      existing.lastPrice = rec.unitPrice;
    } else {
      storeMap.set(rec.storeId, {
        storeId: rec.storeId,
        storeName: rec.storeName,
        sum: rec.unitPrice,
        count: 1,
        lowestPrice: rec.unitPrice,
        lastPrice: rec.unitPrice,
      });
    }
  }

  const storeComparison: StorePriceSummary[] = Array.from(storeMap.values())
    .map((s) => ({
      storeId: s.storeId,
      storeName: s.storeName,
      averagePrice: Number((s.sum / s.count).toFixed(2)),
      lastPrice: Number(s.lastPrice.toFixed(2)),
      lowestPrice: Number(s.lowestPrice.toFixed(2)),
      purchaseCount: s.count,
    }))
    .sort((a, b) => a.averagePrice - b.averagePrice || a.lastPrice - b.lastPrice);

  return {
    purchaseCount: sorted.length,
    lastPrice: Number(last.unitPrice.toFixed(2)),
    lastPurchasedAt: last.purchasedAt,
    lastStoreName: last.storeName,
    previousPrice: previous ? Number(previous.unitPrice.toFixed(2)) : null,
    variationPercent,
    lowestPrice: Number(lowest.unitPrice.toFixed(2)),
    lowestPriceStoreName: lowest.storeName,
    lowestPriceAt: lowest.purchasedAt,
    highestPrice: Number(highestPrice.toFixed(2)),
    averagePrice: Number((totalSum / sorted.length).toFixed(2)),
    cheapestStore: storeComparison[0] ?? null,
    storeComparison,
  };
}
