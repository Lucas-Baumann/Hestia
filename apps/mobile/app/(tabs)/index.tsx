import React, { useCallback, useState } from 'react';
import {
  Alert,
  Modal,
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
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/contexts/AuthContext';
import { useResponsiveLayout } from '../../src/hooks/useResponsiveLayout';
import { api, type ExpenseDTO, type MonthlySummaryDTO } from '../../src/lib/api';
import {
  formatBRL,
  formatDateBR,
  formatMonthLabel,
  getCurrentMonth,
  parseMoneyInput,
  shiftMonth,
} from '../../src/lib/format';
import { useTheme } from '../../src/theme/ThemeContext';

export default function DashboardScreen() {
  const { activeHousehold, isDemo, isDemoOnlyBuild, logout } = useAuth();
  const { colors, mode, toggleTheme } = useTheme();
  const { isTablet, contentContainer, modalContainer } = useResponsiveLayout();
  const router = useRouter();

  const [month, setMonth] = useState(getCurrentMonth());
  const [summary, setSummary] = useState<MonthlySummaryDTO | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [variableBill, setVariableBill] = useState<ExpenseDTO | null>(null);
  const [variableAmountText, setVariableAmountText] = useState('');

  const loadSummary = useCallback(async () => {
    setRefreshing(true);
    try {
      const data = await api.getSummary(month);
      setSummary(data);
    } catch (err) {
      Alert.alert('Erro', err instanceof Error ? err.message : 'Falha ao carregar resumo');
    } finally {
      setRefreshing(false);
    }
  }, [month]);

  useFocusEffect(
    useCallback(() => {
      void loadSummary();
    }, [loadSummary]),
  );

  async function copyInviteCode() {
    if (!activeHousehold) return;
    await Clipboard.setStringAsync(activeHousehold.inviteCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  }

  async function handleSaveVariableAmount(andPay: boolean) {
    if (!variableBill) return;
    const val = parseMoneyInput(variableAmountText);
    if (!val) {
      Alert.alert('Valor inválido', 'Informe um valor maior que zero.');
      return;
    }
    try {
      if (andPay) {
        await api.payExpense(variableBill.id, val);
      } else {
        await api.updateExpense(variableBill.id, { amount: val });
      }
      setVariableBill(null);
      setVariableAmountText('');
      void loadSummary();
    } catch (err) {
      Alert.alert('Erro', err instanceof Error ? err.message : 'Falha ao salvar valor');
    }
  }

  const maxCategoryTotal = summary?.byCategory[0]?.total || 1;

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[styles.content, contentContainer]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={loadSummary}
            tintColor={colors.primary}
          />
        }
      >
        {/* Top bar */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.houseTitle, { color: colors.textPrimary }]}>
              {activeHousehold?.name ?? 'Hestia'}
            </Text>
            <Pressable onPress={copyInviteCode} style={styles.inviteChip}>
              <Ionicons
                name={copiedCode ? 'checkmark-circle' : 'copy-outline'}
                size={14}
                color={copiedCode ? colors.priceDown : colors.primary}
              />
              <Text style={{ color: copiedCode ? colors.priceDown : colors.textSecondary, fontSize: 12 }}>
                {copiedCode ? (
                  'Código copiado!'
                ) : (
                  <>
                    Convite:{' '}
                    <Text style={{ color: colors.textPrimary, fontWeight: '700' }}>
                      {activeHousehold?.inviteCode}
                    </Text>
                  </>
                )}
              </Text>
            </Pressable>
          </View>

          <View style={styles.headerActions}>
            <Pressable
              onPress={() => router.push('/settings')}
              style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Ionicons name="settings-outline" size={18} color={colors.textPrimary} />
            </Pressable>
            <Pressable
              onPress={toggleTheme}
              style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Ionicons name={mode === 'dark' ? 'sunny-outline' : 'moon-outline'} size={18} color={colors.textPrimary} />
            </Pressable>
            {!isDemoOnlyBuild ? (
              <Pressable
                onPress={logout}
                style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Ionicons name="log-out-outline" size={18} color={colors.textSecondary} />
              </Pressable>
            ) : null}
          </View>
        </View>

        {/* Demo Mode banner */}
        {isDemo ? (
          <View
            style={[
              styles.alertStrip,
              { backgroundColor: `${colors.primary}18`, borderColor: `${colors.primary}55` },
            ]}
          >
            <Ionicons name="sparkles-outline" size={16} color={colors.primary} />
            <Text style={{ color: colors.textPrimary, fontSize: 12, fontWeight: '600', flex: 1 }}>
              Modo Demo ativo — dados fictícios para demonstração
            </Text>
          </View>
        ) : null}

        {/* Month switcher */}
        <View style={[styles.monthBar, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Pressable onPress={() => setMonth((m) => shiftMonth(m, -1))} style={styles.monthArrow}>
            <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
          </Pressable>
          <Text style={[styles.monthLabel, { color: colors.textPrimary }]}>
            {formatMonthLabel(month)}
          </Text>
          <Pressable onPress={() => setMonth((m) => shiftMonth(m, 1))} style={styles.monthArrow}>
            <Ionicons name="chevron-forward" size={20} color={colors.textPrimary} />
          </Pressable>
        </View>

        {/* Summary hero card */}
        <View style={[styles.heroCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={{ color: colors.textSecondary, fontSize: 13 }}>Total previsto no mês</Text>
          <Text style={[styles.heroTotal, { color: colors.textPrimary }]}>
            {formatBRL(summary?.totalPlanned ?? 0)}
          </Text>

          <View style={styles.metricsRow}>
            <View style={[styles.metricBox, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <Text style={{ color: colors.textSecondary, fontSize: 12 }}>Pago</Text>
              <Text style={[styles.metricValue, { color: colors.priceDown }]}>
                {formatBRL(summary?.totalPaid ?? 0)}
              </Text>
            </View>
            <View style={[styles.metricBox, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <Text style={{ color: colors.textSecondary, fontSize: 12 }}>Pendente</Text>
              <Text style={[styles.metricValue, { color: colors.warning }]}>
                {formatBRL(summary?.totalPending ?? 0)}
              </Text>
            </View>
          </View>

          {summary && summary.awaitingAmountCount > 0 ? (
            <View style={[styles.alertStrip, { backgroundColor: `${colors.warning}1A`, borderColor: `${colors.warning}55` }]}>
              <Ionicons name="alert-circle-outline" size={16} color={colors.warning} />
              <Text style={{ color: colors.warning, fontSize: 12, fontWeight: '600' }}>
                {summary.awaitingAmountCount} conta(s) variável(is) aguardando valor
              </Text>
            </View>
          ) : null}
        </View>

        {/* Primary CTA: Scan NFC-e */}
        <Pressable
          onPress={() => router.push('/scan')}
          style={({ pressed }) => [
            styles.scanCta,
            { backgroundColor: pressed ? colors.primaryHover : colors.primary },
          ]}
        >
          <Ionicons name="qr-code-outline" size={24} color="#FFFFFF" />
          <View style={{ flex: 1 }}>
            <Text style={styles.scanCtaTitle}>Escanear Nota Fiscal (NFC-e)</Text>
            <Text style={styles.scanCtaSub}>Leia o QR Code ou cadastre sua compra manual</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
        </Pressable>

        {/* Secondary CTA: Boleto Barcode / Digitable Line */}
        <Pressable
          onPress={() => router.push('/boleto')}
          style={({ pressed }) => [
            styles.scanCta,
            {
              backgroundColor: pressed ? colors.background : colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
            },
          ]}
        >
          <Ionicons name="barcode-outline" size={22} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.scanCtaTitle, { color: colors.textPrimary }]}>
              Ler Boleto (Código de Barras)
            </Text>
            <Text style={[styles.scanCtaSub, { color: colors.textSecondary }]}>
              Escaneie ou cole a linha digitável de água, luz e bancos
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
        </Pressable>

        {/* Responsive 2-column grid on tablets / landscape */}
        <View style={isTablet ? styles.twoColGrid : styles.singleColGrid}>
          {/* Spending by category */}
          <View
            style={[
              styles.sectionCard,
              isTablet && { flex: 1 },
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Gastos por Categoria</Text>
          {!summary || summary.byCategory.length === 0 ? (
            <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
              Nenhum gasto registrado neste mês ainda.
            </Text>
          ) : (
            summary.byCategory.map((cat) => {
              const pct = Math.max(6, Math.round((cat.total / maxCategoryTotal) * 100));
              return (
                <View key={cat.categoryId} style={styles.catRow}>
                  <View style={styles.catHeader}>
                    <View style={styles.catLabelWrap}>
                      <View style={[styles.dot, { backgroundColor: cat.color }]} />
                      <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>{cat.name}</Text>
                    </View>
                    <Text style={{ color: colors.textPrimary, fontWeight: '700' }}>
                      {formatBRL(cat.total)}
                    </Text>
                  </View>
                  <View style={[styles.barTrack, { backgroundColor: colors.background }]}>
                    <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: cat.color }]} />
                  </View>
                </View>
              );
            })
          )}
        </View>

          {/* Upcoming bills */}
          <View
            style={[
              styles.sectionCard,
              isTablet && { flex: 1 },
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Próximas Contas</Text>
            <Pressable onPress={() => router.push('/(tabs)/bills')}>
              <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>Ver todas</Text>
            </Pressable>
          </View>

          {!summary || summary.upcomingBills.length === 0 ? (
            <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
              Tudo em dia por aqui!
            </Text>
          ) : (
            summary.upcomingBills.map((bill) => (
              <Pressable
                key={bill.id}
                onPress={() => {
                  if (bill.status === 'AWAITING_AMOUNT') {
                    setVariableBill(bill);
                    setVariableAmountText('');
                  } else {
                    router.push('/(tabs)/bills');
                  }
                }}
                style={[styles.billRow, { borderTopColor: colors.border }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>{bill.title}</Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                    Vence em {formatDateBR(bill.dueDate)} · {bill.category.name}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text
                    style={{
                      color: bill.status === 'AWAITING_AMOUNT' ? colors.warning : colors.textPrimary,
                      fontWeight: '700',
                      fontSize: 13,
                    }}
                  >
                    {formatBRL(bill.amount)}
                  </Text>
                  {bill.status === 'AWAITING_AMOUNT' ? (
                    <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '600' }}>
                      Toque para informar
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            ))
          )}
          </View>
        </View>

        {/* Monthly Category Budgets */}
        {summary && summary.categoryBudgets && summary.categoryBudgets.length > 0 ? (
          <View style={[styles.sectionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Orçamentos Mensais</Text>
              <Pressable onPress={() => router.push('/settings')}>
                <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>Ajustar limites</Text>
              </Pressable>
            </View>
            {summary.categoryBudgets.map((b) => {
              const barPct = Math.min(100, Math.max(4, Math.round(b.percentUsed)));
              const isOver = b.percentUsed >= 100;
              const isNear = !isOver && b.percentUsed >= 80;
              const statusColor = isOver ? '#EF4444' : isNear ? colors.warning : '#10B981';
              const diff = Math.abs(b.budget - b.spent);
              return (
                <View key={b.categoryId} style={styles.catRow}>
                  <View style={styles.catHeader}>
                    <View style={styles.catLabelWrap}>
                      <View style={[styles.dot, { backgroundColor: b.color }]} />
                      <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>{b.name}</Text>
                    </View>
                    <Text style={{ color: statusColor, fontWeight: '700', fontSize: 12 }}>
                      {b.percentUsed.toFixed(0)}% · {formatBRL(b.spent)} / {formatBRL(b.budget)}
                    </Text>
                  </View>
                  <View style={[styles.barTrack, { backgroundColor: colors.background }]}>
                    <View style={[styles.barFill, { width: `${barPct}%`, backgroundColor: statusColor }]} />
                  </View>
                  <Text style={{ color: isOver ? '#EF4444' : colors.textSecondary, fontSize: 11 }}>
                    {isOver ? `Excedeu em ${formatBRL(diff)}` : `Disponível: ${formatBRL(diff)}`}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}
      </ScrollView>

      {/* Quick modal for AWAITING_AMOUNT bill tapped from Dashboard */}
      <Modal visible={!!variableBill} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, modalContainer, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              Informar valor — {variableBill?.title}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
              Você pode apenas salvar o valor da fatura para pagar depois, ou já marcar como paga agora.
            </Text>
            <TextInput
              value={variableAmountText}
              onChangeText={setVariableAmountText}
              placeholder="Ex.: 189,50"
              keyboardType="decimal-pad"
              placeholderTextColor={colors.textSecondary}
              style={[
                styles.modalInput,
                { backgroundColor: colors.background, borderColor: colors.border, color: colors.textPrimary },
              ]}
            />
            <View style={styles.modalBtnStack}>
              <Pressable
                onPress={() => handleSaveVariableAmount(false)}
                style={[styles.modalSecondaryBtn, { borderColor: colors.border, backgroundColor: colors.background }]}
              >
                <Text style={{ color: colors.textPrimary, fontWeight: '700' }}>Apenas Salvar Valor</Text>
              </Pressable>
              <Pressable
                onPress={() => handleSaveVariableAmount(true)}
                style={[styles.modalPrimaryBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={{ color: '#FFF', fontWeight: '700' }}>Salvar e Pagar</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setVariableBill(null);
                  setVariableAmountText('');
                }}
                style={{ alignItems: 'center', paddingVertical: 6 }}
              >
                <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>Cancelar</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 16, gap: 16, paddingBottom: 32 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  houseTitle: { fontSize: 22, fontWeight: '800' },
  inviteChip: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  headerActions: { flexDirection: 'row', gap: 8 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  monthArrow: { padding: 6 },
  monthLabel: { fontSize: 15, fontWeight: '700' },
  heroCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  heroTotal: { fontSize: 32, fontWeight: '800', letterSpacing: -0.5 },
  metricsRow: { flexDirection: 'row', gap: 10 },
  metricBox: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  metricValue: { fontSize: 16, fontWeight: '700' },
  alertStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  scanCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 18,
  },
  scanCtaTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  scanCtaSub: { color: '#FEE2E2', fontSize: 12, marginTop: 2 },
  sectionCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  singleColGrid: { gap: 16 },
  twoColGrid: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  catRow: { gap: 6 },
  catHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  catLabelWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  barTrack: { height: 8, borderRadius: 4, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 4 },
  billRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    gap: 12,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { borderRadius: 20, borderWidth: 1, padding: 20, gap: 12 },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  modalInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
  },
  modalBtnStack: { gap: 8, marginTop: 4 },
  modalSecondaryBtn: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  modalPrimaryBtn: {
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
});
