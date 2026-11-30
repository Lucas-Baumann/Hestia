import { useState, type FormEvent } from 'react';
import { ArrowRight, Moon, Sparkles, Sun } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { HestiaLogo } from '../components/HestiaLogo';
import { ApiError } from '../lib/api';

export function LoginPage() {
  const { login, register, enterDemo } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else {
        await register(name.trim(), email.trim(), password);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erro inesperado ao autenticar.');
    } finally {
      setSubmitting(false);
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
          <div className="grid grid-cols-2 p-1 rounded-xl bg-[var(--h-elevated)] border border-[var(--h-border)]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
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

          <form onSubmit={handleSubmit} className="space-y-4">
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
              <label className="text-xs font-medium text-[var(--h-text-secondary)]">Senha</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[var(--h-elevated)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
              />
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/30 text-xs text-[#EF4444]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl bg-[#DC2626] hover:bg-[#EF4444] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition"
            >
              {submitting ? 'Aguarde...' : mode === 'login' ? 'Entrar na Dashboard' : 'Criar Conta'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
