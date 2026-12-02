import React, { useEffect, useState } from 'react';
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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { HestiaLogo } from '../../src/components/HestiaLogo';
import { useAuth } from '../../src/contexts/AuthContext';
import { useResponsiveLayout } from '../../src/hooks/useResponsiveLayout';
import { useTheme } from '../../src/theme/ThemeContext';

export default function VerifyEmailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string; message?: string }>();
  const { verifyEmail, resendVerification } = useAuth();
  const { colors } = useTheme();
  const { formContainer } = useResponsiveLayout();

  const email = (params.email ?? '').trim().toLowerCase();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(
    params.message || 'Enviamos um código de 6 dígitos para o seu e-mail.',
  );
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(45);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  async function handleVerify() {
    setError(null);
    setInfo(null);
    if (!email) {
      setError('E-mail não informado. Volte e tente novamente.');
      return;
    }
    if (code.length !== 6) {
      setError('Digite o código completo de 6 dígitos.');
      return;
    }

    setSubmitting(true);
    try {
      await verifyEmail(email, code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Código inválido ou expirado.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    if (!email || cooldown > 0 || resending) return;
    setError(null);
    setInfo(null);
    setResending(true);
    try {
      const res = await resendVerification(email);
      setCooldown(res.cooldownSeconds || 45);
      setInfo(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível reenviar o código.');
    } finally {
      setResending(false);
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
          <HestiaLogo subtitle="Confirme seu e-mail para liberar sua conta" />

          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.headerRow}>
              <View style={[styles.iconBadge, { backgroundColor: `${colors.primary}20` }]}>
                <Ionicons name="mail-open-outline" size={22} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.heading, { color: colors.textPrimary }]}>
                  Verificação de e-mail
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
                  Código enviado para{' '}
                  <Text style={{ color: colors.textPrimary, fontWeight: '700' }}>
                    {email || 'seu e-mail'}
                  </Text>
                </Text>
              </View>
            </View>

            {info ? (
              <View
                style={[
                  styles.infoBox,
                  { backgroundColor: `${colors.priceDown}18`, borderColor: `${colors.priceDown}66` },
                ]}
              >
                <Text style={{ color: colors.priceDown, fontSize: 13 }}>{info}</Text>
              </View>
            ) : null}

            {error ? (
              <View
                style={[
                  styles.errorBox,
                  { backgroundColor: `${colors.priceUp}20`, borderColor: colors.priceUp },
                ]}
              >
                <Text style={{ color: colors.priceUp, fontSize: 13 }}>{error}</Text>
              </View>
            ) : null}

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Código de 6 dígitos
              </Text>
              <TextInput
                value={code}
                onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                placeholderTextColor={colors.textSecondary}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                maxLength={6}
                style={[
                  styles.otpInput,
                  {
                    backgroundColor: colors.background,
                    borderColor: code.length === 6 ? colors.primary : colors.border,
                    color: colors.textPrimary,
                  },
                ]}
              />
            </View>

            <Pressable
              onPress={handleVerify}
              disabled={submitting || code.length !== 6}
              style={({ pressed }) => [
                styles.button,
                {
                  backgroundColor: pressed ? colors.primaryHover : colors.primary,
                  opacity: submitting || code.length !== 6 ? 0.6 : 1,
                },
              ]}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.buttonText}>Confirmar Código</Text>
              )}
            </Pressable>

            <Pressable
              onPress={handleResend}
              disabled={cooldown > 0 || resending}
              style={[
                styles.resendButton,
                {
                  borderColor: colors.border,
                  opacity: cooldown > 0 || resending ? 0.5 : 1,
                },
              ]}
            >
              <Text style={{ color: colors.textSecondary, fontSize: 13, fontWeight: '600' }}>
                {resending
                  ? 'Reenviando...'
                  : cooldown > 0
                    ? `Reenviar código em ${cooldown}s`
                    : 'Não recebeu? Reenviar código'}
              </Text>
            </Pressable>
          </View>

          <Pressable onPress={() => router.replace('/(auth)/login')} style={styles.backLink}>
            <Ionicons name="arrow-back" size={16} color={colors.textSecondary} />
            <Text style={{ color: colors.textSecondary, fontSize: 14, fontWeight: '600' }}>
              Voltar para o login
            </Text>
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
    gap: 24,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    gap: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: {
    fontSize: 18,
    fontWeight: '700',
  },
  infoBox: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  errorBox: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  field: { gap: 8 },
  label: { fontSize: 13, fontWeight: '600' },
  otpInput: {
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 28,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: 10,
  },
  button: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  resendButton: {
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 12,
    alignItems: 'center',
  },
  backLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
});
