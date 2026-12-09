import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { formatShortStoreName } from '@hestia/shared';
import {
  api,
  type ProductPriceDetailDTO,
  type ProductPriceItemDTO,
} from '../../src/lib/api';
import { formatBRL, formatDateBR } from '../../src/lib/format';
import { useTheme } from '../../src/theme/ThemeContext';

export default function ProductPriceDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const [detail, setDetail] = useState<ProductPriceDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [newName, setNewName] = useState('');
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeCandidates, setMergeCandidates] = useState<ProductPriceItemDTO[]>([]);
  const [mergeQuery, setMergeQuery] = useState('');
  const [merging, setMerging] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    try {
      const data = await api.getProductPriceDetail(id);
      setDetail(data);
      setNewName(data.canonicalName);
    } catch (err) {
      Alert.alert('Erro', err instanceof Error ? err.message : 'Falha ao carregar produto');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  async function handleRename() {
    if (!detail || newName.trim().length < 2) return;
    try {
      await api.renameProduct(detail.id, newName.trim());
      setEditing(false);
      void loadDetail();
    } catch (err) {
      Alert.alert('Erro', err instanceof Error ? err.message : 'Falha ao renomear');
    }
  }

  async function openMergeModal() {
    if (!detail) return;
    setMergeQuery('');
    setMergeOpen(true);
    try {
      const list = await api.listProductPrices();
      setMergeCandidates(list.filter((p) => p.id !== detail.id));
    } catch (err) {
      Alert.alert('Erro', err instanceof Error ? err.message : 'Não foi possível listar produtos.');
    }
  }

  function confirmMergeProduct(source: ProductPriceItemDTO) {
    if (!detail) return;
    Alert.alert(
      'Mesclar produto duplicado',
      `Deseja unir "${source.canonicalName}" dentro de "${detail.canonicalName}"? O histórico e apelidos serão somados e o item duplicado será removido.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Mesclar',
          onPress: async () => {
            setMerging(true);
            try {
              const res = await api.mergeProducts(source.id, detail.id);
              setMergeOpen(false);
              await loadDetail();
              Alert.alert(
                'Produtos unificados',
                `${res.movedItemsCount} registro(s) movido(s) para "${res.targetProduct.canonicalName}".`,
              );
            } catch (err) {
              Alert.alert(
                'Erro ao mesclar',
                err instanceof Error ? err.message : 'Tente novamente.',
              );
            } finally {
              setMerging(false);
            }
          },
        },
      ],
    );
  }

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!detail) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.textSecondary }}>Produto não encontrado.</Text>
      </View>
    );
  }

  const { analytics } = detail;
  const variation = analytics.variationPercent;
  const varColor =
    variation !== null && variation < 0
      ? colors.priceDown
      : variation !== null && variation > 0
        ? colors.priceUp
        : colors.textSecondary;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
    >
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {editing ? (
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <TextInput
              value={newName}
              onChangeText={setNewName}
              style={[
                styles.input,
                { flex: 1, backgroundColor: colors.background, borderColor: colors.border, color: colors.textPrimary },
              ]}
            />
            <Pressable
              onPress={handleRename}
              style={[styles.saveBtn, { backgroundColor: colors.primary }]}
            >
              <Text style={{ color: '#FFF', fontWeight: '700' }}>Salvar</Text>
            </Pressable>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <Text style={[styles.prodTitle, { color: colors.textPrimary }]}>
              {detail.canonicalName}
            </Text>
            <Pressable
              onPress={() => void openMergeModal()}
              style={{ padding: 6 }}
              accessibilityLabel="Mesclar produto duplicado"
            >
              <Ionicons name="git-merge-outline" size={19} color={colors.primary} />
            </Pressable>
            <Pressable onPress={() => setEditing(true)} style={{ padding: 6 }}>
              <Ionicons name="pencil-outline" size={18} color={colors.textSecondary} />
            </Pressable>
          </View>
        )}

        <View style={styles.statsGrid}>
          <View style={[styles.statBox, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <Text style={{ color: colors.textSecondary, fontSize: 11 }}>Último pago</Text>
            <Text style={[styles.statVal, { color: colors.textPrimary }]}>
              {analytics.lastPrice !== null ? formatBRL(analytics.lastPrice) : '-'}
            </Text>
          </View>
          <View style={[styles.statBox, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <Text style={{ color: colors.textSecondary, fontSize: 11 }}>Menor histórico</Text>
            <Text style={[styles.statVal, { color: colors.priceDown }]}>
              {analytics.lowestPrice !== null ? formatBRL(analytics.lowestPrice) : '-'}
            </Text>
          </View>
          <View style={[styles.statBox, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <Text style={{ color: colors.textSecondary, fontSize: 11 }}>Variação</Text>
            <Text style={[styles.statVal, { color: varColor }]}>
              {variation !== null ? `${variation > 0 ? '+' : ''}${variation}%` : '—'}
            </Text>
          </View>
        </View>
      </View>

      {/* Store comparison */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
          Comparativo de Mercados
        </Text>
        {analytics.storeComparison.map((store, idx) => (
          <View
            key={store.storeId}
            style={[styles.row, idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.textPrimary, fontWeight: '700' }} numberOfLines={1}>
                {idx === 0 ? '★ ' : ''}
                {formatShortStoreName(store.storeName)}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                {store.purchaseCount} compra(s) · Menor: {formatBRL(store.lowestPrice)}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ color: idx === 0 ? colors.priceDown : colors.textPrimary, fontWeight: '800' }}>
                {formatBRL(store.averagePrice)}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 11 }}>média</Text>
            </View>
          </View>
        ))}
      </View>

      {/* Chronological history */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Histórico de Compras</Text>
        {detail.history.map((h, idx) => (
          <View
            key={`${h.receiptId}-${idx}`}
            style={[styles.row, idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.textPrimary, fontWeight: '600' }} numberOfLines={1}>
                {formatShortStoreName(h.storeName)}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                {formatDateBR(h.purchasedAt)} · Qtd {h.quantity}
              </Text>
            </View>
            <Text style={{ color: colors.textPrimary, fontWeight: '800' }}>
              {formatBRL(h.unitPrice)}
            </Text>
          </View>
        ))}
      </View>

      <Modal visible={mergeOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={[styles.sectionTitle, { color: colors.textPrimary, flex: 1 }]}>
                Mesclar duplicado em "{detail.canonicalName}"
              </Text>
              <Pressable onPress={() => setMergeOpen(false)} style={{ padding: 4 }}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </Pressable>
            </View>
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
              Selecione o produto duplicado que deve ser unido a este item:
            </Text>
            <TextInput
              value={mergeQuery}
              onChangeText={setMergeQuery}
              placeholder="Buscar produto duplicado..."
              placeholderTextColor={colors.textSecondary}
              style={[
                styles.input,
                { backgroundColor: colors.background, borderColor: colors.border, color: colors.textPrimary },
              ]}
            />
            <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ gap: 8 }}>
              {mergeCandidates
                .filter((c) =>
                  mergeQuery.trim()
                    ? c.canonicalName.toLowerCase().includes(mergeQuery.trim().toLowerCase())
                    : true,
                )
                .map((c) => (
                  <Pressable
                    key={c.id}
                    disabled={merging}
                    onPress={() => confirmMergeProduct(c)}
                    style={[
                      styles.mergeRow,
                      { backgroundColor: colors.background, borderColor: colors.border },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.textPrimary, fontWeight: '600' }} numberOfLines={1}>
                        {c.canonicalName}
                      </Text>
                      <Text style={{ color: colors.textSecondary, fontSize: 11 }}>
                        {c.analytics.purchaseCount} compra(s) · Último {formatBRL(c.analytics.lastPrice)}
                      </Text>
                    </View>
                    <Ionicons name="git-merge-outline" size={18} color={colors.primary} />
                  </Pressable>
                ))}
              {mergeCandidates.length === 0 ? (
                <Text style={{ color: colors.textSecondary, fontSize: 12, textAlign: 'center', paddingVertical: 20 }}>
                  Nenhum outro produto disponível para mesclar.
                </Text>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  card: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 12 },
  prodTitle: { fontSize: 20, fontWeight: '800', flex: 1 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, fontSize: 15 },
  saveBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10 },
  statsGrid: { flexDirection: 'row', gap: 8 },
  statBox: { flex: 1, borderRadius: 12, borderWidth: 1, padding: 10, gap: 4 },
  statVal: { fontSize: 15, fontWeight: '800' },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 12 },
  mergeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
});
