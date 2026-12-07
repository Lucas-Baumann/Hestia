import AsyncStorage from '@react-native-async-storage/async-storage';
import { computeShoppingItemSubtotal } from '@hestia/shared';
import { api, type ShoppingItemDTO, type ShoppingListSummaryDTO } from './api';

export type OfflineShoppingOp =
  | {
      type: 'add';
      tempId: string;
      name: string;
      quantity: number;
      unit: string | null;
      productId: string | null;
      estimatedUnitPrice: number | null;
    }
  | {
      type: 'toggle';
      id: string;
      checked: boolean;
    }
  | {
      type: 'delete';
      id: string;
    }
  | {
      type: 'clear_checked';
    };

function cacheKey(householdId: string): string {
  return `@hestia/shopping_cache_${householdId}`;
}

function queueKey(householdId: string): string {
  return `@hestia/shopping_queue_${householdId}`;
}

export function computeShoppingSummary(items: ShoppingItemDTO[]): ShoppingListSummaryDTO {
  let estimatedTotal = 0;
  let checkedTotal = 0;
  let remainingTotal = 0;
  let checkedCount = 0;

  for (const item of items) {
    const sub =
      item.estimatedSubtotal ??
      computeShoppingItemSubtotal(
        item.quantity,
        item.unit,
        item.estimatedUnitPrice,
        item.priceUnit,
      ) ??
      0;
    estimatedTotal += sub;
    if (item.checked) {
      checkedCount += 1;
      checkedTotal += sub;
    } else {
      remainingTotal += sub;
    }
  }

  return {
    totalItems: items.length,
    checkedCount,
    remainingCount: items.length - checkedCount,
    estimatedTotal: Number(estimatedTotal.toFixed(2)),
    checkedTotal: Number(checkedTotal.toFixed(2)),
    remainingTotal: Number(remainingTotal.toFixed(2)),
  };
}

export async function loadCachedShoppingList(householdId: string): Promise<ShoppingItemDTO[]> {
  try {
    const raw = await AsyncStorage.getItem(cacheKey(householdId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ShoppingItemDTO[]) : [];
  } catch {
    return [];
  }
}

export async function saveCachedShoppingList(
  householdId: string,
  items: ShoppingItemDTO[],
): Promise<void> {
  try {
    await AsyncStorage.setItem(cacheKey(householdId), JSON.stringify(items));
  } catch {
    // ignore storage write failures
  }
}

export async function loadPendingOps(householdId: string): Promise<OfflineShoppingOp[]> {
  try {
    const raw = await AsyncStorage.getItem(queueKey(householdId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineShoppingOp[]) : [];
  } catch {
    return [];
  }
}

export async function savePendingOps(
  householdId: string,
  ops: OfflineShoppingOp[],
): Promise<void> {
  try {
    await AsyncStorage.setItem(queueKey(householdId), JSON.stringify(ops));
  } catch {
    // ignore storage write failures
  }
}

export async function enqueueOfflineOp(
  householdId: string,
  op: OfflineShoppingOp,
): Promise<number> {
  const ops = await loadPendingOps(householdId);
  ops.push(op);
  await savePendingOps(householdId, ops);
  return ops.length;
}

/**
 * Replays queued offline shopping-list operations in order once connectivity returns.
 * Maps temporary offline item IDs to server-assigned UUIDs so adding + checking an item offline syncs cleanly.
 */
export async function flushOfflineShoppingOps(householdId: string): Promise<boolean> {
  const ops = await loadPendingOps(householdId);
  if (ops.length === 0) return true;

  const tempIdMap = new Map<string, string>();
  const remaining: OfflineShoppingOp[] = [];

  for (let i = 0; i < ops.length; i += 1) {
    const op = ops[i]!;
    try {
      if (op.type === 'add') {
        const created = await api.addShoppingItem({
          name: op.name,
          quantity: op.quantity,
          unit: op.unit,
          productId: op.productId,
          estimatedUnitPrice: op.estimatedUnitPrice,
        });
        tempIdMap.set(op.tempId, created.id);
      } else if (op.type === 'toggle') {
        const realId = tempIdMap.get(op.id) ?? op.id;
        if (!realId.startsWith('offline-')) {
          await api.updateShoppingItem(realId, { checked: op.checked }).catch(() => {});
        }
      } else if (op.type === 'delete') {
        const realId = tempIdMap.get(op.id) ?? op.id;
        if (!realId.startsWith('offline-')) {
          await api.deleteShoppingItem(realId).catch(() => {});
        }
      } else if (op.type === 'clear_checked') {
        await api.clearCheckedShoppingItems();
      }
    } catch {
      // Network still down — keep this op and all subsequent ops queued
      remaining.push(...ops.slice(i));
      await savePendingOps(householdId, remaining);
      return false;
    }
  }

  await savePendingOps(householdId, []);
  return true;
}
