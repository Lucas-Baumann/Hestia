import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  computeShoppingItemSubtotal,
  getMeasureDimension,
  normalizeMeasureUnit,
  SHOPPING_UNITS,
  type ShoppingUnit,
} from '@hestia/shared';
import { useAuth } from '../../src/contexts/AuthContext';
import { ValueComparatorModal } from '../../src/components/ValueComparatorModal';
import {
  api,
  ApiError,
  type ProductPriceItemDTO,
  type ShoppingItemDTO,
  type ShoppingStoreRecommendationDTO,
} from '../../src/lib/api';
import { formatBRL } from '../../src/lib/format';
import {
  computeShoppingSummary,
  enqueueOfflineOp,
  flushOfflineShoppingOps,
  loadCachedShoppingList,
  loadPendingOps,
  saveCachedShoppingList,
} from '../../src/lib/shopping-offline';
import { useResponsiveLayout } from '../../src/hooks/useResponsiveLayout';
import { useTheme } from '../../src/theme/ThemeContext';

export default function ShoppingListScreen() {
  const { activeHousehold, user, isDemo } = useAuth();
  const { colors } = useTheme();
  const { contentContainer } = useResponsiveLayout();

  const householdId = activeHousehold?.id ?? 'default';

  const [items, setItems] = useState<ShoppingItemDTO[]>([]);
  const [storeRec, setStoreRec] = useState<ShoppingStoreRecommendationDTO | null>(null);
  const [products, setProducts] = useState<ProductPriceItemDTO[]>([]);
  const [newName, setNewName] = useState('');
  const [newQtyText, setNewQtyText] = useState('1');
  const [newUnit, setNewUnit] = useState<ShoppingUnit>('un');
  const [showComparator, setShowComparator] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const syncingRef = useRef(false);

  const summary = useMemo(() => computeShoppingSummary(items), [items]);

  const uncheckedItems = useMemo(() => items.filter((i) => !i.checked), [items]);
  const checkedItems = useMemo(() => items.filter((i) => i.checked), [items]);

  const suggestions = useMemo(() => {
    const q = newName.trim().toLowerCase();
    if (q.length < 2) return [];
    return products
      .filter((p) => p.canonicalName.toLowerCase().includes(q))
      .slice(0, 5);
  }, [newName, products]);

  const syncWithServer = useCallback(
    async (silent = false) => {
      if (syncingRef.current) return;
      syncingRef.current = true;
      if (!silent) setRefreshing(true);

      try {
        if (!isDemo) {
          const flushed = await flushOfflineShoppingOps(householdId);
          const remainingOps = await loadPendingOps(householdId);
          setPendingCount(remainingOps.length);
          if (!flushed) {
            setOffline(true);
            return;
          }
        }

        const res = await api.listShoppingItems();
        setItems(res.items);
        setStoreRec(res.storeRecommendation ?? null);
        setOffline(false);
        setPendingCount(0);
        if (!isDemo) {
          await saveCachedShoppingList(householdId, res.items);
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 0) {
          setOffline(true);
          const cached = await loadCachedShoppingList(householdId);
          if (cached.length > 0) {
            setItems(cached);
          }
          const ops = await loadPendingOps(householdId);
          setPendingCount(ops.length);
        } else if (!silent) {
          Alert.alert('Erro', err instanceof Error ? err.message : 'Falha ao sincronizar lista');
        }
      } finally {
        syncingRef.current = false;
        if (!silent) setRefreshing(false);
      }
    },
    [householdId, isDemo],
  );

  // Hydrate cache immediately for instant offline open + load product history for suggestions
  useEffect(() => {
    void (async () => {
      if (!isDemo) {
        const [cached, ops] = await Promise.all([
          loadCachedShoppingList(householdId),
          loadPendingOps(householdId),
        ]);
        if (cached.length > 0) setItems(cached);
        setPendingCount(ops.length);
      }
      try {
        const prodList = await api.listProductPrices();
        setProducts(prodList);
      } catch {
        // offline or empty history
      }
    })();
  }, [householdId, isDemo]);

  // Sync on focus + lightweight 5-second polling for simultaneous partner updates
  useFocusEffect(
    useCallback(() => {
      void syncWithServer(false);
      const timer = setInterval(() => {
        void syncWithServer(true);
      }, 5000);
      return () => clearInterval(timer);
    }, [syncWithServer]),
  );

  async function handleAddItem(override?: {
    name: string;
    productId?: string | null;
    unit?: string | null;
    estimatedUnitPrice?: number | null;
    lastStoreName?: string | null;
  }) {
    const cleanName = (override?.name ?? newName).trim();
    if (!cleanName) return;

    const parsedQty = Number(newQtyText.replace(',', '.').trim());
    const qty = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 1;
    const suggestedUnit = override ? normalizeMeasureUnit(override.unit) : null;
    const compatibleWithChoice =
      suggestedUnit !== null &&
      getMeasureDimension(newUnit) === getMeasureDimension(suggestedUnit);
    const chosenUnit = override
      ? compatibleWithChoice
        ? newUnit
        : suggestedUnit ?? newUnit
      : newUnit;
    const priceUnit = override?.unit ?? null;
    const tempId = `offline-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const unitPrice = override?.estimatedUnitPrice ?? null;

    const optimistic: ShoppingItemDTO = {
      id: tempId,
      name: cleanName,
      quantity: qty,
      unit: chosenUnit,
      priceUnit,
      productId: override?.productId ?? null,
      estimatedUnitPrice: unitPrice,
      estimatedSubtotal: computeShoppingItemSubtotal(qty, chosenUnit, unitPrice, priceUnit),
      lastStoreName: override?.lastStoreName ?? null,
      checked: false,
      checkedAt: null,
      createdAt: new Date().toISOString(),
      addedByUser: user ? { id: user.id, name: user.name } : null,
      checkedByUser: null,
    };

    const nextItems = [optimistic, ...items];
    setItems(nextItems);
    setNewName('');
    setNewQtyText('1');
    setNewUnit('un');

    if (!isDemo) {
      await saveCachedShoppingList(householdId, nextItems);
    }

    try {
      const created = await api.addShoppingItem({
        name: cleanName,
        quantity: qty,
        unit: chosenUnit,
        productId: override?.productId ?? null,
        estimatedUnitPrice: unitPrice,
      });
      setOffline(false);
      setItems((prev) => {
        const replaced = prev.map((it) => (it.id === tempId ? created : it));
        if (!isDemo) void saveCachedShoppingList(householdId, replaced);
        return replaced;
      });
    } catch (err) {
      if (!isDemo && err instanceof ApiError && err.status === 0) {
        setOffline(true);
        const count = await enqueueOfflineOp(householdId, {
          type: 'add',
          tempId,
          name: cleanName,
          quantity: qty,
          unit: chosenUnit,
          productId: override?.productId ?? null,
          estimatedUnitPrice: unitPrice,
        });
        setPendingCount(count);
      } else {
        Alert.alert('Erro', err instanceof Error ? err.message : 'Erro ao adicionar item');
        setItems((prev) => prev.filter((it) => it.id !== tempId));
      }
    }
  }

  async function handleToggle(item: ShoppingItemDTO) {
    const nextChecked = !item.checked;
    const nextItems = items.map((it) =>
      it.id === item.id
        ? {
            ...it,
            checked: nextChecked,
            checkedAt: nextChecked ? new Date().toISOString() : null,
            checkedByUser: nextChecked && user ? { id: user.id, name: user.name } : null,
          }
        : it,
    );
    setItems(nextItems);
    if (!isDemo) {
      await saveCachedShoppingList(householdId, nextItems);
    }

    if (item.id.startsWith('offline-')) {
      const count = await enqueueOfflineOp(householdId, {
        type: 'toggle',
        id: item.id,
        checked: nextChecked,
      });
      setPendingCount(count);
      return;
    }

    try {
      await api.updateShoppingItem(item.id, { checked: nextChecked });
      setOffline(false);
    } catch (err) {
      if (!isDemo && err instanceof ApiError && err.status === 0) {
        setOffline(true);
        const count = await enqueueOfflineOp(householdId, {
          type: 'toggle',
          id: item.id,
          checked: nextChecked,
        });
        setPendingCount(count);
      }
    }
  }

  async function handleDelete(item: ShoppingItemDTO) {
    const nextItems = items.filter((it) => it.id !== item.id);
    setItems(nextItems);
    if (!isDemo) {
      await saveCachedShoppingList(householdId, nextItems);
    }

    if (item.id.startsWith('offline-')) {
      const count = await enqueueOfflineOp(householdId, {
        type: 'delete',
        id: item.id,
      });
      setPendingCount(count);
      return;
    }

    try {
      await api.deleteShoppingItem(item.id);
      setOffline(false);
    } catch (err) {
      if (!isDemo && err instanceof ApiError && err.status === 0) {
        setOffline(true);
        const count = await enqueueOfflineOp(householdId, {
          type: 'delete',
          id: item.id,
        });
        setPendingCount(count);
      }
    }
  }

  function confirmClearChecked() {
    if (checkedItems.length === 0) return;
    Alert.alert(
      'Limpar itens pegos',
      `Remover os ${checkedItems.length} itens já marcados como pegos?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Limpar',
          style: 'destructive',
          onPress: async () => {
            const nextItems = items.filter((it) => !it.checked);
            setItems(nextItems);
            if (!isDemo) {
              await saveCachedShoppingList(householdId, nextItems);
            }
            try {
              await api.clearCheckedShoppingItems();
              setOffline(false);
            } catch (err) {
              if (!isDemo && err instanceof ApiError && err.status === 0) {
                setOffline(true);
                const count = await enqueueOfflineOp(householdId, { type: 'clear_checked' });
                setPendingCount(count);
              }
            }
          },
        },
      ],
    );
  }

  function renderItemRow(item: ShoppingItemDTO) {
    return (
      <View
        key={item.id}
        style={[
          styles.itemCard,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            opacity: item.checked ? 0.65 : 1,
          },
        ]}
      >
        <Pressable onPress={() => void handleToggle(item)} style={styles.checkArea}>
          <Ionicons
            name={item.checked ? 'checkbox' : 'square-outline'}
            size={24}
            color={item.checked ? colors.priceDown : colors.textSecondary}
          />
          <View style={{ flex: 1, gap: 2 }}>
            <Text
              style={[
                styles.itemName,
                {
                  color: colors.textPrimary,
                  textDecorationLine: item.checked ? 'line-through' : 'none',
                },
              ]}
            >
              {item.name}
            </Text>

            <View style={styles.metaRow}>
              <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                Qtd: {item.quantity}
                {item.unit ? ` ${item.unit}` : ''}
              </Text>
              {item.lastStoreName ? (
                <Text style={{ color: colors.textSecondary, fontSize: 11 }}>
                  · Último: {item.lastStoreName}
                </Text>
              ) : null}
            </View>

            <Text style={{ color: colors.textSecondary, fontSize: 11 }}>
              {item.checked && item.checkedByUser
                ? `Pego por ${item.checkedByUser.name}`
                : item.addedByUser
                  ? `Adicionado por ${item.addedByUser.name}`
                  : 'Lista da casa'}
            </Text>
          </View>
        </Pressable>

        <View style={styles.rightCol}>
          {item.estimatedSubtotal !== null ? (
            <Text style={[styles.priceText, { color: colors.textPrimary }]}>
              {formatBRL(item.estimatedSubtotal)}
            </Text>
          ) : (
            <Text style={{ color: colors.textSecondary, fontSize: 11 }}>Sem preço</Text>
          )}
          <Pressable onPress={() => void handleDelete(item)} style={styles.deleteBtn}>
            <Ionicons name="trash-outline" size={16} color={colors.textSecondary} />
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[styles.content, contentContainer]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void syncWithServer(false)}
            tintColor={colors.primary}
          />
        }
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.screenTitle, { color: colors.textPrimary }]}>
              Lista de Compras
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
              Compartilhada com {activeHousehold?.name ?? 'sua casa'} · Funciona offline
            </Text>
          </View>

          <Pressable
            onPress={() => void syncWithServer(false)}
            style={[
              styles.statusPill,
              {
                borderColor: offline ? colors.warning : `${colors.priceDown}55`,
                backgroundColor: offline ? `${colors.warning}18` : `${colors.priceDown}15`,
              },
            ]}
          >
            <Ionicons
              name={offline ? 'cloud-offline-outline' : 'cloud-done-outline'}
              size={14}
              color={offline ? colors.warning : colors.priceDown}
            />
            <Text
              style={{
                color: offline ? colors.warning : colors.priceDown,
                fontSize: 11,
                fontWeight: '700',
              }}
            >
              {offline
                ? pendingCount > 0
                  ? `Offline (${pendingCount})`
                  : 'Offline'
                : 'Sincronizado'}
            </Text>
          </Pressable>
        </View>

        {/* Cart Estimate Summary Card */}
        <View
          style={[
            styles.summaryCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.summaryTop}>
            <View>
              <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                Estimativa do Carrinho
              </Text>
              <Text style={[styles.totalValue, { color: colors.textPrimary }]}>
                {formatBRL(summary.estimatedTotal)}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ color: colors.priceDown, fontSize: 12, fontWeight: '700' }}>
                Pegos: {summary.checkedCount}/{summary.totalItems}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                No carrinho: {formatBRL(summary.checkedTotal)}
              </Text>
            </View>
          </View>

          <View style={[styles.progressTrack, { backgroundColor: colors.background }]}>
            <View
              style={[
                styles.progressFill,
                {
                  backgroundColor: colors.priceDown,
                  width:
                    summary.totalItems > 0
                      ? `${Math.round((summary.checkedCount / summary.totalItems) * 100)}%`
                      : '0%',
                },
              ]}
            />
          </View>
        </View>

        {/* Best Store Recommendation */}
        {storeRec ? (
          <View
            style={[
              styles.summaryCard,
              {
                backgroundColor: `${colors.priceDown}12`,
                borderColor: `${colors.priceDown}55`,
              },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.priceDown, fontSize: 11, fontWeight: '700' }}>
                  PROVÁVEL MELHOR MERCADO PARA ESTA LISTA
                </Text>
                <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '800', marginTop: 2 }}>
                  {storeRec.bestStore.storeName} · {formatBRL(storeRec.bestStore.projectedTotal)}
                </Text>
              </View>
              {storeRec.savingsVsWorst > 0 ? (
                <View
                  style={{
                    backgroundColor: `${colors.priceDown}22`,
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 999,
                  }}
                >
                  <Text style={{ color: colors.priceDown, fontSize: 11, fontWeight: '700' }}>
                    -{formatBRL(storeRec.savingsVsWorst)}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {storeRec.ranking.map((opt, idx) => (
                <View
                  key={opt.storeId}
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: idx === 0 ? `${colors.priceDown}66` : colors.border,
                    backgroundColor: colors.surface,
                  }}
                >
                  <Text style={{ color: colors.textPrimary, fontSize: 11, fontWeight: idx === 0 ? '700' : '500' }}>
                    {idx + 1}º {opt.storeName}: {formatBRL(opt.projectedTotal)} ({opt.matchedItemsCount}/{opt.totalItemsEvaluated})
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {/* Quick Add Bar */}
        <View
          style={[
            styles.addCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.addRow}>
            <TextInput
              value={newName}
              onChangeText={setNewName}
              placeholder="Adicionar (ex.: Presunto, Linguiça)"
              placeholderTextColor={colors.textSecondary}
              returnKeyType="done"
              onSubmitEditing={() => void handleAddItem()}
              style={[
                styles.addInput,
                {
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                },
              ]}
            />
            <TextInput
              value={newQtyText}
              onChangeText={setNewQtyText}
              keyboardType="decimal-pad"
              placeholder="1"
              placeholderTextColor={colors.textSecondary}
              style={[
                styles.qtyInput,
                {
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                },
              ]}
            />
            <Pressable
              onPress={() => void handleAddItem()}
              disabled={!newName.trim()}
              style={[
                styles.addBtn,
                {
                  backgroundColor: colors.primary,
                  opacity: newName.trim() ? 1 : 0.5,
                },
              ]}
            >
              <Ionicons name="add" size={22} color="#FFFFFF" />
            </Pressable>
          </View>

          <View style={styles.unitBar}>
            <View style={styles.unitChipsRow}>
              {SHOPPING_UNITS.map((u) => {
                const active = newUnit === u;
                return (
                  <Pressable
                    key={u}
                    onPress={() => setNewUnit(u)}
                    style={[
                      styles.unitChip,
                      {
                        borderColor: active ? colors.primary : colors.border,
                        backgroundColor: active ? `${colors.primary}20` : colors.background,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? colors.primary : colors.textSecondary,
                        fontSize: 12,
                        fontWeight: '700',
                      }}
                    >
                      {u}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              onPress={() => setShowComparator(true)}
              style={[
                styles.compareBtn,
                { borderColor: `${colors.primary}66`, backgroundColor: `${colors.primary}12` },
              ]}
            >
              <Ionicons name="scale-outline" size={14} color={colors.primary} />
              <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>
                Comparar kg/L
              </Text>
            </Pressable>
          </View>

          {suggestions.length > 0 ? (
            <View style={styles.suggestionsWrap}>
              <Text style={{ color: colors.textSecondary, fontSize: 11 }}>
                Do seu histórico de notas (toque para adicionar com preço estimado):
              </Text>
              <View style={styles.chipWrap}>
                {suggestions.map((prod) => (
                  <Pressable
                    key={prod.id}
                    onPress={() =>
                      void handleAddItem({
                        name: prod.canonicalName,
                        productId: prod.id,
                        unit: prod.unit,
                        estimatedUnitPrice: prod.analytics.lastPrice,
                        lastStoreName: prod.analytics.lastStoreName,
                      })
                    }
                    style={[
                      styles.suggestionChip,
                      {
                        backgroundColor: colors.background,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <Text style={{ color: colors.textPrimary, fontSize: 12, fontWeight: '600' }}>
                      {prod.canonicalName}
                    </Text>
                    {prod.analytics.lastPrice !== null ? (
                      <Text style={{ color: colors.priceDown, fontSize: 11, fontWeight: '700' }}>
                        {formatBRL(prod.analytics.lastPrice)}
                      </Text>
                    ) : null}
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
        </View>

        {/* Unchecked Items */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            A Pegar ({uncheckedItems.length})
          </Text>
          {uncheckedItems.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Ionicons name="cart-outline" size={28} color={colors.textSecondary} />
              <Text style={{ color: colors.textSecondary, textAlign: 'center', fontSize: 13 }}>
                {checkedItems.length > 0
                  ? 'Tudo pego no carrinho! Você pode limpar os itens concluídos abaixo.'
                  : 'Sua lista está vazia. Adicione itens acima — todos da casa verão automaticamente.'}
              </Text>
            </View>
          ) : (
            uncheckedItems.map(renderItemRow)
          )}
        </View>

        {/* Checked Items */}
        {checkedItems.length > 0 ? (
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
                Pegos no Carrinho ({checkedItems.length})
              </Text>
              <Pressable onPress={confirmClearChecked}>
                <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>
                  Limpar pegos
                </Text>
              </Pressable>
            </View>
            {checkedItems.map(renderItemRow)}
          </View>
        ) : null}
      </ScrollView>

      <ValueComparatorModal
        visible={showComparator}
        onClose={() => setShowComparator(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: {
    padding: 16,
    paddingBottom: 40,
    gap: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  screenTitle: { fontSize: 22, fontWeight: '800' },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  summaryCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  summaryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalValue: { fontSize: 24, fontWeight: '800', marginTop: 2 },
  progressTrack: {
    height: 7,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  addCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  qtyInput: {
    width: 66,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  unitBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  unitChipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  unitChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  compareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  addBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestionsWrap: { gap: 6 },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  suggestionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  section: { gap: 10 },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  emptyCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  checkArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  itemName: { fontSize: 15, fontWeight: '700' },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rightCol: {
    alignItems: 'flex-end',
    gap: 6,
  },
  priceText: { fontSize: 14, fontWeight: '800' },
  deleteBtn: { padding: 4 },
});
