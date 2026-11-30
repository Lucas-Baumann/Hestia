import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HestiaLogo } from '../src/components/HestiaLogo';
import { useAuth } from '../src/contexts/AuthContext';
import { useResponsiveLayout } from '../src/hooks/useResponsiveLayout';
import { useTheme } from '../src/theme/ThemeContext';

export default function OnboardingScreen() {
  const { user, createHousehold, joinHousehold, logout } = useAuth();
  const { colors } = useTheme();
  const { formContainer } = useResponsiveLayout();

  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [houseName, setHouseName] = useState('Nossa Casa');
  const [inviteCode, setInviteCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'create') {
        if (houseName.trim().length < 2) {
          setError('Informe um nome para a casa.');
          return;
        }
        await createHousehold(houseName.trim());
      } else {
        if (inviteCode.trim().length < 4) {
          setError('Informe o código de convite recebido.');
          return;
        }
        await joinHousehold(inviteCode.trim());
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao configurar casa');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={[styles.container, formContainer]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
        <HestiaLogo subtitle={`Olá, ${user?.name ?? ''}! Vamos configurar sua casa.`} />

        <View style={[styles.segment, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Pressable
            onPress={() => {
              setMode('create');
              setError(null);
            }}
            style={[
              styles.segmentBtn,
              mode === 'create' && { backgroundColor: colors.primary },
            ]}
          >
            <Text style={{ color: mode === 'create' ? '#FFF' : colors.textSecondary, fontWeight: '700' }}>
              Criar Casa
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setMode('join');
              setError(null);
            }}
            style={[
              styles.segmentBtn,
              mode === 'join' && { backgroundColor: colors.primary },
            ]}
          >
            <Text style={{ color: mode === 'join' ? '#FFF' : colors.textSecondary, fontWeight: '700' }}>
              Tenho Convite
            </Text>
          </Pressable>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {error ? (
            <View style={[styles.errorBox, { backgroundColor: `${colors.priceUp}20`, borderColor: colors.priceUp }]}>
              <Text style={{ color: colors.priceUp, fontSize: 13 }}>{error}</Text>
            </View>
          ) : null}

          {mode === 'create' ? (
            <>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Nome da casa</Text>
              <TextInput
                value={houseName}
                onChangeText={setHouseName}
                placeholder="Ex.: Nosso Apê"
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
              <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                Você receberá um código de convite para compartilhar com seu parceiro(a).
              </Text>
            </>
          ) : (
            <>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Código de convite</Text>
              <TextInput
                value={inviteCode}
                onChangeText={setInviteCode}
                placeholder="HST-XXXXXX"
                autoCapitalize="characters"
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
            </>
          )}

          <Pressable
            onPress={handleSubmit}
            disabled={submitting}
            style={[styles.button, { backgroundColor: colors.primary, opacity: submitting ? 0.7 : 1 }]}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.buttonText}>
                {mode === 'create' ? 'Criar e Começar' : 'Entrar na Casa'}
              </Text>
            )}
          </Pressable>
        </View>

        <Pressable onPress={logout} style={{ alignItems: 'center' }}>
          <Text style={{ color: colors.textSecondary, fontSize: 14 }}>Sair da conta</Text>
        </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: {
    flexGrow: 1,
    padding: 24,
    paddingBottom: 48,
    justifyContent: 'center',
    gap: 20,
  },
  segment: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    gap: 12,
  },
  errorBox: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  label: { fontSize: 13, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  button: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  buttonText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
});
