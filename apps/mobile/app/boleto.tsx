import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Clipboard from 'expo-clipboard';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { parseBrazilianBoleto, type ParsedBoleto } from '@hestia/shared';
import { api, type CategoryDTO, type ExpenseDTO } from '../src/lib/api';
import { formatBRL, getCurrentMonth, parseMoneyInput } from '../src/lib/format';
import { useResponsiveLayout } from '../src/hooks/useResponsiveLayout';
import { useTheme } from '../src/theme/ThemeContext';

type Step = 'capture' | 'confirm';

const INSTALLMENT_PRESETS = [1, 2, 3, 4, 6, 10, 12] as const;

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function addMonthsClamped(baseIsoDate: string, monthOffset: number): Date {
  const [y, m, d] = baseIsoDate.split('-').map(Number);
  const baseYear = y ?? 2026;
  const baseMonthIdx = (m ?? 1) - 1;
  const baseDay = d ?? 1;

  const targetMonthTotal = baseYear * 12 + baseMonthIdx + monthOffset;
  const targetYear = Math.floor(targetMonthTotal / 12);
  const targetMonthIdx = targetMonthTotal % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonthIdx + 1, 0)).getUTCDate();
  const clampedDay = Math.min(baseDay, lastDay);

  return new Date(Date.UTC(targetYear, targetMonthIdx, clampedDay, 12, 0, 0));
}

