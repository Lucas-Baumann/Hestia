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
import { useFocusEffect, useRouter } from 'expo-router';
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
import { useResponsiveLayout } from '../../src/hooks/useResponsiveLayout';
import {
  getBillAlertsEnabled,
  setBillAlertsEnabled,
  syncBillDueNotifications,
} from '../../src/lib/notifications';
import { useTheme } from '../../src/theme/ThemeContext';

export default function BillsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { contentContainer, modalContainer } = useResponsiveLayout();
  const [month, setMonth] = useState(getCurrentMonth());
  const [tab, setTab] = useState<'expenses' | 'recurring'>('expenses');
  const [expenses, setExpenses] = useState<ExpenseDTO[]>([]);
  const [recurring, setRecurring] = useState<RecurringBillDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [alertsEnabled, setAlertsEnabled] = useState(false);

  // Variable-amount modal (save only OR save & pay)
  const [payingExpense, setPayingExpense] = useState<ExpenseDTO | null>(null);
  const [variableAmountText, setVariableAmountText] = useState('');

  // Create / Edit modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingRecurring, setEditingRecurring] = useState<RecurringBillDTO | null>(null);
  const [editingExpense, setEditingExpense] = useState<ExpenseDTO | null>(null);
  const [title, setTitle] = useState('');
  const [amountText, setAmountText] = useState('');
  const [dueDayText, setDueDayText] = useState('');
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
      const isAlertsOn = await getBillAlertsEnabled();
      setAlertsEnabled(isAlertsOn);
      if (isAlertsOn) {
        void syncBillDueNotifications(expList);
      }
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

  async function handleToggleAlerts() {
    const next = !alertsEnabled;
    const granted = await setBillAlertsEnabled(next);
    setAlertsEnabled(granted);
    if (next && !granted) {
      Alert.alert(
        'Permissão necessária',
        'Ative as notificações nas configurações do aparelho para receber alertas de vencimento.',
      );
      return;
    }
    if (granted) {
      const count = await syncBillDueNotifications(expenses);
      Alert.alert(
        'Alertas ativados',
        count > 0
          ? `${count} lembrete(s) de vencimento agendados para suas contas em aberto.`
          : 'Alertas ativados! Novas contas a vencer receberão lembretes 2 dias antes e no dia.',
      );
    } else {
      Alert.alert('Alertas desativados', 'Os lembretes locais de vencimento foram cancelados.');
    }
  }

  function resetForm() {
    setEditingRecurring(null);
    setEditingExpense(null);
    setTitle('');
    setAmountText('');
    setDueDayText('');
    setIsVariable(false);
    if (categories[0]) {
      setSelectedCategoryId(categories[0].id);
    }
  }

  function openCreateModal() {
    resetForm();
    setShowCreateModal(true);
  }

  function openEditRecurring(bill: RecurringBillDTO) {
    setEditingExpense(null);
    setEditingRecurring(bill);
    setTitle(bill.name);
    setDueDayText(String(bill.dueDay));
    setIsVariable(bill.isVariableAmount);
    setAmountText(
      bill.defaultAmount ? Number(bill.defaultAmount).toFixed(2).replace('.', ',') : '',
    );
    setSelectedCategoryId(bill.categoryId);
    setShowCreateModal(true);
  }

  function openEditExpense(expense: ExpenseDTO) {
    setEditingRecurring(null);
    setEditingExpense(expense);
    setTitle(expense.title);
    const dueDay = new Date(expense.dueDate).getUTCDate();
    setDueDayText(String(dueDay));
    setIsVariable(false);
    setAmountText(expense.amount ? Number(expense.amount).toFixed(2).replace('.', ',') : '');
    setSelectedCategoryId(expense.categoryId);
    setShowCreateModal(true);
  }

  function closeCreateModal() {
    setShowCreateModal(false);
    resetForm();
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

  async function handleSaveVariableAmount(andPay: boolean) {
    if (!payingExpense) return;
    const val = parseMoneyInput(variableAmountText);
    if (!val) {
      Alert.alert('Valor inválido', 'Informe um valor maior que zero.');
      return;
    }
    try {
      if (andPay) {
        await api.payExpense(payingExpense.id, val);
      } else {
        await api.updateExpense(payingExpense.id, { amount: val });
      }
      setPayingExpense(null);
      setVariableAmountText('');
      void loadData();
    } catch (err) {
      Alert.alert('Erro', err instanceof Error ? err.message : 'Erro ao atualizar conta');
    }
  }

  function confirmDeleteRecurring(bill: RecurringBillDTO) {
    Alert.alert(
      'Excluir conta recorrente',
      `Deseja remover "${bill.name}"? Lançamentos já criados em meses anteriores não serão apagados.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.deleteRecurringBill(bill.id);
              void loadData();
            } catch (err) {
              Alert.alert('Erro', err instanceof Error ? err.message : 'Falha ao excluir');
            }
          },
        },
      ],
    );
  }

  function confirmDeleteExpense(expense: ExpenseDTO) {
    const message = expense.receiptId
      ? `Esta despesa está vinculada a uma compra. Deseja remover "${expense.title}" de Contas e também da aba Compras?`
      : `Deseja remover "${expense.title}" deste mês?`;

    Alert.alert('Excluir lançamento', message, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.deleteExpense(expense.id);
            void loadData();
          } catch (err) {
            Alert.alert('Erro', err instanceof Error ? err.message : 'Falha ao excluir');
          }
        },
      },
    ]);
  }

  async function handleCreateSubmit() {
    if (title.trim().length < 2 || !selectedCategoryId) {
      Alert.alert('Atenção', 'Informe o nome e selecione uma categoria.');
      return;
    }

    const parsedDay = Number.parseInt(dueDayText.trim(), 10);
    if (!Number.isFinite(parsedDay) || parsedDay < 1 || parsedDay > 31) {
      Alert.alert('Dia inválido', 'Informe o dia de vencimento entre 1 e 31.');
      return;
    }

    try {
      if (tab === 'recurring' || editingRecurring) {
        const defaultAmount = isVariable ? null : parseMoneyInput(amountText);
        if (!isVariable && !defaultAmount) {
          Alert.alert('Atenção', 'Informe o valor fixo da conta.');
          return;
        }

        if (editingRecurring) {
          await api.updateRecurringBill(editingRecurring.id, {
            categoryId: selectedCategoryId,
            name: title.trim(),
            dueDay: parsedDay,
            isVariableAmount: isVariable,
            defaultAmount,
          });
        } else {
          await api.createRecurringBill({
            categoryId: selectedCategoryId,
            name: title.trim(),
            dueDay: parsedDay,
            isVariableAmount: isVariable,
            defaultAmount,
          });
        }
      } else {
        const amount = parseMoneyInput(amountText);
        const [y, m] = month.split('-').map(Number);
        const year = y ?? 2026;
        const monthIdx = (m ?? 1) - 1;
        const lastDay = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
        const clampedDay = Math.min(parsedDay, lastDay);
        const dueDate = new Date(Date.UTC(year, monthIdx, clampedDay, 12, 0, 0));

        if (editingExpense) {
          await api.updateExpense(editingExpense.id, {
            categoryId: selectedCategoryId,
            title: title.trim(),
            amount,
            dueDate,
          });
        } else {
          await api.createExpense({
            categoryId: selectedCategoryId,
            title: title.trim(),
            amount,
            dueDate,
          });
        }
      }

      closeCreateModal();
      void loadData();
    } catch (err) {
      Alert.alert('Erro', err instanceof Error ? err.message : 'Erro ao salvar');
    }
  }

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.topSection, contentContainer]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Text style={[styles.screenTitle, { color: colors.textPrimary, flex: 1 }]}>Contas & Gastos</Text>
          <Pressable
            onPress={() => void handleToggleAlerts()}
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: alertsEnabled ? `${colors.priceDown}66` : colors.border,
              backgroundColor: alertsEnabled ? `${colors.priceDown}18` : colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons
              name={alertsEnabled ? 'notifications' : 'notifications-outline'}
              size={18}
              color={alertsEnabled ? colors.priceDown : colors.textSecondary}
            />
          </Pressable>
          <Pressable
            onPress={() => router.push('/boleto')}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: `${colors.primary}66`,
              backgroundColor: pressed ? `${colors.primary}25` : `${colors.primary}15`,
            })}
          >
            <Ionicons name="barcode-outline" size={16} color={colors.primary} />
            <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>
              Ler Boleto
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
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={[styles.list, contentContainer]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={loadData} tintColor={colors.primary} />
        }
      >
        {tab === 'expenses' ? (
          expenses.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={{ color: colors.textSecondary, textAlign: 'center' }}>
                Nenhuma conta neste mês. Toque no botão + para lançar uma despesa avulsa ou cadastre contas fixas/variáveis (elas aparecem automaticamente a cada mês).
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
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>{exp.title}</Text>
                      <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                        {exp.category.name} · Venc. {formatDateBR(exp.dueDate)}
                      </Text>
                      {exp.createdByUser ? (
                        <Text style={{ color: colors.textSecondary, fontSize: 11 }}>
                          Adicionado por{' '}
                          <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>
                            {exp.createdByUser.name}
                          </Text>
                        </Text>
                      ) : null}
                      {exp.status === 'PAID' && exp.paidByUser ? (
                        <Text style={{ color: colors.textSecondary, fontSize: 11 }}>
                          Pago por{' '}
                          <Text style={{ color: colors.priceDown, fontWeight: '600' }}>
                            {exp.paidByUser.name}
                          </Text>
                        </Text>
                      ) : null}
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

                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Pressable
                        onPress={() => openEditExpense(exp)}
                        style={[styles.smallIconBtn, { borderColor: colors.border }]}
                      >
                        <Ionicons name="pencil-outline" size={16} color={colors.textPrimary} />
                      </Pressable>
                      <Pressable
                        onPress={() => confirmDeleteExpense(exp)}
                        style={[styles.smallIconBtn, { borderColor: colors.border }]}
                      >
                        <Ionicons name="trash-outline" size={16} color={colors.priceUp} />
                      </Pressable>

                      {exp.status !== 'PAID' ? (
                        <Pressable
                          onPress={() => handleQuickPay(exp)}
                          style={[styles.payBtn, { backgroundColor: colors.primary }]}
                        >
                          <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>
                            {exp.status === 'AWAITING_AMOUNT' ? 'Informar valor' : 'Marcar Pago'}
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                </View>
              );
            })
          )
        ) : recurring.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={{ color: colors.textSecondary, textAlign: 'center' }}>
              Cadastre suas contas fixas (Aluguel, Internet) e variáveis (Água, Luz) tocando no botão +. Elas serão carregadas automaticamente todo mês.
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

              <View style={styles.cardBottom}>
                <Text style={[styles.amountText, { color: colors.textPrimary }]}>
                  {bill.isVariableAmount ? 'Valor variável mensal' : formatBRL(bill.defaultAmount)}
                </Text>

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pressable
                    onPress={() => openEditRecurring(bill)}
                    style={[styles.smallIconBtn, { borderColor: colors.border }]}
                  >
                    <Ionicons name="pencil-outline" size={16} color={colors.textPrimary} />
                  </Pressable>
                  <Pressable
                    onPress={() => confirmDeleteRecurring(bill)}
                    style={[styles.smallIconBtn, { borderColor: colors.border }]}
                  >
                    <Ionicons name="trash-outline" size={16} color={colors.priceUp} />
                  </Pressable>
                </View>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      {/* Floating Action Button (bottom right) */}
      <Pressable
        onPress={openCreateModal}
        style={({ pressed }) => [
          styles.fab,
          { backgroundColor: pressed ? colors.primaryHover : colors.primary },
        ]}
      >
        <Ionicons name="add" size={28} color="#FFFFFF" />
      </Pressable>

      {/* Modal: Fill variable expense (save only OR save & pay) */}
      <Modal visible={!!payingExpense} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, modalContainer, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              Valor da fatura — {payingExpense?.title}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
              Você pode apenas salvar o valor (fica como Pendente) ou já marcar como Pago.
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
            <View style={{ gap: 8, marginTop: 4 }}>
              <Pressable
                onPress={() => handleSaveVariableAmount(false)}
                style={[
                  styles.secondaryModalBtn,
                  { borderColor: colors.border, backgroundColor: colors.background },
                ]}
              >
                <Text style={{ color: colors.textPrimary, fontWeight: '700' }}>Apenas Salvar Valor</Text>
              </Pressable>
              <Pressable
                onPress={() => handleSaveVariableAmount(true)}
                style={[styles.confirmBtnFull, { backgroundColor: colors.primary }]}
              >
                <Text style={{ color: '#FFF', fontWeight: '700' }}>Salvar e Pagar</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setPayingExpense(null);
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

      {/* Modal: Create / Edit expense or recurring bill */}
      <Modal visible={showCreateModal} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, modalContainer, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              {editingRecurring
                ? 'Editar Conta Recorrente'
                : editingExpense
                  ? 'Editar Despesa'
                  : tab === 'recurring'
                    ? 'Nova Conta Recorrente'
                    : 'Nova Despesa Avulsa'}
            </Text>

            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Descrição</Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder={
                  tab === 'recurring' || editingRecurring
                    ? 'Ex.: Luz, Água, Internet'
                    : 'Ex.: Farmácia, Gás'
                }
                placeholderTextColor={colors.textSecondary}
                style={[
                  styles.input,
                  { backgroundColor: colors.background, borderColor: colors.border, color: colors.textPrimary },
                ]}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Categoria</Text>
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
            </View>

            {!editingExpense && (tab === 'recurring' || editingRecurring) ? (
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
              <View style={[styles.fieldGroup, { flex: 1 }]}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Dia venc.</Text>
                <TextInput
                  value={dueDayText}
                  onChangeText={setDueDayText}
                  placeholder="Ex.: 15"
                  keyboardType="number-pad"
                  maxLength={2}
                  placeholderTextColor={colors.textSecondary}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                      color: colors.textPrimary,
                    },
                  ]}
                />
              </View>
              {!isVariable ? (
                <View style={[styles.fieldGroup, { flex: 2 }]}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Valor (R$)</Text>
                  <TextInput
                    value={amountText}
                    onChangeText={setAmountText}
                    placeholder="Ex.: 150,00"
                    keyboardType="decimal-pad"
                    placeholderTextColor={colors.textSecondary}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.background,
                        borderColor: colors.border,
                        color: colors.textPrimary,
                      },
                    ]}
                  />
                </View>
              ) : null}
            </View>

            <View style={styles.modalActions}>
              <Pressable onPress={closeCreateModal} style={styles.cancelBtn}>
                <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>Cancelar</Text>
              </Pressable>
              <Pressable
                onPress={handleCreateSubmit}
                style={[styles.confirmBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={{ color: '#FFF', fontWeight: '700' }}>
                  {editingRecurring || editingExpense ? 'Atualizar' : 'Salvar'}
                </Text>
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
  screenTitle: { fontSize: 22, fontWeight: '800', textAlign: 'center' },
  segment: { flexDirection: 'row', borderRadius: 14, borderWidth: 1, padding: 4 },
  segmentBtn: { flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center' },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  list: { paddingHorizontal: 16, gap: 12, paddingBottom: 96 },
  emptyCard: { borderRadius: 16, borderWidth: 1, padding: 24 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  cardBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  amountText: { fontSize: 17, fontWeight: '800' },
  smallIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { borderRadius: 20, borderWidth: 1, padding: 20, gap: 14 },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  fieldGroup: { gap: 5 },
  fieldLabel: { fontSize: 12, fontWeight: '600' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15 },
  catChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 4 },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 10 },
  confirmBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12 },
  secondaryModalBtn: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  confirmBtnFull: {
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
});
