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
import { Link, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { checkPasswordRules } from '@hestia/shared';
import { HestiaLogo } from '../../src/components/HestiaLogo';
import { useAuth } from '../../src/contexts/AuthContext';
import { useResponsiveLayout } from '../../src/hooks/useResponsiveLayout';
import { api } from '../../src/lib/api';
import { useTheme } from '../../src/theme/ThemeContext';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterScreen() {
  const router = useRouter();
  const { register } = useAuth();
  const { colors } = useTheme();
  const { formContainer } = useResponsiveLayout();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [emailStatus, setEmailStatus] = useState<'idle' | 'checking' | 'available' | 'taken' | 'invalid'>('idle');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const rules = checkPasswordRules(password);
  const passwordStrong = rules.minLength && rules.hasUpper && rules.hasLower && rules.hasNumber;
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;

  async function handleEmailBlur() {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) {
      setEmailStatus('idle');
      return;
    }
    if (!EMAIL_REGEX.test(trimmed)) {
      setEmailStatus('invalid');
      return;
    }
    setEmailStatus('checking');
    try {
      const res = await api.checkEmail(trimmed);
      setEmailStatus(res.available ? 'available' : 'taken');
    } catch {
      setEmailStatus('idle');
    }
  }

  async function handleRegister() {
    setError(null);
    if (name.trim().length < 2) {
      setError('Informe seu nome (mínimo 2 letras).');
      return;
    }
    if (!EMAIL_REGEX.test(email.trim())) {
      setError('Informe um endereço de e-mail válido.');
      return;
    }
    if (emailStatus === 'taken') {
      setError('Este e-mail já está cadastrado. Tente entrar na sua conta.');
      return;
    }
    if (!passwordStrong) {
      setError('A senha precisa cumprir todos os requisitos de segurança.');
      return;
    }
    if (password !== confirmPassword) {
      setError('As senhas não coincidem.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await register(name.trim(), email.trim(), password);
      router.push({
        pathname: '/(auth)/verify-email',
        params: { email: res.email, message: res.message },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar conta');
    } finally {
      setSubmitting(false);
    }
  }

  function renderRule(ok: boolean, label: string) {
    return (
      <View style={styles.ruleRow}>
        <Ionicons
          name={ok ? 'checkmark-circle' : 'ellipse-outline'}
          size={15}
          color={ok ? colors.priceDown : colors.textSecondary}
        />
        <Text style={{ color: ok ? colors.priceDown : colors.textSecondary, fontSize: 12 }}>
          {label}
        </Text>
      </View>
    );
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
          <HestiaLogo subtitle="Crie sua conta para organizar a casa" />

          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.heading, { color: colors.textPrimary }]}>Criar Conta</Text>

            {error ? (
              <View style={[styles.errorBox, { backgroundColor: `${colors.priceUp}20`, borderColor: colors.priceUp }]}>
                <Text style={{ color: colors.priceUp, fontSize: 13 }}>{error}</Text>
              </View>
            ) : null}

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Nome</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Seu nome"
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
              <Text style={[styles.label, { color: colors.textSecondary }]}>E-mail</Text>
              <TextInput
                value={email}
                onChangeText={(text) => {
                  setEmail(text);
                  if (emailStatus !== 'idle') setEmailStatus('idle');
                }}
                onBlur={handleEmailBlur}
                placeholder="voce@exemplo.com"
                placeholderTextColor={colors.textSecondary}
                autoCapitalize="none"
                keyboardType="email-address"
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.background,
                    borderColor:
                      emailStatus === 'taken' || emailStatus === 'invalid'
                        ? colors.priceUp
                        : emailStatus === 'available'
                          ? colors.priceDown
                          : colors.border,
                    color: colors.textPrimary,
                  },
                ]}
              />
              {emailStatus === 'checking' ? (
                <Text style={{ color: colors.textSecondary, fontSize: 12 }}>Verificando e-mail...</Text>
              ) : emailStatus === 'taken' ? (
                <Text style={{ color: colors.priceUp, fontSize: 12 }}>Este e-mail já está cadastrado.</Text>
              ) : emailStatus === 'invalid' ? (
                <Text style={{ color: colors.priceUp, fontSize: 12 }}>Formato de e-mail inválido.</Text>
              ) : emailStatus === 'available' ? (
                <Text style={{ color: colors.priceDown, fontSize: 12 }}>E-mail disponível.</Text>
              ) : null}
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Senha</Text>
              <View
                style={[
                  styles.passwordWrap,
                  { backgroundColor: colors.background, borderColor: colors.border },
                ]}
              >
                <TextInput
                  value={password}
                  onChangeText={setPassword}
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

              <View style={styles.rulesGrid}>
                {renderRule(rules.minLength, 'Mínimo 8 caracteres')}
                {renderRule(rules.hasUpper, '1 letra maiúscula')}
                {renderRule(rules.hasLower, '1 letra minúscula')}
                {renderRule(rules.hasNumber, '1 número')}
              </View>
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Confirmar senha</Text>
              <TextInput
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Digite a senha novamente"
                placeholderTextColor={colors.textSecondary}
                secureTextEntry={!showPassword}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.background,
                    borderColor:
                      confirmPassword.length > 0
                        ? passwordsMatch
                          ? colors.priceDown
                          : colors.priceUp
                        : colors.border,
                    color: colors.textPrimary,
                  },
                ]}
              />
              {confirmPassword.length > 0 && !passwordsMatch ? (
                <Text style={{ color: colors.priceUp, fontSize: 12 }}>As senhas não coincidem.</Text>
              ) : null}
            </View>

            <Pressable
              onPress={handleRegister}
              disabled={submitting}
              style={({ pressed }) => [
                styles.button,
                { backgroundColor: pressed ? colors.primaryHover : colors.primary, opacity: submitting ? 0.7 : 1 },
              ]}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.buttonText}>Cadastrar</Text>
              )}
            </Pressable>
          </View>

          <View style={styles.footer}>
            <Text style={{ color: colors.textSecondary }}>Já tem conta? </Text>
            <Link href="/(auth)/login" asChild>
              <Pressable>
                <Text style={{ color: colors.primary, fontWeight: '700' }}>Entrar</Text>
              </Pressable>
            </Link>
          </View>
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
    paddingBottom: 64,
    justifyContent: 'center',
    gap: 20,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    gap: 14,
  },
  heading: {
    fontSize: 20,
    fontWeight: '700',
  },
  errorBox: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingLeft: 14,
    paddingRight: 8,
  },
  rulesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    width: '47%',
  },
  button: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
});
