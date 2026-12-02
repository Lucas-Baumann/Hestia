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
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { checkPasswordRules } from '@hestia/shared';
import { HestiaLogo } from '../../src/components/HestiaLogo';
import { useResponsiveLayout } from '../../src/hooks/useResponsiveLayout';
import { api } from '../../src/lib/api';
import { useTheme } from '../../src/theme/ThemeContext';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { formContainer } = useResponsiveLayout();

  const [step, setStep] = useState<'email' | 'reset'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const rules = checkPasswordRules(newPassword);
  const passwordStrong = rules.minLength && rules.hasUpper && rules.hasLower && rules.hasNumber;

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  async function handleRequestCode() {
    setError(null);
    setInfo(null);
    const trimmed = email.trim().toLowerCase();
    if (!trimmed.includes('@')) {
      setError('Informe um e-mail válido.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.forgotPassword(trimmed);
      setCooldown(res.cooldownSeconds || 45);
      setInfo(res.message);
      setStep('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar código.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetPassword() {
    setError(null);
    setInfo(null);
    if (code.length !== 6) {
      setError('Digite o código completo de 6 dígitos.');
      return;
    }
    if (!passwordStrong) {
      setError('A nova senha precisa ter 8+ caracteres, maiúscula, minúscula e número.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.resetPassword({
        email: email.trim().toLowerCase(),
        code,
        newPassword,
      });
      Alert.alert('Senha redefinida', res.message, [
        { text: 'Ir para login', onPress: () => router.replace('/(auth)/login') },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Código inválido ou expirado.');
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
        >
          <HestiaLogo subtitle="Recupere o acesso à sua conta" />

          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.heading, { color: colors.textPrimary }]}>
              {step === 'email' ? 'Esqueci minha senha' : 'Criar nova senha'}
            </Text>

            {info ? (
              <View style={[styles.infoBox, { backgroundColor: `${colors.priceDown}18`, borderColor: `${colors.priceDown}66` }]}>
                <Text style={{ color: colors.priceDown, fontSize: 13 }}>{info}</Text>
              </View>
            ) : null}

            {error ? (
              <View style={[styles.errorBox, { backgroundColor: `${colors.priceUp}20`, borderColor: colors.priceUp }]}>
                <Text style={{ color: colors.priceUp, fontSize: 13 }}>{error}</Text>
              </View>
            ) : null}

            {step === 'email' ? (
              <>
                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>E-mail cadastrado</Text>
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    placeholder="voce@exemplo.com"
                    placeholderTextColor={colors.textSecondary}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    style={[
                      styles.input,
                      { backgroundColor: colors.background, borderColor: colors.border, color: colors.textPrimary },
                    ]}
                  />
                </View>

                <Pressable
                  onPress={handleRequestCode}
                  disabled={submitting}
                  style={[styles.button, { backgroundColor: colors.primary, opacity: submitting ? 0.7 : 1 }]}
                >
                  {submitting ? (
                    <ActivityIndicator color="#FFF" />
                  ) : (
                    <Text style={styles.buttonText}>Enviar Código (6 dígitos)</Text>
                  )}
                </Pressable>
              </>
            ) : (
              <>
                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>Código de 6 dígitos</Text>
                  <TextInput
                    value={code}
                    onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    placeholderTextColor={colors.textSecondary}
                    keyboardType="number-pad"
                    maxLength={6}
                    style={[
                      styles.otpInput,
                      { backgroundColor: colors.background, borderColor: colors.border, color: colors.textPrimary },
                    ]}
                  />
                </View>

                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>Nova senha</Text>
                  <View style={[styles.passwordWrap, { backgroundColor: colors.background, borderColor: colors.border }]}>
                    <TextInput
                      value={newPassword}
                      onChangeText={setNewPassword}
                      placeholder="Mínimo 8 caracteres"
                      placeholderTextColor={colors.textSecondary}
                      secureTextEntry={!showPassword}
                      style={{ flex: 1, color: colors.textPrimary, fontSize: 15, paddingVertical: 12 }}
                    />
                    <Pressable onPress={() => setShowPassword((v) => !v)} style={{ padding: 6 }}>
                      <Ionicons
                        name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                        size={20}
                        color={colors.textSecondary}
                      />
                    </Pressable>
                  </View>
                  <View style={styles.rulesRow}>
                    {[
                      { ok: rules.minLength, label: '8+ caracteres' },
                      { ok: rules.hasUpper, label: 'Maiúscula' },
                      { ok: rules.hasLower, label: 'Minúscula' },
                      { ok: rules.hasNumber, label: 'Número' },
                    ].map((r) => (
                      <Text key={r.label} style={{ fontSize: 11, color: r.ok ? colors.priceDown : colors.textSecondary }}>
                        {r.ok ? '✓' : '○'} {r.label}
                      </Text>
                    ))}
                  </View>
                </View>

                <Pressable
                  onPress={handleResetPassword}
                  disabled={submitting || code.length !== 6}
                  style={[
                    styles.button,
                    { backgroundColor: colors.primary, opacity: submitting || code.length !== 6 ? 0.6 : 1 },
                  ]}
                >
                  {submitting ? (
                    <ActivityIndicator color="#FFF" />
                  ) : (
                    <Text style={styles.buttonText}>Redefinir Senha</Text>
                  )}
                </Pressable>

                <Pressable
                  onPress={handleRequestCode}
                  disabled={cooldown > 0 || submitting}
                  style={[styles.resendBtn, { borderColor: colors.border, opacity: cooldown > 0 ? 0.5 : 1 }]}
                >
                  <Text style={{ color: colors.textSecondary, fontSize: 13, fontWeight: '600' }}>
                    {cooldown > 0 ? `Reenviar código em ${cooldown}s` : 'Reenviar código'}
                  </Text>
                </Pressable>
              </>
            )}
          </View>

          <Pressable onPress={() => router.replace('/(auth)/login')} style={styles.backLink}>
            <Ionicons name="arrow-back" size={16} color={colors.textSecondary} />
            <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>Voltar para o login</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { flexGrow: 1, padding: 24, justifyContent: 'center', gap: 24 },
  card: { borderRadius: 20, borderWidth: 1, padding: 20, gap: 16 },
  heading: { fontSize: 20, fontWeight: '700' },
  infoBox: { padding: 12, borderRadius: 10, borderWidth: 1 },
  errorBox: { padding: 12, borderRadius: 10, borderWidth: 1 },
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  otpInput: {
    borderWidth: 1.5,
    borderRadius: 14,
    paddingVertical: 14,
    fontSize: 26,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: 10,
  },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingLeft: 14,
    paddingRight: 8,
  },
  rulesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  button: { borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  buttonText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  resendBtn: { borderRadius: 12, borderWidth: 1, paddingVertical: 11, alignItems: 'center' },
  backLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
});
