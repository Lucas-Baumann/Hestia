import React, { useCallback, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { formatShortStoreName } from '@hestia/shared';
import { api, type ReceiptListItemDTO } from '../../src/lib/api';
import { formatBRL, formatDateBR } from '../../src/lib/format';
import { useResponsiveLayout } from '../../src/hooks/useResponsiveLayout';
import { useTheme } from '../../src/theme/ThemeContext';

export default function ReceiptsScreen() {
  const { colors } = useTheme();
  const { contentContainer } = useResponsiveLayout();
  const router = useRouter();
  const [receipts, setReceipts] = useState<ReceiptListItemDTO[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadReceipts = useCallback(async () => {
    setRefreshing(true);
    try {
      const data = await api.listReceipts();
      setReceipts(data);
    } catch (err) {
      Alert.alert('Erro', err instanceof Error ? err.message : 'Falha ao carregar compras');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadReceipts();
    }, [loadReceipts]),
  );

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.header, contentContainer]}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Histórico de Compras</Text>
        <Pressable
          onPress={() => router.push('/scan')}
          style={[styles.scanBtn, { backgroundColor: colors.primary }]}
        >
          <Ionicons name="qr-code-outline" size={16} color="#FFF" />
          <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 13 }}>Nova Compra</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[styles.list, contentContainer]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={loadReceipts} tintColor={colors.primary} />
        }
      >
        {receipts.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="cart-outline" size={36} color={colors.textSecondary} />
            <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 15 }}>
              Nenhuma compra registrada
            </Text>
            <Text style={{ color: colors.textSecondary, textAlign: 'center', fontSize: 13 }}>
              Escaneie o QR Code da sua nota fiscal (NFC-e) ou cadastre manualmente para acompanhar o histórico de preços.
            </Text>
          </View>
        ) : (
          receipts.map((receipt) => (
            <Pressable
              key={receipt.id}
              onPress={() => router.push(`/receipt/${receipt.id}`)}
              style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <View style={styles.cardRow}>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[styles.storeName, { color: colors.textPrimary }]} numberOfLines={1}>
                    {formatShortStoreName(receipt.store.name)}
                  </Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                    {formatDateBR(receipt.purchasedAt)} · {receipt.itemsCount} ite{receipt.itemsCount === 1 ? 'm' : 'ns'}
                  </Text>
                  {receipt.createdByUser ? (
                    <Text style={{ color: colors.textSecondary, fontSize: 11 }}>
                      Adicionado por{' '}
                      <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>
                        {receipt.createdByUser.name}
                      </Text>
                    </Text>
                  ) : null}
                </View>

                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Text style={[styles.total, { color: colors.textPrimary }]}>
                    {formatBRL(receipt.totalAmount)}
                  </Text>
                  <View
                    style={[
                      styles.badge,
                      {
                        backgroundColor:
                          receipt.source === 'NFCE_QR'
                            ? `${colors.primary}22`
                            : colors.surfaceElevated,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: receipt.source === 'NFCE_QR' ? colors.primary : colors.textSecondary,
                        fontSize: 10,
                        fontWeight: '700',
                      }}
                    >
                      {receipt.source === 'NFCE_QR' ? 'NFC-e' : 'Manual'}
                    </Text>
                  </View>
                </View>
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
  },
  title: { fontSize: 22, fontWeight: '800' },
  scanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  list: { paddingHorizontal: 16, gap: 12, paddingBottom: 32 },
  emptyCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  card: { borderRadius: 16, borderWidth: 1, padding: 14 },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  storeName: { fontSize: 15, fontWeight: '700' },
  total: { fontSize: 16, fontWeight: '800' },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
});
