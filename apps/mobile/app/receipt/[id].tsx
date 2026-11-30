import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api, type ReceiptDetailDTO } from '../../src/lib/api';
import { formatBRL, formatDateBR } from '../../src/lib/format';
import { useTheme } from '../../src/theme/ThemeContext';

export default function ReceiptDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const router = useRouter();
  const [receipt, setReceipt] = useState<ReceiptDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        const data = await api.getReceipt(id);
        setReceipt(data);
      } catch (err) {
        Alert.alert('Erro', err instanceof Error ? err.message : 'Falha ao carregar compra');
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!receipt) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.textSecondary }}>Compra não encontrada.</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
    >
      <View style={[styles.headerCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.storeName, { color: colors.textPrimary }]}>{receipt.store.name}</Text>
        <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
          {formatDateBR(receipt.purchasedAt)} · {receipt.items.length} itens
        </Text>
        <Text style={[styles.total, { color: colors.primary }]}>
          {formatBRL(receipt.totalAmount)}
        </Text>
      </View>

      <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
        Itens da Compra (toque para ver histórico de preço)
      </Text>

      {receipt.items.map((item) => (
        <Pressable
          key={item.id}
          onPress={() => router.push(`/product/${item.productId}`)}
          style={[styles.itemCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 15 }}>
              {item.canonicalName}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
              {item.quantity} × {formatBRL(item.unitPrice)}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ color: colors.textPrimary, fontWeight: '800', fontSize: 15 }}>
              {formatBRL(item.totalPrice)}
            </Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  headerCard: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 6 },
  storeName: { fontSize: 20, fontWeight: '800' },
  total: { fontSize: 26, fontWeight: '800', marginTop: 4 },
  sectionTitle: { fontSize: 13, fontWeight: '700', marginTop: 4 },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
});
