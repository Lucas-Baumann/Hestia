import { convertQuantityBetweenUnits, formatShortStoreName } from '@hestia/shared';

export interface OptimizerShoppingItem {
  productId: string | null;
  quantity: number;
  unit?: string | null;
  priceUnit?: string | null;
  fallbackUnitPrice: number | null;
  checked: boolean;
}

export interface OptimizerPriceRecord {
  productId: string;
  storeId: string;
  storeName: string;
  unitPrice: number;
  purchasedAt: Date;
}

export interface StoreBasketOption {
  storeId: string;
  storeName: string;
  matchedItemsCount: number;
  totalItemsEvaluated: number;
  projectedTotal: number;
}

export interface ShoppingStoreRecommendation {
  bestStore: StoreBasketOption;
  savingsVsWorst: number;
  ranking: StoreBasketOption[];
}

/**
 * Evaluates which store offers the lowest projected total for the current shopping list,
 * using each store's latest recorded unit price for matched products (and falling back
 * to the item's estimated unit price for unmatched items so totals stay comparable).
 * Returns null if fewer than 2 stores have price data for the list.
 */
export function computeBestStoreForShoppingList(
  items: OptimizerShoppingItem[],
  records: OptimizerPriceRecord[],
): ShoppingStoreRecommendation | null {
  const activeItems = items.some((i) => !i.checked)
    ? items.filter((i) => !i.checked)
    : items;

  const comparableItems = activeItems.filter((i) => i.productId !== null);
  if (comparableItems.length === 0 || records.length === 0) {
    return null;
  }

  // Latest price per (storeId, productId)
  const storeInfo = new Map<string, string>();
  const latestByStoreProduct = new Map<
    string,
    { unitPrice: number; purchasedAt: number }
  >();

  for (const rec of records) {
    storeInfo.set(rec.storeId, formatShortStoreName(rec.storeName));
    const key = `${rec.storeId}::${rec.productId}`;
    const ts = rec.purchasedAt.getTime();
    const prev = latestByStoreProduct.get(key);
    if (!prev || ts >= prev.purchasedAt) {
      latestByStoreProduct.set(key, { unitPrice: rec.unitPrice, purchasedAt: ts });
    }
  }

  const options: StoreBasketOption[] = [];

  for (const [storeId, storeName] of storeInfo.entries()) {
    let matchedItemsCount = 0;
    let projectedTotal = 0;

    for (const item of comparableItems) {
      const effectiveQty = convertQuantityBetweenUnits(
        item.quantity,
        item.unit,
        item.priceUnit ?? item.unit,
      );
      const key = `${storeId}::${item.productId}`;
      const storePrice = latestByStoreProduct.get(key);
      if (storePrice) {
        matchedItemsCount += 1;
        projectedTotal += storePrice.unitPrice * effectiveQty;
      } else if (item.fallbackUnitPrice !== null) {
        projectedTotal += item.fallbackUnitPrice * effectiveQty;
      }
    }

    if (matchedItemsCount > 0) {
      options.push({
        storeId,
        storeName,
        matchedItemsCount,
        totalItemsEvaluated: comparableItems.length,
        projectedTotal: Number(projectedTotal.toFixed(2)),
      });
    }
  }

  if (options.length < 2) {
    return null;
  }

  options.sort(
    (a, b) =>
      a.projectedTotal - b.projectedTotal || b.matchedItemsCount - a.matchedItemsCount,
  );

  const bestStore = options[0]!;
  const worstStore = options[options.length - 1]!;
  const savingsVsWorst = Number(
    Math.max(0, worstStore.projectedTotal - bestStore.projectedTotal).toFixed(2),
  );

  return {
    bestStore,
    savingsVsWorst,
    ranking: options.slice(0, 4),
  };
}
