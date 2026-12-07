import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  compareProductValue,
  SHOPPING_UNITS,
  type ComparisonPriceMode,
  type ShoppingUnit,
} from '@hestia/shared';
import { formatBRL } from '../lib/format';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { useTheme } from '../theme/ThemeContext';

interface ValueComparatorModalProps {
  visible: boolean;
  onClose: () => void;
}

function parseDecimal(raw: string): number {
  const n = Number(raw.replace(',', '.').trim());
  return Number.isFinite(n) ? n : 0;
}

export function ValueComparatorModal({ visible, onClose }: ValueComparatorModalProps) {
  const { colors } = useTheme();
  const { modalContainer } = useResponsiveLayout();

  const [priceMode, setPriceMode] = useState<ComparisonPriceMode>('per_base_unit');
  const [qtyA, setQtyA] = useState('250');
  const [unitA, setUnitA] = useState<ShoppingUnit>('g');
  const [priceA, setPriceA] = useState('40,00');

  const [qtyB, setQtyB] = useState('500');
  const [unitB, setUnitB] = useState<ShoppingUnit>('g');
  const [priceB, setPriceB] = useState('45,00');

  const result = useMemo(
    () =>
      compareProductValue(
        { quantity: parseDecimal(qtyA), unit: unitA, price: parseDecimal(priceA), priceMode },
        { quantity: parseDecimal(qtyB), unit: unitB, price: parseDecimal(priceB), priceMode },
      ),
    [qtyA, unitA, priceA, qtyB, unitB, priceB, priceMode],
  );

  const renderOptionCard = (
    label: string,
    qty: string,
    setQty: (v: string) => void,
    unit: ShoppingUnit,
    setUnit: (u: ShoppingUnit) => void,
    price: string,
    setPrice: (v: string) => void,
    isWinner: boolean,
    evalData: typeof result.optionA,
  ) => (
    <View
      style={[
        styles.optionCard,
        {
          backgroundColor: isWinner ? `${colors.priceDown}12` : colors.surface,
          borderColor: isWinner ? colors.priceDown : colors.border,
        },
      ]}
    >
      <View style={styles.optionHeader}>
        <Text style={{ color: colors.textPrimary, fontSize: 14, fontWeight: '800' }}>{label}</Text>
        {isWinner ? (
          <View style={[styles.winBadge, { backgroundColor: `${colors.priceDown}22` }]}>
            <Text style={{ color: colors.priceDown, fontSize: 11, fontWeight: '700' }}>
              Compensa mais
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.row}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ color: colors.textSecondary, fontSize: 11, fontWeight: '600' }}>
            Qtd / Peso
          </Text>
          <TextInput
            value={qty}
            onChangeText={setQty}
            keyboardType="decimal-pad"
            placeholder="250"
            placeholderTextColor={colors.textSecondary}
            style={[
              styles.input,
              { backgroundColor: colors.background, borderColor: colors.border, color: colors.textPrimary },
            ]}
          />
        </View>

        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ color: colors.textSecondary, fontSize: 11, fontWeight: '600' }}>
            {priceMode === 'per_base_unit' ? 'Preço por kg / L (R$)' : 'Preço embalagem (R$)'}
          </Text>
          <TextInput
            value={price}
            onChangeText={setPrice}
            keyboardType="decimal-pad"
            placeholder="40,00"
            placeholderTextColor={colors.textSecondary}
            style={[
              styles.input,
              { backgroundColor: colors.background, borderColor: colors.border, color: colors.textPrimary },
            ]}
          />
        </View>
      </View>

      <View style={styles.unitRow}>
        {SHOPPING_UNITS.map((u) => {
          const active = unit === u;
          return (
            <Pressable
              key={u}
              onPress={() => setUnit(u)}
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

      {evalData ? (
        <View style={styles.metaRow}>
          <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
            Equivale:{' '}
            <Text style={{ color: colors.textPrimary, fontWeight: '700' }}>
              {formatBRL(evalData.unitPricePerBase)}/{evalData.baseUnitLabel}
            </Text>
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
            Total:{' '}
            <Text style={{ color: colors.textPrimary, fontWeight: '700' }}>
              {formatBRL(evalData.totalPrice)}
            </Text>
          </Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Pressable onPress={onClose} style={{ padding: 4 }}>
              <Ionicons name="close" size={24} color={colors.textPrimary} />
            </Pressable>
            <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
              Qual compensa mais?
            </Text>
            <View style={{ width: 32 }} />
          </View>

          <ScrollView
            contentContainerStyle={[styles.content, modalContainer]}
            keyboardShouldPersistTaps="handled"
          >
            {/* Mode Switch */}
            <View
              style={[
                styles.segment,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Pressable
                onPress={() => setPriceMode('per_base_unit')}
                style={[
                  styles.segmentBtn,
                  priceMode === 'per_base_unit' && { backgroundColor: colors.primary },
                ]}
              >
                <Text
                  style={{
                    color: priceMode === 'per_base_unit' ? '#FFF' : colors.textSecondary,
                    fontSize: 12,
                    fontWeight: '700',
                  }}
                >
                  Preço por kg / L
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setPriceMode('package')}
                style={[
                  styles.segmentBtn,
                  priceMode === 'package' && { backgroundColor: colors.primary },
                ]}
              >
                <Text
                  style={{
                    color: priceMode === 'package' ? '#FFF' : colors.textSecondary,
                    fontSize: 12,
                    fontWeight: '700',
                  }}
                >
                  Preço da embalagem
                </Text>
              </Pressable>
            </View>

            {renderOptionCard(
              'Opção A',
              qtyA,
              setQtyA,
              unitA,
              setUnitA,
              priceA,
              setPriceA,
              result.winner === 'A',
              result.optionA,
            )}

            {renderOptionCard(
              'Opção B',
              qtyB,
              setQtyB,
              unitB,
              setUnitB,
              priceB,
              setPriceB,
              result.winner === 'B',
              result.optionB,
            )}

            {!result.compatible ? (
              <View
                style={[
                  styles.resultBox,
                  { backgroundColor: `${colors.warning}18`, borderColor: `${colors.warning}66` },
                ]}
              >
                <Text style={{ color: colors.warning, fontSize: 13 }}>{result.reason}</Text>
              </View>
            ) : (
              <View
                style={[
                  styles.resultBox,
                  { backgroundColor: `${colors.priceDown}15`, borderColor: `${colors.priceDown}66` },
                ]}
              >
                <Text style={{ color: colors.textPrimary, fontSize: 14, fontWeight: '800' }}>
                  {result.winner === 'TIE'
                    ? `Empate técnico no preço por ${result.baseUnitLabel}`
                    : `Opção ${result.winner} compensa mais!`}
                </Text>
                {result.winner !== 'TIE' ? (
                  <Text style={{ color: colors.priceDown, fontSize: 13, fontWeight: '700' }}>
                    Economia de {formatBRL(result.savingsPerBase)}/{result.baseUnitLabel} (
                    {result.savingsPercent}% mais barata)
                  </Text>
                ) : null}
              </View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 17, fontWeight: '700' },
  content: { padding: 16, paddingBottom: 40, gap: 14 },
  segment: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  optionCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 14,
    gap: 10,
  },
  optionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  winBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  row: { flexDirection: 'row', gap: 10 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    fontWeight: '700',
  },
  unitRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  unitChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  resultBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 4,
  },
});
