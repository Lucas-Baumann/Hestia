import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, MailCheck, Moon, Sparkles, Sun } from 'lucide-react';
import { checkPasswordRules } from '@hestia/shared';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { HestiaLogo } from '../components/HestiaLogo';
import { ApiError, api } from '../lib/api';

export function LoginPage() {
  const { login, register, verifyEmail, resendVerification, enterDemo } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [mode, setMode] = useState<'login' | 'register' | 'verify' | 'forgot' | 'reset'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const rules = checkPasswordRules(password);
  const passwordStrong = rules.minLength && rules.hasUpper && rules.hasLower && rules.hasNumber;

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else if (mode === 'register') {
        if (!passwordStrong) {
          setError('A senha precisa ter 8+ caracteres, maiúscula, minúscula e número.');
          return;
        }
        const res = await register(name.trim(), email.trim(), password);
        setPendingEmail(res.email);
        setOtpCode('');
        setCooldown(45);
        setInfoMessage(res.message);
        setMode('verify');
      } else if (mode === 'forgot') {
        const res = await api.forgotPassword(email.trim().toLowerCase());
        setPendingEmail(email.trim().toLowerCase());
        setOtpCode('');
        setPassword('');
        setCooldown(res.cooldownSeconds || 45);
        setInfoMessage(res.message);
        setMode('reset');
      } else if (mode === 'reset') {
        if (!passwordStrong) {
          setError('A nova senha precisa ter 8+ caracteres, maiúscula, minúscula e número.');
          return;
        }
        const res = await api.resetPassword({
          email: pendingEmail,
          code: otpCode.trim(),
          newPassword: password,
        });
        setPassword('');
        setOtpCode('');
        setInfoMessage(res.message);
        setMode('login');
      } else {
        await verifyEmail(pendingEmail, otpCode.trim());
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'EMAIL_NOT_VERIFIED') {
        setPendingEmail(email.trim().toLowerCase());
        setOtpCode('');
        setCooldown(45);
        setInfoMessage(err.message);
        setMode('verify');
        return;
      }
      setError(err instanceof ApiError ? err.message : 'Erro inesperado ao autenticar.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!pendingEmail || cooldown > 0 || resending) return;
    setError(null);
    setInfoMessage(null);
    setResending(true);
    try {
      const res =
        mode === 'reset'
          ? await api.forgotPassword(pendingEmail)
          : await resendVerification(pendingEmail);
      setCooldown(res.cooldownSeconds || 45);
      setInfoMessage(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Não foi possível reenviar o código.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 relative">
      <button
        onClick={toggleTheme}
        className="fixed top-5 right-5 p-2.5 rounded-xl border border-[var(--h-border)] bg-[var(--h-surface)] text-[var(--h-text-secondary)] hover:text-[var(--h-text-primary)] cursor-pointer transition"
        title="Alternar tema"
      >
        {isDark ? <Sun size={18} strokeWidth={1.75} /> : <Moon size={18} strokeWidth={1.75} />}
      </button>

      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <HestiaLogo size={56} variant="dark" />
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Hestia</h1>
            <p className="text-sm text-[var(--h-text-secondary)] mt-1">
              Dashboard analítica de contas da casa, notas NFC-e e histórico de preços.
            </p>
          </div>
        </div>

        {/* 1-click Demo Mode Card */}
        <div className="p-4 rounded-2xl border border-[#DC2626]/30 bg-[#DC2626]/10 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#EF4444]">
              <Sparkles size={14} strokeWidth={2} />
              <span>Modo Demo Interativo</span>
            </div>
            <p className="text-xs text-[var(--h-text-secondary)] mt-0.5">
              Explore gráficos, contas e comparador de mercados sem precisar criar conta.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void enterDemo()}
            className="px-3.5 py-2 rounded-xl bg-[#DC2626] hover:bg-[#EF4444] text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition"
          >
            Testar Demo
            <ArrowRight size={14} />
          </button>
        </div>

        {/* Auth Form Card */}
        <div className="p-6 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] space-y-5">
          {mode === 'login' || mode === 'register' ? (
            <div className="grid grid-cols-2 p-1 rounded-xl bg-[var(--h-elevated)] border border-[var(--h-border)]">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setInfoMessage(null);
                }}
                className={`py-2 rounded-lg text-xs font-semibold cursor-pointer transition ${
                  mode === 'login'
                    ? 'bg-[var(--h-surface)] text-[var(--h-text-primary)] shadow-sm'
                    : 'text-[var(--h-text-secondary)]'
                }`}
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                  setInfoMessage(null);
                }}
                className={`py-2 rounded-lg text-xs font-semibold cursor-pointer transition ${
                  mode === 'register'
                    ? 'bg-[var(--h-surface)] text-[var(--h-text-primary)] shadow-sm'
                    : 'text-[var(--h-text-secondary)]'
                }`}
              >
                Criar conta
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setInfoMessage(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs text-[var(--h-text-secondary)] hover:text-[var(--h-text-primary)] cursor-pointer transition"
              >
                <ArrowLeft size={14} />
                Voltar para login
              </button>
              <div className="flex items-center gap-2.5 pt-1">
                <div className="p-2 rounded-xl bg-[#DC2626]/15 text-[#EF4444]">
                  <MailCheck size={20} />
                </div>
                <div>
                  <h2 className="text-base font-bold">
                    {mode === 'forgot'
                      ? 'Recuperar senha'
                      : mode === 'reset'
                        ? 'Criar nova senha'
                        : 'Confirme seu e-mail'}
                  </h2>
                  <p className="text-xs text-[var(--h-text-secondary)]">
                    {mode === 'forgot' ? (
                      'Informe seu e-mail para receber um código de 6 dígitos.'
                    ) : (
                      <>
                        Digite o código de 6 dígitos enviado para{' '}
                        <span className="font-semibold text-[var(--h-text-primary)]">
                          {pendingEmail}
                        </span>
                      </>
                    )}
                  </p>
                </div>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'verify' || mode === 'reset' ? (
              <>
                <div className="space-y-2">
                  <label className="text-xs font-medium text-[var(--h-text-secondary)]">
                    Código de verificação (6 dígitos)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full px-4 py-3 rounded-xl text-center text-2xl font-mono font-bold tracking-[0.4em] bg-[var(--h-elevated)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
                  />
                </div>

                {mode === 'reset' && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[var(--h-text-secondary)]">
                      Nova senha
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo 8 caracteres"
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[var(--h-elevated)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
                    />
                    <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px]">
                      {[
                        { ok: rules.minLength, label: 'Mínimo 8 caracteres' },
                        { ok: rules.hasUpper, label: '1 letra maiúscula' },
                        { ok: rules.hasLower, label: '1 letra minúscula' },
                        { ok: rules.hasNumber, label: '1 número' },
                      ].map((item) => (
                        <div
                          key={item.label}
                          className={`flex items-center gap-1 ${
                            item.ok ? 'text-[#22C55E]' : 'text-[var(--h-text-secondary)]'
                          }`}
                        >
                          <CheckCircle2 size={12} />
                          <span>{item.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : mode === 'forgot' ? (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--h-text-secondary)]">E-mail</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@email.com"
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[var(--h-elevated)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
                />
              </div>
            ) : (
              <>
                {mode === 'register' && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[var(--h-text-secondary)]">Nome</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Seu nome"
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[var(--h-elevated)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--h-text-secondary)]">E-mail</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="voce@email.com"
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[var(--h-elevated)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-[var(--h-text-secondary)]">Senha</label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot');
                          setError(null);
                          setInfoMessage(null);
                        }}
                        className="text-[11px] font-semibold text-[#EF4444] hover:underline cursor-pointer"
                      >
                        Esqueci minha senha
                      </button>
                    )}
                  </div>
                  <input
                    type="password"
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[var(--h-elevated)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
                  />
                  {mode === 'register' && (
                    <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px]">
                      {[
                        { ok: rules.minLength, label: 'Mínimo 8 caracteres' },
                        { ok: rules.hasUpper, label: '1 letra maiúscula' },
                        { ok: rules.hasLower, label: '1 letra minúscula' },
                        { ok: rules.hasNumber, label: '1 número' },
                      ].map((item) => (
                        <div
                          key={item.label}
                          className={`flex items-center gap-1 ${
                            item.ok ? 'text-[#22C55E]' : 'text-[var(--h-text-secondary)]'
                          }`}
                        >
                          <CheckCircle2 size={12} />
                          <span>{item.label}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {infoMessage && (
              <div className="p-3 rounded-xl bg-[#22C55E]/10 border border-[#22C55E]/30 text-xs text-[#22C55E]">
                {infoMessage}
              </div>
            )}

            {error && (
              <div className="p-3 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/30 text-xs text-[#EF4444]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || ((mode === 'verify' || mode === 'reset') && otpCode.length !== 6)}
              className="w-full py-2.5 rounded-xl bg-[#DC2626] hover:bg-[#EF4444] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition"
            >
              {submitting
                ? 'Aguarde...'
                : mode === 'login'
                  ? 'Entrar na Dashboard'
                  : mode === 'register'
                    ? 'Criar Conta e Enviar Código'
                    : mode === 'forgot'
                      ? 'Enviar Código de Recuperação'
                      : mode === 'reset'
                        ? 'Redefinir Senha'
                        : 'Confirmar Código'}
            </button>

            {(mode === 'verify' || mode === 'reset') && (
              <button
                type="button"
                onClick={() => void handleResend()}
                disabled={cooldown > 0 || resending}
                className="w-full py-2 rounded-xl border border-[var(--h-border)] text-xs font-medium text-[var(--h-text-secondary)] hover:text-[var(--h-text-primary)] disabled:opacity-50 cursor-pointer transition"
              >
                {resending
                  ? 'Reenviando...'
                  : cooldown > 0
                    ? `Reenviar código em ${cooldown}s`
                    : 'Não recebeu? Reenviar código'}
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
