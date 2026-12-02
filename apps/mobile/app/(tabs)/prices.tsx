import React, { useCallback, useState } from 'react';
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
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { formatShortStoreName } from '@hestia/shared';
import { api, type HouseholdInflationDTO, type ProductPriceItemDTO } from '../../src/lib/api';
import { formatBRL } from '../../src/lib/format';
import { useResponsiveLayout } from '../../src/hooks/useResponsiveLayout';
import { useTheme } from '../../src/theme/ThemeContext';

export default function PricesScreen() {
  const { colors } = useTheme();
  const { contentContainer } = useResponsiveLayout();
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [products, setProducts] = useState<ProductPriceItemDTO[]>([]);
  const [inflation, setInflation] = useState<HouseholdInflationDTO | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadProducts = useCallback(async (query?: string) => {
    setRefreshing(true);
    try {
      const [data, inf] = await Promise.all([
        api.listProductPrices(query),
        api.getHouseholdInflation().catch(() => null),
      ]);
      setProducts(data);
      if (inf) setInflation(inf);
    } catch (err) {
      Alert.alert('Erro', err instanceof Error ? err.message : 'Falha ao carregar preços');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadProducts(search.trim() || undefined);
    }, [loadProducts, search]),
  );

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.header, contentContainer]}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Preços & Mercados</Text>
        <View style={[styles.searchBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Buscar produto (ex.: café, leite)..."
            placeholderTextColor={colors.textSecondary}
            style={{ flex: 1, color: colors.textPrimary, fontSize: 14 }}
          />
          {search ? (
            <Pressable onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.list, contentContainer]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadProducts(search.trim() || undefined)}
            tintColor={colors.primary}
          />
        }
      >
        {inflation && inflation.comparedProductsCount > 0 ? (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>
                  Inflação da Casa ({inflation.comparedProductsCount} itens recorrentes)
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: 11, marginTop: 2 }}>
                  Cesta: {formatBRL(inflation.baselineBasketTotal)} →{' '}
                  {formatBRL(inflation.currentBasketTotal)}
                </Text>
              </View>
              <View
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 10,
                  backgroundColor:
                    (inflation.basketVariationPercent ?? 0) > 0
                      ? `${colors.priceUp}18`
                      : `${colors.priceDown}18`,
                }}
              >
                <Text
                  style={{
                    color:
                      (inflation.basketVariationPercent ?? 0) > 0
                        ? colors.priceUp
                        : colors.priceDown,
                    fontSize: 16,
                    fontWeight: '800',
                  }}
                >
                  {(inflation.basketVariationPercent ?? 0) > 0 ? '▲ +' : '▼ '}
                  {(inflation.basketVariationPercent ?? 0).toFixed(1)}%
                </Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
              <Text style={{ color: colors.priceUp, fontSize: 12, fontWeight: '600' }}>
                ▲ {inflation.risingCount} subiram
              </Text>
              <Text style={{ color: colors.priceDown, fontSize: 12, fontWeight: '600' }}>
                ▼ {inflation.fallingCount} caíram
              </Text>
              {inflation.topRisers[0] ? (
                <Text style={{ color: colors.textSecondary, fontSize: 11 }}>
                  · Alta: {inflation.topRisers[0].canonicalName} (+
                  {inflation.topRisers[0].variationPercent.toFixed(1)}%)
                </Text>
              ) : null}
            </View>
          </View>
        ) : null}

        {products.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="pricetag-outline" size={34} color={colors.textSecondary} />
            <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 15 }}>
              Sem histórico de preços ainda
            </Text>
            <Text style={{ color: colors.textSecondary, textAlign: 'center', fontSize: 13 }}>
              Conforme você registra compras, o Hestia compara automaticamente a variação de preços e indica o mercado mais barato.
            </Text>
          </View>
        ) : (
          products.map((prod) => {
            const { analytics } = prod;
            const variation = analytics.variationPercent;
            const isUp = variation !== null && variation > 0;
            const isDown = variation !== null && variation < 0;
            const varColor = isDown
              ? colors.priceDown
              : isUp
                ? colors.priceUp
                : colors.textSecondary;

            return (
              <Pressable
                key={prod.id}
                onPress={() => router.push(`/product/${prod.id}`)}
                style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <View style={styles.cardTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.prodName, { color: colors.textPrimary }]}>
                      {prod.canonicalName}
                    </Text>
                    <Text style={{ color: colors.textSecondary, fontSize: 12 }} numberOfLines={1}>
                      {analytics.purchaseCount} compra{analytics.purchaseCount === 1 ? '' : 's'} · Último:{' '}
                      {analytics.lastStoreName ? formatShortStoreName(analytics.lastStoreName) : '-'}
                    </Text>
                  </View>

                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Text style={[styles.price, { color: colors.textPrimary }]}>
                      {analytics.lastPrice !== null ? formatBRL(analytics.lastPrice) : '-'}
                    </Text>
                    {variation !== null ? (
                      <View style={[styles.varPill, { backgroundColor: `${varColor}22` }]}>
                        <Text style={{ color: varColor, fontSize: 11, fontWeight: '700' }}>
                          {isUp ? `▲ +${variation}%` : isDown ? `▼ ${variation}%` : '0%'}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>

                <View style={[styles.metaRow, { borderTopColor: colors.border }]}>
                  <Text style={{ color: colors.textSecondary, fontSize: 12, flexShrink: 0 }}>
                    Menor:{' '}
                    <Text style={{ color: colors.priceDown, fontWeight: '700' }}>
                      {analytics.lowestPrice !== null ? formatBRL(analytics.lowestPrice) : '-'}
                    </Text>
                  </Text>
                  {analytics.cheapestStore ? (
                    <Text
                      style={{ color: colors.textSecondary, fontSize: 12, flex: 1, textAlign: 'right' }}
                      numberOfLines={1}
                      ellipsizeMode="tail"
                    >
                      Mais barato:{' '}
                      <Text style={{ color: colors.textPrimary, fontWeight: '700' }}>
                        {formatShortStoreName(analytics.cheapestStore.storeName)}
                      </Text>
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { padding: 16, gap: 12 },
  title: { fontSize: 22, fontWeight: '800' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  list: { paddingHorizontal: 16, gap: 12, paddingBottom: 32 },
  emptyCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  prodName: { fontSize: 15, fontWeight: '700' },
  price: { fontSize: 16, fontWeight: '800' },
  varPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    borderTopWidth: 1,
    paddingTop: 10,
  },
});
