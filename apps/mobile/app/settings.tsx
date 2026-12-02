import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../src/contexts/AuthContext';
import { api, type CategoryDTO } from '../src/lib/api';
import { useResponsiveLayout } from '../src/hooks/useResponsiveLayout';
import { useTheme } from '../src/theme/ThemeContext';

const COLOR_SWATCHES = [
  '#DC2626',
  '#F59E0B',
  '#10B981',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
  '#14B8A6',
  '#64748B',
];

export default function HouseSettingsScreen() {
  const router = useRouter();
  const { activeHousehold, refreshMe } = useAuth();
  const { colors } = useTheme();
  const { contentContainer } = useResponsiveLayout();

  const [houseName, setHouseName] = useState(activeHousehold?.name ?? '');
  const [inviteCode, setInviteCode] = useState(activeHousehold?.inviteCode ?? '');
  const [members, setMembers] = useState<
    Array<{ role: 'OWNER' | 'MEMBER'; user: { id: string; name: string; email: string } }>
  >([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState(COLOR_SWATCHES[0]!);
  const [savingName, setSavingName] = useState(false);
  const [creatingCat, setCreatingCat] = useState(false);

  const loadSettings = useCallback(async () => {
    try {
      const [house, cats] = await Promise.all([
        api.getCurrentHousehold(),
        api.listCategories(),
      ]);
      setHouseName(house.name);
      setInviteCode(house.inviteCode);
      setMembers(house.members);
      setCategories(cats);
    } catch (err) {
      Alert.alert('Erro', err instanceof Error ? err.message : 'Falha ao carregar configurações');
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  async function handleSaveHouseName() {
    if (houseName.trim().length < 2) {
      Alert.alert('Nome inválido', 'Informe pelo menos 2 caracteres para o nome da casa.');
      return;
    }
    setSavingName(true);
    try {
      await api.renameHousehold(houseName.trim());
      await refreshMe();
      Alert.alert('Salvo', 'Nome da casa atualizado!');
    } catch (err) {
      Alert.alert('Erro', err instanceof Error ? err.message : 'Não foi possível renomear a casa.');
    } finally {
      setSavingName(false);
    }
  }

  async function handleCreateCategory() {
    if (newCatName.trim().length < 2) {
      Alert.alert('Atenção', 'Informe um nome com pelo menos 2 letras.');
      return;
    }
    setCreatingCat(true);
    try {
      await api.createCategory({ name: newCatName.trim(), color: newCatColor });
      setNewCatName('');
      await loadSettings();
    } catch (err) {
      Alert.alert('Erro', err instanceof Error ? err.message : 'Não foi possível criar a categoria.');
    } finally {
      setCreatingCat(false);
    }
  }

  function handleDeleteCategory(cat: CategoryDTO) {
    Alert.alert(
      'Excluir categoria',
      `Deseja remover "${cat.name}"? Só é possível excluir categorias que não tenham despesas ou contas vinculadas.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.deleteCategory(cat.id);
              await loadSettings();
            } catch (err) {
              Alert.alert(
                'Não foi possível excluir',
                err instanceof Error ? err.message : 'Esta categoria está em uso.',
              );
            }
          },
        },
      ],
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} style={{ padding: 4 }}>
          <Ionicons name="close" size={24} color={colors.textPrimary} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
          Configurações da Casa
        </Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView contentContainerStyle={[styles.content, contentContainer]}>
        {/* Rename Household */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Nome da Casa</Text>
          <View style={styles.row}>
            <TextInput
              value={houseName}
              onChangeText={setHouseName}
              placeholder="Ex.: Nosso Lar"
              placeholderTextColor={colors.textSecondary}
              style={[
                styles.input,
                { flex: 1, backgroundColor: colors.background, borderColor: colors.border, color: colors.textPrimary },
              ]}
            />
            <Pressable
              onPress={() => void handleSaveHouseName()}
              disabled={savingName}
              style={[styles.primaryBtn, { backgroundColor: colors.primary, opacity: savingName ? 0.6 : 1 }]}
            >
              <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 13 }}>Salvar</Text>
            </Pressable>
          </View>

          <Pressable
            onPress={() => {
              void Clipboard.setStringAsync(inviteCode);
              Alert.alert('Copiado', `Código ${inviteCode} copiado para enviar a outro membro.`);
            }}
            style={[styles.inviteBox, { backgroundColor: colors.background, borderColor: colors.border }]}
          >
            <View>
              <Text style={{ color: colors.textSecondary, fontSize: 11 }}>Código de Convite</Text>
              <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '800', letterSpacing: 1 }}>
                {inviteCode}
              </Text>
            </View>
            <Ionicons name="copy-outline" size={18} color={colors.primary} />
          </Pressable>
        </View>

        {/* Members */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Membros ({members.length})
          </Text>
          {members.map((m) => (
            <View
              key={m.user.id}
              style={[styles.memberRow, { borderTopColor: colors.border }]}
            >
              <View style={[styles.avatar, { backgroundColor: `${colors.primary}20` }]}>
                <Text style={{ color: colors.primary, fontWeight: '800' }}>
                  {m.user.name.slice(0, 1).toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 14 }}>
                  {m.user.name}
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{m.user.email}</Text>
              </View>
              <Text style={{ color: colors.textSecondary, fontSize: 11, fontWeight: '700' }}>
                {m.role === 'OWNER' ? 'Criador' : 'Membro'}
              </Text>
            </View>
          ))}
        </View>

        {/* Categories */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Categorias ({categories.length})
          </Text>

          <View style={styles.row}>
            <TextInput
              value={newCatName}
              onChangeText={setNewCatName}
              placeholder="Nova categoria (ex.: Pets, Academia)"
              placeholderTextColor={colors.textSecondary}
              style={[
                styles.input,
                { flex: 1, backgroundColor: colors.background, borderColor: colors.border, color: colors.textPrimary },
              ]}
            />
            <Pressable
              onPress={() => void handleCreateCategory()}
              disabled={creatingCat || !newCatName.trim()}
              style={[
                styles.primaryBtn,
                { backgroundColor: colors.primary, opacity: creatingCat || !newCatName.trim() ? 0.5 : 1 },
              ]}
            >
              <Ionicons name="add" size={20} color="#FFF" />
            </Pressable>
          </View>

          <View style={styles.swatchRow}>
            {COLOR_SWATCHES.map((hex) => (
              <Pressable
                key={hex}
                onPress={() => setNewCatColor(hex)}
                style={[
                  styles.swatch,
                  {
                    backgroundColor: hex,
                    borderWidth: newCatColor === hex ? 3 : 0,
                    borderColor: colors.textPrimary,
                  },
                ]}
              />
            ))}
          </View>

          <View style={{ gap: 8, marginTop: 4 }}>
            {categories.map((cat) => (
              <View
                key={cat.id}
                style={[styles.catRow, { backgroundColor: colors.background, borderColor: colors.border }]}
              >
                <View style={[styles.catDot, { backgroundColor: cat.color }]} />
                <Text style={{ color: colors.textPrimary, fontWeight: '600', flex: 1 }}>
                  {cat.name}
                </Text>
                <Pressable onPress={() => handleDeleteCategory(cat)} style={{ padding: 6 }}>
                  <Ionicons name="trash-outline" size={16} color={colors.textSecondary} />
                </Pressable>
              </View>
            ))}
          </View>
        </View>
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
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 17, fontWeight: '700' },
  content: { padding: 16, paddingBottom: 40, gap: 16 },
  card: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 12 },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  primaryBtn: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, alignItems: 'center', justifyContent: 'center' },
  inviteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 10, borderTopWidth: 1 },
  avatar: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  swatchRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  swatch: { width: 26, height: 26, borderRadius: 13 },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  catDot: { width: 12, height: 12, borderRadius: 6 },
});
