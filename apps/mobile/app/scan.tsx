import React, { useEffect, useRef, useState } from 'react';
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
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { WebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import {
  formatShortStoreName,
  normalizeProductName,
  suggestCategoryNameForStore,
  type ParsedReceiptItem,
} from '@hestia/shared';
import { api, ApiError, type CategoryDTO, type ParsedNfceDTO } from '../src/lib/api';
import { formatBRL, parseMoneyInput } from '../src/lib/format';
import { useTheme } from '../src/theme/ThemeContext';

const SefazWebView = WebView as unknown as React.ComponentType<
  WebViewProps & { ref?: React.Ref<WebView> }
>;

interface ManualItemDraft {
  id: string;
  name: string;
  qty: string;
  unitPrice: string;
}

export default function ScanScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();

  const [mode, setMode] = useState<'qr' | 'manual'>('qr');
  const [scanned, setScanned] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [manualUrl, setManualUrl] = useState('');

  // Assisted SEFAZ WebView state (for states requiring CAPTCHA, e.g. SEFAZ-MG)
  const webViewRef = useRef<WebView>(null);
  const [webViewUrl, setWebViewUrl] = useState<string | null>(null);
  const [extractingHtml, setExtractingHtml] = useState(false);

  // Categories for tagging the purchase (Mercado, Farmácia, etc.)
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');

  useEffect(() => {
    api
      .listCategories()
      .then((list) => {
        setCategories(list);
        const market = list.find((c) => c.name.toLowerCase() === 'mercado') ?? list[0];
        if (market) setSelectedCategoryId(market.id);
      })
      .catch(() => {});
  }, []);

  function applySuggestedCategory(name: string) {
    const suggested = suggestCategoryNameForStore(name).toLowerCase();
    const match = categories.find((c) => c.name.toLowerCase() === suggested);
    if (match) {
      setSelectedCategoryId(match.id);
    }
  }

  // Review state after NFC-e parse
  const [parsedReceipt, setParsedReceipt] = useState<ParsedNfceDTO | null>(null);
  const [reviewItems, setReviewItems] = useState<ParsedReceiptItem[]>([]);

  // Manual purchase state
  const [storeName, setStoreName] = useState('');
  const [manualItems, setManualItems] = useState<ManualItemDraft[]>([
    { id: '1', name: '', qty: '1', unitPrice: '' },
  ]);

  async function handleParseUrl(url: string) {
    const trimmed = url.trim();
    if (!trimmed.startsWith('http')) {
      Alert.alert('QR inválido', 'O QR Code lido não parece ser uma URL de NFC-e.');
      setScanned(false);
      return;
    }

    setManualUrl(trimmed);
    setParsing(true);
    try {
      const result = await api.parseNfce(trimmed);
      setParsedReceipt(result);
      setReviewItems(result.items);
      applySuggestedCategory(result.store.name);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'NFCE_CAPTCHA_REQUIRED') {
        setWebViewUrl(trimmed);
        setScanned(false);
        return;
      }

      Alert.alert(
        'Não foi possível ler a NFC-e',
        err instanceof Error ? err.message : 'Tente novamente ou use o cadastro manual.',
        [
          { text: 'Tentar novamente', onPress: () => setScanned(false) },
          {
            text: 'Abrir no navegador interno',
            onPress: () => {
              setWebViewUrl(trimmed);
              setScanned(false);
            },
          },
          {
            text: 'Cadastro Manual',
            onPress: () => {
              setScanned(false);
              setMode('manual');
            },
          },
        ],
      );
    } finally {
      setParsing(false);
    }
  }

  function triggerWebViewExtraction() {
    if (!webViewRef.current) return;
    setExtractingHtml(true);
    webViewRef.current.injectJavaScript(`
      (function() {
        try {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            url: window.location.href,
            html: document.documentElement.outerHTML
          }));
        } catch (e) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ error: String(e) }));
        }
      })();
      true;
    `);
  }

  async function handleWebViewMessage(event: WebViewMessageEvent) {
    try {
      const payload = JSON.parse(event.nativeEvent.data) as {
        url?: string;
        html?: string;
        error?: string;
      };

      if (payload.error || !payload.html || !payload.url) {
        Alert.alert('Erro', 'Não foi possível capturar o conteúdo da página.');
        return;
      }

      const result = await api.parseNfceHtml(payload.url, payload.html);
      setWebViewUrl(null);
      setParsedReceipt(result);
      setReviewItems(result.items);
      applySuggestedCategory(result.store.name);
    } catch (err) {
      Alert.alert(
        'Itens ainda não encontrados',
        err instanceof Error
          ? err.message
          : 'Conclua a verificação da SEFAZ e aguarde a lista de produtos aparecer na tela antes de tocar em "Extrair Itens".',
      );
    } finally {
      setExtractingHtml(false);
    }
  }

  async function handleConfirmParsedReceipt() {
    if (!parsedReceipt) return;
    setSaving(true);
    try {
      const totalAmount = Number(
        reviewItems.reduce((sum, item) => sum + item.totalPrice, 0).toFixed(2),
      );
      await api.createReceipt({
        storeName: parsedReceipt.store.name,
        storeCnpj: parsedReceipt.store.cnpj,
        storeCity: parsedReceipt.store.city,
        categoryId: selectedCategoryId || undefined,
        purchasedAt: new Date(parsedReceipt.purchasedAt),
        totalAmount: totalAmount > 0 ? totalAmount : parsedReceipt.totalAmount,
        nfceUrl: parsedReceipt.nfceUrl,
        source: 'NFCE_QR',
        items: reviewItems,
      });
      Alert.alert('Compra salva!', 'Os itens foram adicionados ao histórico e a despesa foi lançada na categoria selecionada.');
      router.back();
    } catch (err) {
      Alert.alert('Erro ao salvar', err instanceof Error ? err.message : 'Tente novamente.');
    } finally {
      setSaving(false);
    }
  }

  function addManualItemRow() {
    setManualItems((prev) => [
      ...prev,
      { id: String(Date.now()), name: '', qty: '1', unitPrice: '' },
    ]);
  }

  function updateManualRow(id: string, field: keyof ManualItemDraft, value: string) {
    setManualItems((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: value } : row)),
    );
  }

  async function handleSaveManualReceipt() {
    if (storeName.trim().length < 2) {
      Alert.alert('Atenção', 'Informe o nome do mercado.');
      return;
    }

    const items: ParsedReceiptItem[] = [];
    for (const row of manualItems) {
      if (!row.name.trim()) continue;
      const qty = parseMoneyInput(row.qty) ?? 1;
      const unitPrice = parseMoneyInput(row.unitPrice);
      if (!unitPrice) {
        Alert.alert('Atenção', `Informe o preço unitário de "${row.name}".`);
        return;
      }
      const norm = normalizeProductName(row.name.trim());
      items.push({
        rawName: row.name.trim(),
        canonicalName: norm.canonicalName,
        normalizedKey: norm.normalizedKey,
        quantity: qty,
        unit: norm.unit,
        unitPrice,
        totalPrice: Number((qty * unitPrice).toFixed(2)),
      });
    }

    if (items.length === 0) {
      Alert.alert('Atenção', 'Adicione pelo menos 1 produto.');
      return;
    }

    const totalAmount = Number(items.reduce((sum, i) => sum + i.totalPrice, 0).toFixed(2));
    setSaving(true);
    try {
      await api.createReceipt({
        storeName: storeName.trim(),
        categoryId: selectedCategoryId || undefined,
        purchasedAt: new Date(),
        totalAmount,
        source: 'MANUAL',
        items,
      });
      Alert.alert('Compra salva!', 'Compra registrada e lançada automaticamente na categoria selecionada.');
      router.back();
    } catch (err) {
      Alert.alert('Erro', err instanceof Error ? err.message : 'Falha ao salvar compra');
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Registrar Compra</Text>
        <Pressable
          onPress={() => router.back()}
          style={[styles.closeBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Ionicons name="close" size={20} color={colors.textPrimary} />
        </Pressable>
      </View>

      {!parsedReceipt ? (
        <View style={[styles.segment, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Pressable
            onPress={() => setMode('qr')}
            style={[styles.segmentBtn, mode === 'qr' && { backgroundColor: colors.primary }]}
          >
            <Text style={{ color: mode === 'qr' ? '#FFF' : colors.textSecondary, fontWeight: '700' }}>
              QR Code NFC-e
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setMode('manual')}
            style={[styles.segmentBtn, mode === 'manual' && { backgroundColor: colors.primary }]}
          >
            <Text style={{ color: mode === 'manual' ? '#FFF' : colors.textSecondary, fontWeight: '700' }}>
              Cadastro Manual
            </Text>
          </Pressable>
        </View>
      ) : null}

      {/* Review screen after NFC-e parse */}
      {parsedReceipt ? (
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
              NFC-e ({parsedReceipt.uf}) · {reviewItems.length} itens
            </Text>
            <Text style={[styles.storeTitle, { color: colors.textPrimary }]}>
              {formatShortStoreName(parsedReceipt.store.name)}
            </Text>
            <Text style={[styles.bigTotal, { color: colors.primary }]}>
              {formatBRL(parsedReceipt.totalAmount)}
            </Text>

            {categories.length > 0 ? (
              <View style={{ gap: 6, marginTop: 4 }}>
                <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>
                  Categoria da compra
                </Text>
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
            ) : null}
          </View>

          <Text style={[styles.subHeading, { color: colors.textSecondary }]}>
            Conferência rápida (nomes limpos)
          </Text>

          {reviewItems.map((item, idx) => (
            <View
              key={`${item.normalizedKey}-${idx}`}
              style={[styles.itemCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <TextInput
                value={item.canonicalName}
                onChangeText={(text) => {
                  const norm = normalizeProductName(text);
                  setReviewItems((prev) =>
                    prev.map((it, i) =>
                      i === idx
                        ? { ...it, canonicalName: text, normalizedKey: norm.normalizedKey }
                        : it,
                    ),
                  );
                }}
                style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 15 }}
              />
              <View style={styles.itemMeta}>
                <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                  {item.quantity} × {formatBRL(item.unitPrice)}
                </Text>
                <Text style={{ color: colors.textPrimary, fontWeight: '700' }}>
                  {formatBRL(item.totalPrice)}
                </Text>
              </View>
            </View>
          ))}

          <Pressable
            onPress={handleConfirmParsedReceipt}
            disabled={saving}
            style={[styles.primaryBtn, { backgroundColor: colors.primary, opacity: saving ? 0.7 : 1 }]}
          >
            {saving ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <Text style={styles.primaryBtnText}>Confirmar e Salvar Compra</Text>
            )}
          </Pressable>
        </ScrollView>
      ) : mode === 'qr' ? (
        <ScrollView contentContainerStyle={styles.scroll}>
          {parsing ? (
            <View style={[styles.cameraPlaceholder, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={{ color: colors.textPrimary, fontWeight: '700' }}>
                Lendo nota fiscal na SEFAZ...
              </Text>
            </View>
          ) : !permission?.granted ? (
            <View style={[styles.cameraPlaceholder, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Ionicons name="camera-outline" size={40} color={colors.primary} />
              <Text style={{ color: colors.textPrimary, fontWeight: '700', textAlign: 'center' }}>
                Permita o acesso à câmera para escanear o QR Code da NFC-e
              </Text>
              <Pressable
                onPress={requestPermission}
                style={[styles.primaryBtn, { backgroundColor: colors.primary, paddingHorizontal: 20 }]}
              >
                <Text style={styles.primaryBtnText}>Permitir Câmera</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.cameraWrap}>
              <CameraView
                style={styles.camera}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={
                  scanned
                    ? undefined
                    : ({ data }) => {
                        setScanned(true);
                        void handleParseUrl(data);
                      }
                }
              />
              <View style={[styles.viewfinder, { borderColor: colors.primary }]} />
            </View>
          )}

          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>
              Ou cole a URL do QR Code da NFC-e:
            </Text>
            <TextInput
              value={manualUrl}
              onChangeText={setManualUrl}
              placeholder="https://..."
              autoCapitalize="none"
              placeholderTextColor={colors.textSecondary}
              style={[
                styles.input,
                { backgroundColor: colors.background, borderColor: colors.border, color: colors.textPrimary },
              ]}
            />
            <Pressable
              onPress={() => handleParseUrl(manualUrl)}
              disabled={parsing || !manualUrl.trim()}
              style={[
                styles.primaryBtn,
                { backgroundColor: colors.primary, opacity: parsing || !manualUrl.trim() ? 0.5 : 1 },
              ]}
            >
              <Text style={styles.primaryBtnText}>Consultar NFC-e</Text>
            </Pressable>
          </View>
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>
              Mercado / Estabelecimento
            </Text>
            <TextInput
              value={storeName}
              onChangeText={(text) => {
                setStoreName(text);
                applySuggestedCategory(text);
              }}
              placeholder="Ex.: Mercado do Bairro, Drogaria..."
              placeholderTextColor={colors.textSecondary}
              style={[
                styles.input,
                { backgroundColor: colors.background, borderColor: colors.border, color: colors.textPrimary },
              ]}
            />

            {categories.length > 0 ? (
              <View style={{ gap: 6 }}>
                <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>
                  Categoria
                </Text>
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
            ) : null}
          </View>

          {manualItems.map((row, idx) => (
            <View
              key={row.id}
              style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>
                Item {idx + 1}
              </Text>
              <TextInput
                value={row.name}
                onChangeText={(v) => updateManualRow(row.id, 'name', v)}
                placeholder="Produto (ex.: Café Pilão 500g)"
                placeholderTextColor={colors.textSecondary}
                style={[
                  styles.input,
                  { backgroundColor: colors.background, borderColor: colors.border, color: colors.textPrimary },
                ]}
              />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TextInput
                  value={row.qty}
                  onChangeText={(v) => updateManualRow(row.id, 'qty', v)}
                  placeholder="Qtd"
                  keyboardType="decimal-pad"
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
                <TextInput
                  value={row.unitPrice}
                  onChangeText={(v) => updateManualRow(row.id, 'unitPrice', v)}
                  placeholder="Preço unit. (ex.: 18,90)"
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
              </View>
            </View>
          ))}

          <Pressable
            onPress={addManualItemRow}
            style={[styles.secondaryBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}
          >
            <Ionicons name="add" size={18} color={colors.primary} />
            <Text style={{ color: colors.textPrimary, fontWeight: '700' }}>Adicionar outro item</Text>
          </Pressable>

          <Pressable
            onPress={handleSaveManualReceipt}
            disabled={saving}
            style={[styles.primaryBtn, { backgroundColor: colors.primary, opacity: saving ? 0.7 : 1 }]}
          >
            {saving ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <Text style={styles.primaryBtnText}>Salvar Compra Manual</Text>
            )}
          </Pressable>
        </ScrollView>
      )}

      {/* Assisted SEFAZ WebView Modal (human completes CAPTCHA, then taps Extract Items) */}
      <Modal visible={!!webViewUrl} animationType="slide">
        <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
          <View style={[styles.webHeader, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.textPrimary, fontWeight: '800', fontSize: 16 }}>
                Verificação SEFAZ
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                Confirme o CAPTCHA abaixo. Quando os produtos aparecerem, toque em &quot;Extrair Itens&quot;.
              </Text>
            </View>
            <Pressable
              onPress={() => setWebViewUrl(null)}
              style={[styles.closeBtn, { backgroundColor: colors.background, borderColor: colors.border }]}
            >
              <Ionicons name="close" size={20} color={colors.textPrimary} />
            </Pressable>
          </View>

          {webViewUrl ? (
            <SefazWebView
              ref={webViewRef}
              source={{ uri: webViewUrl }}
              style={{ flex: 1 }}
              javaScriptEnabled
              domStorageEnabled
              onMessage={handleWebViewMessage}
            />
          ) : null}

          <View style={[styles.webFooter, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
            <Pressable
              onPress={triggerWebViewExtraction}
              disabled={extractingHtml}
              style={[
                styles.primaryBtn,
                { backgroundColor: colors.primary, opacity: extractingHtml ? 0.7 : 1 },
              ]}
            >
              {extractingHtml ? (
                <ActivityIndicator color="#FFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Extrair Itens da Nota</Text>
              )}
            </Pressable>
          </View>
        </SafeAreaView>
      </Modal>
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
  title: { fontSize: 20, fontWeight: '800' },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segment: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
  },
  segmentBtn: { flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center' },
  scroll: { padding: 16, gap: 14, paddingBottom: 40 },
  cameraWrap: {
    height: 290,
    borderRadius: 20,
    overflow: 'hidden',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  camera: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  viewfinder: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderWidth: 3,
    borderRadius: 20,
  },
  cameraPlaceholder: {
    height: 240,
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  storeTitle: { fontSize: 18, fontWeight: '800' },
  bigTotal: { fontSize: 24, fontWeight: '800' },
  subHeading: { fontSize: 13, fontWeight: '700' },
  itemCard: { borderRadius: 14, borderWidth: 1, padding: 12, gap: 6 },
  itemMeta: { flexDirection: 'row', justifyContent: 'space-between' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  primaryBtn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  primaryBtnText: { color: '#FFF', fontWeight: '800', fontSize: 15 },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 12,
  },
  webHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderBottomWidth: 1,
  },
  webFooter: {
    padding: 14,
    borderTopWidth: 1,
  },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
});