export default function BoletoScannerScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { contentContainer } = useResponsiveLayout();
  const [permission, requestPermission] = useCameraPermissions();

  const [step, setStep] = useState<Step>('capture');
  const [rawInput, setRawInput] = useState('');
  const [scannedLock, setScannedLock] = useState(false);
  const [parsed, setParsed] = useState<ParsedBoleto | null>(null);

  // Confirm form
  const [mode, setMode] = useState<'new' | 'update'>('new');
  const [title, setTitle] = useState('');
  const [amountText, setAmountText] = useState('');
  const [dueDateText, setDueDateText] = useState(getTodayIsoDate());
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [unpaidBills, setUnpaidBills] = useState<ExpenseDTO[]>([]);
  const [selectedExpenseId, setSelectedExpenseId] = useState('');
  const [installments, setInstallments] = useState(1);
  const [customInstallmentsMode, setCustomInstallmentsMode] = useState(false);
  const [customInstallmentsText, setCustomInstallmentsText] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const cats = await api.listCategories();
        setCategories(cats);
        if (cats[0]) {
          setSelectedCategoryId(cats[0].id);
        }
      } catch {
        // ignore until needed
      }
    })();
  }, []);

  async function loadMatchingBills(dueDateIso: string, boleto: ParsedBoleto) {
    const targetMonth = /^\d{4}-\d{2}/.test(dueDateIso)
      ? dueDateIso.slice(0, 7)
      : getCurrentMonth();

    try {
      const expenses = await api.listExpenses(targetMonth);
      const unpaid = expenses.filter((e) => e.status !== 'PAID');
      setUnpaidBills(unpaid);

      // Prefer an AWAITING_AMOUNT bill matching the boleto segment/title
      const normalizedTitle = boleto.suggestedTitle.toLowerCase();
      const smartMatch =
        unpaid.find(
          (e) =>
            e.status === 'AWAITING_AMOUNT' &&
            (e.title.toLowerCase().includes('energia') && normalizedTitle.includes('energia') ||
              e.title.toLowerCase().includes('luz') && normalizedTitle.includes('energia') ||
              e.title.toLowerCase().includes('água') && normalizedTitle.includes('água') ||
              e.title.toLowerCase().includes('agua') && normalizedTitle.includes('água') ||
              e.title.toLowerCase().includes('internet') && normalizedTitle.includes('internet')),
        ) ?? unpaid.find((e) => e.status === 'AWAITING_AMOUNT');

      if (smartMatch) {
        setSelectedExpenseId(smartMatch.id);
        setMode('update');
      } else if (unpaid[0]) {
        setSelectedExpenseId(unpaid[0].id);
        setMode('new');
      } else {
        setSelectedExpenseId('');
        setMode('new');
      }
    } catch {
      setUnpaidBills([]);
      setSelectedExpenseId('');
      setMode('new');
    }
  }

  function applyDecodedBoleto(boleto: ParsedBoleto) {
    setParsed(boleto);
    setTitle(boleto.suggestedTitle);
    setAmountText(boleto.amount ? boleto.amount.toFixed(2).replace('.', ',') : '');
    const resolvedDate = boleto.dueDate ?? getTodayIsoDate();
    setDueDateText(resolvedDate);
    setInstallments(1);
    setCustomInstallmentsMode(false);
    setCustomInstallmentsText('');

    // Suggest matching category if available
    const matchedCat = categories.find(
      (c) => c.name.toLowerCase() === boleto.suggestedCategoryName.toLowerCase(),
    );
    if (matchedCat) {
      setSelectedCategoryId(matchedCat.id);
    }

    setStep('confirm');
    void loadMatchingBills(resolvedDate, boleto);
  }

  function handleDecodeText(input: string) {
    const result = parseBrazilianBoleto(input);
    if (!result) {
      Alert.alert(
        'Código não reconhecido',
        'Informe um código de barras (44 dígitos) ou linha digitável (47 ou 48 dígitos) de um boleto brasileiro.',
      );
      return;
    }
    applyDecodedBoleto(result);
  }

  async function handlePasteClipboard() {
    try {
      const clip = await Clipboard.getStringAsync();
      if (!clip?.trim()) {
        Alert.alert('Área de transferência vazia', 'Copie a linha digitável do boleto primeiro.');
        return;
      }
      setRawInput(clip.trim());
      handleDecodeText(clip.trim());
    } catch {
      Alert.alert('Erro', 'Não foi possível ler a área de transferência.');
    }
  }

  function handleBarcodeScanned(data: string) {
    if (scannedLock) return;
    const result = parseBrazilianBoleto(data);
    if (!result) return;
    setScannedLock(true);
    applyDecodedBoleto(result);
  }

  async function handleSave(markAsPaid: boolean) {
    const numericAmount = parseMoneyInput(amountText);
    if (!numericAmount || numericAmount <= 0) {
      Alert.alert('Valor inválido', 'Informe um valor maior que zero para o boleto.');
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDateText.trim())) {
      Alert.alert('Data inválida', 'Use o formato AAAA-MM-DD (ex.: 2026-12-20).');
      return;
    }

    const dueDate = new Date(`${dueDateText.trim()}T12:00:00.000Z`);

    setSaving(true);
    try {
      if (mode === 'update' && selectedExpenseId) {
        if (markAsPaid) {
          await api.payExpense(selectedExpenseId, numericAmount);
        } else {
          await api.updateExpense(selectedExpenseId, {
            amount: numericAmount,
            dueDate,
            status: 'PENDING',
          });
        }
      } else {
        if (!title.trim()) {
          Alert.alert('Atenção', 'Informe um título para a despesa.');
          setSaving(false);
          return;
        }
        const catId = selectedCategoryId || categories[0]?.id;
        if (!catId) {
          Alert.alert('Atenção', 'Nenhuma categoria disponível.');
          setSaving(false);
          return;
        }

        const totalInstallments =
          parsed?.type === 'BANK'
            ? customInstallmentsMode
              ? Math.max(1, Math.min(120, Number.parseInt(customInstallmentsText, 10) || 1))
              : installments
            : 1;

        if (totalInstallments <= 1) {
          await api.createExpense({
            categoryId: catId,
            title: title.trim(),
            amount: numericAmount,
            dueDate,
            status: markAsPaid ? 'PAID' : 'PENDING',
          });
        } else {
          const baseTitle = title.trim();
          const trimmedDate = dueDateText.trim();
          for (let i = 0; i < totalInstallments; i += 1) {
            await api.createExpense({
              categoryId: catId,
              title: `${baseTitle} (${i + 1}/${totalInstallments})`,
              amount: numericAmount,
              dueDate: addMonthsClamped(trimmedDate, i),
              status: i === 0 && markAsPaid ? 'PAID' : 'PENDING',
            });
          }
        }
      }

      router.back();
    } catch (err) {
      Alert.alert('Erro ao salvar', err instanceof Error ? err.message : 'Tente novamente.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        {/* Top bar */}
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <Pressable onPress={() => router.back()} style={styles.closeBtn}>
            <Ionicons name="close" size={24} color={colors.textPrimary} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
            {step === 'capture' ? 'Ler Boleto' : 'Confirmar Boleto'}
          </Text>
          <View style={{ width: 32 }} />
        </View>

        {step === 'capture' ? (
          <ScrollView
            contentContainerStyle={[styles.content, contentContainer]}
            keyboardShouldPersistTaps="handled"
          >
            {/* Camera barcode scanner */}
            <View
              style={[
                styles.cameraBox,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {permission?.granted ? (
                <View style={styles.cameraWrapper}>
                  <CameraView
                    style={StyleSheet.absoluteFill}
                    barcodeScannerSettings={{
                      barcodeTypes: ['itf14', 'codabar', 'code128', 'code39'],
                    }}
                    onBarcodeScanned={({ data }) => handleBarcodeScanned(data)}
                  />
                  <View style={styles.guideOverlay}>
                    <View style={[styles.guideBar, { borderColor: colors.primary }]} />
                    <Text style={styles.guideText}>
                      Alinhe o código de barras do boleto na faixa horizontal
                    </Text>
                  </View>
                </View>
              ) : (
                <View style={styles.permissionBox}>
                  <Ionicons name="barcode-outline" size={38} color={colors.primary} />
                  <Text style={[styles.permTitle, { color: colors.textPrimary }]}>
                    Ler código de barras com a câmera
                  </Text>
                  <Text style={{ color: colors.textSecondary, textAlign: 'center', fontSize: 13 }}>
                    Permita o acesso à câmera ou cole a linha digitável abaixo.
                  </Text>
                  <Pressable
                    onPress={() => void requestPermission()}
                    style={[styles.permBtn, { backgroundColor: colors.primary }]}
                  >
                    <Text style={{ color: '#FFF', fontWeight: '700' }}>Permitir Câmera</Text>
                  </Pressable>
                </View>
              )}
            </View>

            {/* Paste from clipboard CTA */}
            <Pressable
              onPress={() => void handlePasteClipboard()}
              style={({ pressed }) => [
                styles.pasteBtn,
                {
                  backgroundColor: pressed ? colors.primaryHover : colors.primary,
                },
              ]}
            >
              <Ionicons name="clipboard-outline" size={20} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>
                Colar Linha Digitável
              </Text>
            </Pressable>

            {/* Manual digitable line input */}
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                Ou digite / cole o código do boleto
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                Compatível com boletos bancários (47 dígitos) e contas de água, luz, gás e internet (48 dígitos).
              </Text>
              <TextInput
                value={rawInput}
                onChangeText={setRawInput}
                placeholder="Ex.: 34191.09008 63571.277308..."
                placeholderTextColor={colors.textSecondary}
                keyboardType="number-pad"
                multiline
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    color: colors.textPrimary,
                    minHeight: 72,
                  },
                ]}
              />
              <Pressable
                onPress={() => handleDecodeText(rawInput)}
                disabled={rawInput.replace(/\D/g, '').length < 44}
                style={[
                  styles.secondaryBtn,
                  {
                    borderColor: colors.primary,
                    opacity: rawInput.replace(/\D/g, '').length < 44 ? 0.5 : 1,
                  },
                ]}
              >
                <Text style={{ color: colors.primary, fontWeight: '700' }}>
                  Decodificar Boleto
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        ) : (
          <ScrollView
            contentContainerStyle={[styles.content, contentContainer]}
            keyboardShouldPersistTaps="handled"
          >
            {/* Decoded Boleto Banner */}
            {parsed ? (
              <View
                style={[
                  styles.card,
                  { backgroundColor: colors.surface, borderColor: `${colors.primary}66` },
                ]}
              >
                <View style={styles.badgeRow}>
                  <View style={[styles.typeBadge, { backgroundColor: `${colors.primary}20` }]}>
                    <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>
                      {parsed.type === 'BANK' ? 'BOLETO BANCÁRIO' : 'CONCESSIONÁRIA'}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      setScannedLock(false);
                      setStep('capture');
                    }}
                  >
                    <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>
                      Ler outro
                    </Text>
                  </Pressable>
                </View>

                <Text style={[styles.issuerTitle, { color: colors.textPrimary }]}>
                  {parsed.issuerName}
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: 11 }} numberOfLines={2}>
                  {parsed.digitableLine}
                </Text>
              </View>
            ) : null}

            {/* Choose mode if there are unpaid bills */}
            {unpaidBills.length > 0 ? (
              <View
                style={[
                  styles.segment,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Pressable
                  onPress={() => setMode('update')}
                  style={[
                    styles.segmentBtn,
                    mode === 'update' && { backgroundColor: colors.primary },
                  ]}
                >
                  <Text
                    style={{
                      color: mode === 'update' ? '#FFF' : colors.textSecondary,
                      fontWeight: '700',
                      fontSize: 12,
                    }}
                  >
                    Atualizar conta existente
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setMode('new')}
                  style={[
                    styles.segmentBtn,
                    mode === 'new' && { backgroundColor: colors.primary },
                  ]}
                >
                  <Text
                    style={{
                      color: mode === 'new' ? '#FFF' : colors.textSecondary,
                      fontWeight: '700',
                      fontSize: 12,
                    }}
                  >
                    Criar nova despesa
                  </Text>
                </Pressable>
              </View>
            ) : null}

            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {mode === 'update' && unpaidBills.length > 0 ? (
                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>
                    Selecione a conta a atualizar
                  </Text>
                  <View style={styles.chipWrap}>
                    {unpaidBills.map((bill) => {
                      const active = bill.id === selectedExpenseId;
                      return (
                        <Pressable
                          key={bill.id}
                          onPress={() => setSelectedExpenseId(bill.id)}
                          style={[
                            styles.chip,
                            {
                              borderColor: active ? colors.primary : colors.border,
                              backgroundColor: active ? `${colors.primary}20` : colors.background,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: active ? colors.primary : colors.textPrimary,
                              fontWeight: '700',
                              fontSize: 12,
                            }}
                          >
                            {bill.title}
                            {bill.status === 'AWAITING_AMOUNT'
                              ? ' (Aguardando valor)'
                              : bill.amount
                                ? ` (${formatBRL(bill.amount)})`
                                : ''}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : (
                <>
                  <View style={styles.field}>
                    <Text style={[styles.label, { color: colors.textSecondary }]}>Título</Text>
                    <TextInput
                      value={title}
                      onChangeText={setTitle}
                      placeholder="Ex.: Energia Elétrica"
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

                  <View style={styles.field}>
                    <Text style={[styles.label, { color: colors.textSecondary }]}>Categoria</Text>
                    <View style={styles.chipWrap}>
                      {categories.map((cat) => {
                        const active = cat.id === selectedCategoryId;
                        return (
                          <Pressable
                            key={cat.id}
                            onPress={() => setSelectedCategoryId(cat.id)}
                            style={[
                              styles.chip,
                              {
                                borderColor: active ? cat.color : colors.border,
                                backgroundColor: active ? `${cat.color}22` : colors.background,
                              },
                            ]}
                          >
                            <Text
                              style={{
                                color: active ? cat.color : colors.textPrimary,
                                fontWeight: '700',
                                fontSize: 12,
                              }}
                            >
                              {cat.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  {parsed?.type === 'BANK' ? (
                    <View style={styles.field}>
                      <Text style={[styles.label, { color: colors.textSecondary }]}>
                        Parcelamento (repetir nos próximos meses)
                      </Text>
                      <View style={styles.chipWrap}>
                        {INSTALLMENT_PRESETS.map((qty) => {
                          const active = !customInstallmentsMode && installments === qty;
                          return (
                            <Pressable
                              key={qty}
                              onPress={() => {
                                setCustomInstallmentsMode(false);
                                setInstallments(qty);
                              }}
                              style={[
                                styles.chip,
                                {
                                  borderColor: active ? colors.primary : colors.border,
                                  backgroundColor: active
                                    ? `${colors.primary}20`
                                    : colors.background,
                                },
                              ]}
                            >
                              <Text
                                style={{
                                  color: active ? colors.primary : colors.textPrimary,
                                  fontWeight: '700',
                                  fontSize: 12,
                                }}
                              >
                                {qty === 1 ? '1x (À vista)' : `${qty}x`}
                              </Text>
                            </Pressable>
                          );
                        })}
                        <Pressable
                          onPress={() => {
                            setCustomInstallmentsMode(true);
                            if (!customInstallmentsText) setCustomInstallmentsText('15');
                          }}
                          style={[
                            styles.chip,
                            {
                              borderColor: customInstallmentsMode ? colors.primary : colors.border,
                              backgroundColor: customInstallmentsMode
                                ? `${colors.primary}20`
                                : colors.background,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: customInstallmentsMode ? colors.primary : colors.textPrimary,
                              fontWeight: '700',
                              fontSize: 12,
                            }}
                          >
                            +12x (Outro)
                          </Text>
                        </Pressable>
                      </View>

                      {customInstallmentsMode ? (
                        <TextInput
                          value={customInstallmentsText}
                          onChangeText={(t) => setCustomInstallmentsText(t.replace(/\D/g, '').slice(0, 3))}
                          placeholder="Quantidade de parcelas (ex.: 18, 24, 36)"
                          placeholderTextColor={colors.textSecondary}
                          keyboardType="number-pad"
                          style={[
                            styles.input,
                            {
                              backgroundColor: colors.background,
                              borderColor: colors.primary,
                              color: colors.textPrimary,
                              marginTop: 4,
                            },
                          ]}
                        />
                      ) : null}

                      {(customInstallmentsMode
                        ? Number.parseInt(customInstallmentsText, 10) || 1
                        : installments) > 1 ? (
                        <Text style={{ color: colors.textSecondary, fontSize: 11 }}>
                          Serão lançadas{' '}
                          {customInstallmentsMode
                            ? Number.parseInt(customInstallmentsText, 10) || 1
                            : installments}{' '}
                          parcelas mensais (1/
                          {customInstallmentsMode
                            ? Number.parseInt(customInstallmentsText, 10) || 1
                            : installments}{' '}
                          até o final). Apenas a 1ª parcela será marcada como paga se escolher
                          "Salvar e Pagar".
                        </Text>
                      ) : null}
                    </View>
                  ) : null}
                </>
              )}

              <View style={styles.rowFields}>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>Valor (R$)</Text>
                  <TextInput
                    value={amountText}
                    onChangeText={setAmountText}
                    placeholder="0,00"
                    placeholderTextColor={colors.textSecondary}
                    keyboardType="decimal-pad"
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.background,
                        borderColor: colors.border,
                        color: colors.textPrimary,
                        fontWeight: '700',
                      },
                    ]}
                  />
                </View>

                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>
                    Vencimento (AAAA-MM-DD)
                  </Text>
                  <TextInput
                    value={dueDateText}
                    onChangeText={setDueDateText}
                    placeholder="2026-12-20"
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
              </View>

              <View style={styles.actionRow}>
                <Pressable
                  onPress={() => void handleSave(false)}
                  disabled={saving}
                  style={[
                    styles.actionBtn,
                    {
                      borderColor: colors.border,
                      backgroundColor: colors.background,
                      opacity: saving ? 0.6 : 1,
                    },
                  ]}
                >
                  <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 13 }}>
                    Salvar Pendente
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => void handleSave(true)}
                  disabled={saving}
                  style={[
                    styles.actionBtn,
                    {
                      borderColor: colors.primary,
                      backgroundColor: colors.primary,
                      opacity: saving ? 0.6 : 1,
                    },
                  ]}
                >
                  {saving ? (
                    <ActivityIndicator color="#FFF" />
                  ) : (
                    <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>
                      Salvar e Pagar
                    </Text>
                  )}
                </Pressable>
              </View>
            </View>
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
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
  closeBtn: { padding: 4 },
  headerTitle: { fontSize: 17, fontWeight: '700' },
  content: {
    padding: 16,
    paddingBottom: 40,
    gap: 16,
  },
  cameraBox: {
    height: 220,
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  cameraWrapper: { flex: 1, position: 'relative' },
  guideOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    gap: 12,
  },
  guideBar: {
    width: '100%',
    height: 68,
    borderWidth: 2,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.18)',
  },
  guideText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  permissionBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 10,
  },
  permTitle: { fontSize: 15, fontWeight: '700' },
  permBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 4,
  },
  pasteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  secondaryBtn: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  typeBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  issuerTitle: { fontSize: 18, fontWeight: '800' },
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
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: '600' },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  rowFields: {
    flexDirection: 'row',
    gap: 10,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  actionBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
