import React, { useCallback, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  api,
  type CategoryDTO,
  type ExpenseDTO,
  type RecurringBillDTO,
} from '../../src/lib/api';
import {
  formatBRL,
  formatDateBR,
  formatMonthLabel,
  getCurrentMonth,
  parseMoneyInput,
  shiftMonth,
} from '../../src/lib/format';
import { useTheme } from '../../src/theme/ThemeContext';

export default function BillsScreen() {
  const { colors } = useTheme();
  const [month, setMonth] = useState(getCurrentMonth());
  const [tab, setTab] = useState<'expenses' | 'recurring'>('expenses');
  const [expenses, setExpenses] = useState<ExpenseDTO[]>([]);
  const [recurring, setRecurring] = useState<RecurringBillDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  // Pay variable amount modal
  const [payingExpense, setPayingExpense] = useState<ExpenseDTO | null>(null);
  const [variableAmountText, setVariableAmountText] = useState('');

  // New modal (expense or recurring)
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [title, setTitle] = useState('');
  const [amountText, setAmountText] = useState('');
  const [dueDayText, setDueDayText] = useState('10');
  const [isVariable, setIsVariable] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');

  const loadData = useCallback(async () => {
    setRefreshing(true);
    try {
      const [expList, recList, catList] = await Promise.all([
        api.listExpenses(month),
        api.listRecurringBills(),
        api.listCategories(),
      ]);
      setExpenses(expList);
      setRecurring(recList);
      setCategories(catList);
      if (!selectedCategoryId && catList[0]) {
        setSelectedCategoryId(catList[0].id);
      }
    } catch (err) {
      Alert.alert('Erro', err instanceof Error ? err.message : 'Falha ao carregar contas');
    } finally {
      setRefreshing(false);
    }
  }, [month, selectedCategoryId]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData]),
  );

  async function handleGenerateMonth() {
    try {
      const res = await api.generateMonthlyBills(month);
      Alert.alert(
        'Contas geradas',
        `${res.createdCount} lançamento(s) criado(s) para ${formatMonthLabel(month)}.`,
      );
      void loadData();
    } catch (err) {
      Alert.alert('Erro', err instanceof Error ? err.message : 'Erro ao gerar contas');
    }
  }

  async function handleQuickPay(expense: ExpenseDTO) {
    if (expense.status === 'AWAITING_AMOUNT' || !expense.amount) {
      setPayingExpense(expense);
      setVariableAmountText('');
      return;
    }

    try {
      await api.payExpense(expense.id);
      void loadData();
    } catch (err) {
      Alert.alert('Erro', err instanceof Error ? err.message : 'Erro ao pagar conta');
    }
  }

  async function handleConfirmVariablePay() {
    if (!payingExpense) return;
    const val = parseMoneyInput(variableAmountText);
    if (!val) {
      Alert.alert('Valor inválido', 'Informe um valor maior que zero.');
      return;
    }
    try {
      await api.payExpense(payingExpense.id, val);
      setPayingExpense(null);
      void loadData();
    } catch (err) {
      Alert.alert('Erro', err instanceof Error ? err.message : 'Erro ao pagar conta');
    }
  }

  async function handleCreateSubmit() {
    if (title.trim().length < 2 || !selectedCategoryId) {
      Alert.alert('Atenção', 'Informe o nome e selecione uma categoria.');
      return;
    }

    try {
      if (tab === 'recurring') {
        const dueDay = Math.min(31, Math.max(1, Number.parseInt(dueDayText, 10) || 10));
        const defaultAmount = isVariable ? null : parseMoneyInput(amountText);
        if (!isVariable && !defaultAmount) {
          Alert.alert('Atenção', 'Informe o valor fixo da conta.');
          return;
        }
        await api.createRecurringBill({
          categoryId: selectedCategoryId,
          name: title.trim(),
          dueDay,
          isVariableAmount: isVariable,
          defaultAmount,
        });
      } else {
        const amount = parseMoneyInput(amountText);
        const [y, m] = month.split('-').map(Number);
        const day = Math.min(28, Math.max(1, Number.parseInt(dueDayText, 10) || new Date().getDate()));
        const dueDate = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, day, 12, 0, 0));
        await api.createExpense({
          categoryId: selectedCategoryId,
          title: title.trim(),
          amount,
          dueDate,
        });
      }

      setShowCreateModal(false);
      setTitle('');
      setAmountText('');
      setIsVariable(false);
      void loadData();
    } catch (err) {
      Alert.alert('Erro', err instanceof Error ? err.message : 'Erro ao salvar');
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.topSection}>
        <View style={styles.titleRow}>
          <Text style={[styles.screenTitle, { color: colors.textPrimary }]}>Contas & Gastos</Text>
          <Pressable
            onPress={() => setShowCreateModal(true)}
            style={[styles.addBtn, { backgroundColor: colors.primary }]}
          >
            <Ionicons name="add" size={20} color="#FFF" />
            <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 13 }}>
              {tab === 'recurring' ? 'Recorrente' : 'Despesa'}
            </Text>
          </Pressable>
        </View>

        <View style={[styles.segment, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Pressable
            onPress={() => setTab('expenses')}
            style={[styles.segmentBtn, tab === 'expenses' && { backgroundColor: colors.primary }]}
          >
            <Text style={{ color: tab === 'expenses' ? '#FFF' : colors.textSecondary, fontWeight: '700' }}>
              Mês ({expenses.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setTab('recurring')}
            style={[styles.segmentBtn, tab === 'recurring' && { backgroundColor: colors.primary }]}
          >
            <Text style={{ color: tab === 'recurring' ? '#FFF' : colors.textSecondary, fontWeight: '700' }}>
              Fixas/Variáveis ({recurring.length})
            </Text>
          </Pressable>
        </View>

        {tab === 'expenses' ? (
          <View style={styles.monthRow}>
            <View style={[styles.monthBar, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Pressable onPress={() => setMonth((m) => shiftMonth(m, -1))} style={{ padding: 6 }}>
                <Ionicons name="chevron-back" size={18} color={colors.textPrimary} />
              </Pressable>
              <Text style={{ color: colors.textPrimary, fontWeight: '700' }}>
                {formatMonthLabel(month)}
              </Text>
              <Pressable onPress={() => setMonth((m) => shiftMonth(m, 1))} style={{ padding: 6 }}>
                <Ionicons name="chevron-forward" size={18} color={colors.textPrimary} />
              </Pressable>
            </View>

            <Pressable
              onPress={handleGenerateMonth}
              style={[styles.genBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Ionicons name="refresh" size={16} color={colors.primary} />
              <Text style={{ color: colors.textPrimary, fontSize: 12, fontWeight: '700' }}>Gerar</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={loadData} tintColor={colors.primary} />
        }
      >
        {tab === 'expenses' ? (
          expenses.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={{ color: colors.textSecondary, textAlign: 'center' }}>
                Nenhuma conta lançada neste mês. Cadastre contas recorrentes e toque em "Gerar" ou adicione uma despesa avulsa.
              </Text>
            </View>
          ) : (
            expenses.map((exp) => {
              const statusColor =
                exp.status === 'PAID'
                  ? colors.priceDown
                  : exp.status === 'AWAITING_AMOUNT'
                    ? colors.warning
                    : colors.primary;
              const statusLabel =
                exp.status === 'PAID'
                  ? 'Pago'
                  : exp.status === 'AWAITING_AMOUNT'
                    ? 'Aguardando valor'
                    : 'Pendente';

              return (
                <View
                  key={exp.id}
                  style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <View style={styles.cardTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>{exp.title}</Text>
                      <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                        {exp.category.name} · Venc. {formatDateBR(exp.dueDate)}
                      </Text>
                    </View>
                    <View style={[styles.pill, { backgroundColor: `${statusColor}22` }]}>
                      <Text style={{ color: statusColor, fontSize: 11, fontWeight: '700' }}>
                        {statusLabel}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.cardBottom}>
                    <Text style={[styles.amountText, { color: colors.textPrimary }]}>
                      {formatBRL(exp.amount)}
                    </Text>

                    {exp.status !== 'PAID' ? (
                      <Pressable
                        onPress={() => handleQuickPay(exp)}
                        style={[styles.payBtn, { backgroundColor: colors.primary }]}
                      >
                        <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>
                          {exp.status === 'AWAITING_AMOUNT' ? 'Informar & Pagar' : 'Marcar Pago'}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              );
            })
          )
        ) : recurring.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={{ color: colors.textSecondary, textAlign: 'center' }}>
              Cadastre suas contas fixas (Aluguel, Internet) e variáveis (Água, Luz) aqui.
            </Text>
          </View>
        ) : (
          recurring.map((bill) => (
            <View
              key={bill.id}
              style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <View style={styles.cardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>{bill.name}</Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                    {bill.category.name} · Todo dia {bill.dueDay}
                  </Text>
                </View>
                <View
                  style={[
                    styles.pill,
                    {
                      backgroundColor: bill.isVariableAmount
                        ? `${colors.warning}22`
                        : `${colors.primary}22`,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: bill.isVariableAmount ? colors.warning : colors.primary,
                      fontSize: 11,
                      fontWeight: '700',
                    }}
                  >
                    {bill.isVariableAmount ? 'Variável' : 'Fixa'}
                  </Text>
                </View>
              </View>
              <Text style={[styles.amountText, { color: colors.textPrimary }]}>
                {bill.isVariableAmount ? 'Valor informado todo mês' : formatBRL(bill.defaultAmount)}
              </Text>
            </View>
          ))
        )}
      </ScrollView>

      {/* Modal: Pay variable expense */}
      <Modal visible={!!payingExpense} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              Valor da fatura — {payingExpense?.title}
            </Text>
            <TextInput
              value={variableAmountText}
              onChangeText={setVariableAmountText}
              placeholder="Ex.: 189,50"
              keyboardType="decimal-pad"
              placeholderTextColor={colors.textSecondary}
              style={[
                styles.input,
                { backgroundColor: colors.background, borderColor: colors.border, color: colors.textPrimary },
              ]}
            />
            <View style={styles.modalActions}>
              <Pressable onPress={() => setPayingExpense(null)} style={styles.cancelBtn}>
                <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>Cancelar</Text>
              </Pressable>
              <Pressable
                onPress={handleConfirmVariablePay}
                style={[styles.confirmBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={{ color: '#FFF', fontWeight: '700' }}>Salvar & Pagar</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal: Create expense / recurring bill */}
      <Modal visible={showCreateModal} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              {tab === 'recurring' ? 'Nova Conta Recorrente' : 'Nova Despesa Avulsa'}
            </Text>

            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder={tab === 'recurring' ? 'Ex.: Luz, Água, Internet' : 'Ex.: Farmácia, Gás'}
              placeholderTextColor={colors.textSecondary}
              style={[
                styles.input,
                { backgroundColor: colors.background, borderColor: colors.border, color: colors.textPrimary },
              ]}
            />

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {categories.map((cat) => {
                const selected = cat.id === selectedCategoryId;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => setSelectedCategoryId(cat.id)}
                    style={[
                      styles.catChip,
                      {
                        backgroundColor: selected ? colors.primary : colors.background,
                        borderColor: selected ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ color: selected ? '#FFF' : colors.textPrimary, fontSize: 12, fontWeight: '600' }}>
                      {cat.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {tab === 'recurring' ? (
              <View style={styles.switchRow}>
                <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>Valor variável (ex.: água/luz)?</Text>
                <Switch
                  value={isVariable}
                  onValueChange={setIsVariable}
                  trackColor={{ true: colors.primary }}
                />
              </View>
            ) : null}

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TextInput
                value={dueDayText}
                onChangeText={setDueDayText}
                placeholder="Dia venc."
                keyboardType="number-pad"
                placeholderTextColor={colors.textSecondary}
                style={[
                  styles.input,
                  {
                    flex: 1,
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    color: colors.textPrimary,
                  },
                ]}
              />
              {!isVariable ? (
                <TextInput
                  value={amountText}
                  onChangeText={setAmountText}
                  placeholder="Valor (ex.: 150,00)"
                  keyboardType="decimal-pad"
                  placeholderTextColor={colors.textSecondary}
                  style={[
                    styles.input,
                    {
                      flex: 2,
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                      color: colors.textPrimary,
                    },
                  ]}
                />
              ) : null}
            </View>

            <View style={styles.modalActions}>
              <Pressable onPress={() => setShowCreateModal(false)} style={styles.cancelBtn}>
                <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>Cancelar</Text>
              </Pressable>
              <Pressable
                onPress={handleCreateSubmit}
                style={[styles.confirmBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={{ color: '#FFF', fontWeight: '700' }}>Salvar</Text>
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
  topSection: { padding: 16, gap: 12 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  screenTitle: { fontSize: 22, fontWeight: '800' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  segment: { flexDirection: 'row', borderRadius: 14, borderWidth: 1, padding: 4 },
  segmentBtn: { flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center' },
  monthRow: { flexDirection: 'row', gap: 8 },
  monthBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 6,
  },
  genBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  list: { paddingHorizontal: 16, gap: 12, paddingBottom: 32 },
  emptyCard: { borderRadius: 16, borderWidth: 1, padding: 24 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  cardBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  amountText: { fontSize: 17, fontWeight: '800' },
  payBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { borderRadius: 20, borderWidth: 1, padding: 20, gap: 14 },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15 },
  catChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 4 },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 10 },
  confirmBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12 },
});
