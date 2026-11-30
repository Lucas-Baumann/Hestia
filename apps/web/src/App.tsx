import { useState, type FormEvent } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  History,
  LayoutDashboard,
  LogOut,
  Moon,
  ReceiptText,
  Sparkles,
  Sun,
  Tag,
} from 'lucide-react';
import { useAuth } from './contexts/AuthContext';
import { useTheme } from './contexts/ThemeContext';
import { HestiaLogo } from './components/HestiaLogo';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from './pages/OverviewPage';
import { BillsPage } from './pages/BillsPage';
import { PricesPage } from './pages/PricesPage';
import { ReceiptsPage } from './pages/ReceiptsPage';
import { formatMonthLabel, getCurrentMonth, shiftMonth } from './lib/format';
import { api } from './lib/api';

type TabKey = 'overview' | 'bills' | 'prices' | 'receipts';

const NAV_ITEMS: Array<{ key: TabKey; label: string; icon: typeof LayoutDashboard }> = [
  { key: 'overview', label: 'Visão Geral', icon: LayoutDashboard },
  { key: 'bills', label: 'Contas & Gastos', icon: ReceiptText },
  { key: 'prices', label: 'Preços & Mercados', icon: Tag },
  { key: 'receipts', label: 'Histórico NFC-e', icon: History },
];

export function App() {
  const { user, activeHousehold, loading, demo, logout, selectHousehold, refreshMe } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [tab, setTab] = useState<TabKey>('overview');
  const [month, setMonth] = useState(getCurrentMonth());
  const [copiedCode, setCopiedCode] = useState(false);

  // Simple household onboarding for brand-new real accounts
  const [newHouseName, setNewHouseName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [houseError, setHouseError] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <HestiaLogo size={48} variant="dark" />
          <span className="text-xs text-[var(--h-text-secondary)]">Carregando Hestia...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  if (!activeHousehold) {
    const handleCreateHouse = async (e: FormEvent) => {
      e.preventDefault();
      setHouseError(null);
      try {
        await api.createHousehold(newHouseName.trim());
        await refreshMe();
      } catch (err) {
        setHouseError(err instanceof Error ? err.message : 'Erro ao criar casa.');
      }
    };

    const handleJoinHouse = async (e: FormEvent) => {
      e.preventDefault();
      setHouseError(null);
      try {
        await api.joinHousehold(joinCode.trim());
        await refreshMe();
      } catch (err) {
        setHouseError(err instanceof Error ? err.message : 'Código de convite inválido.');
      }
    };

    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="w-full max-w-md p-6 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <HestiaLogo size={36} variant="dark" />
              <h1 className="text-lg font-bold">Configure sua Casa</h1>
            </div>
            <button
              type="button"
              onClick={logout}
              className="text-xs text-[var(--h-text-secondary)] hover:text-[#EF4444] cursor-pointer"
            >
              Sair
            </button>
          </div>

          <form onSubmit={handleCreateHouse} className="space-y-2.5">
            <label className="text-xs font-medium text-[var(--h-text-secondary)]">
              Criar nova casa
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={newHouseName}
                onChange={(e) => setNewHouseName(e.target.value)}
                placeholder="Ex.: Nosso Lar"
                className="flex-1 px-3 py-2 rounded-xl text-sm bg-[var(--h-elevated)] border border-[var(--h-border)]"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#DC2626] text-white text-xs font-semibold cursor-pointer"
              >
                Criar
              </button>
            </div>
          </form>

          <div className="border-t border-[var(--h-border)] pt-4">
            <form onSubmit={handleJoinHouse} className="space-y-2.5">
              <label className="text-xs font-medium text-[var(--h-text-secondary)]">
                Ou entrar com código de convite
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  placeholder="HST-XXXXXX"
                  className="flex-1 px-3 py-2 rounded-xl text-sm font-mono-code bg-[var(--h-elevated)] border border-[var(--h-border)]"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl border border-[var(--h-border)] hover:bg-[var(--h-elevated)] text-xs font-semibold cursor-pointer"
                >
                  Entrar
                </button>
              </div>
            </form>
          </div>

          {houseError && <p className="text-xs text-[#EF4444]">{houseError}</p>}
        </div>
      </div>
    );
  }

  const copyInvite = () => {
    navigator.clipboard?.writeText(activeHousehold.inviteCode).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1600);
  };

  const pageTitle = NAV_ITEMS.find((n) => n.key === tab)?.label ?? 'Dashboard';

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Sidebar (Desktop) */}
      <aside className="lg:w-64 lg:min-h-screen border-b lg:border-b-0 lg:border-r border-[var(--h-border)] bg-[var(--h-surface)] p-4 flex flex-col justify-between gap-4 shrink-0">
        <div className="space-y-5">
          {/* Brand */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <HestiaLogo size={36} variant="dark" />
              <div>
                <div className="text-base font-bold tracking-tight leading-none">Hestia</div>
                <div className="text-[11px] text-[var(--h-text-secondary)] mt-0.5">
                  Finanças do Lar
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              className="lg:hidden p-2 rounded-xl border border-[var(--h-border)] text-[var(--h-text-secondary)]"
              title="Alternar tema"
            >
              {isDark ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>

          {/* Household Selector & Invite Code */}
          <div className="p-3 rounded-xl bg-[var(--h-elevated)] border border-[var(--h-border)] space-y-2">
            {user.households.length > 1 ? (
              <select
                value={activeHousehold.id}
                onChange={(e) => selectHousehold(e.target.value)}
                className="w-full text-xs font-semibold bg-transparent focus:outline-none cursor-pointer"
              >
                {user.households.map((h) => (
                  <option key={h.id} value={h.id} className="bg-[var(--h-surface)]">
                    {h.name}
                  </option>
                ))}
              </select>
            ) : (
              <div className="text-xs font-semibold truncate">{activeHousehold.name}</div>
            )}

            <button
              type="button"
              onClick={copyInvite}
              className="w-full flex items-center justify-between text-[11px] text-[var(--h-text-secondary)] hover:text-[var(--h-text-primary)] cursor-pointer transition"
              title="Copiar código de convite"
            >
              <span className="font-mono-code">{activeHousehold.inviteCode}</span>
              {copiedCode ? (
                <Check size={13} className="text-[#10B981]" />
              ) : (
                <Copy size={13} />
              )}
            </button>
          </div>

          {/* Navigation */}
          <nav className="flex lg:flex-col gap-1 overflow-x-auto">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition ${
                    active
                      ? 'bg-[#DC2626]/14 text-[var(--h-text-primary)]'
                      : 'text-[var(--h-text-secondary)] hover:text-[var(--h-text-primary)] hover:bg-[var(--h-elevated)]'
                  }`}
                >
                  <Icon
                    size={18}
                    strokeWidth={1.75}
                    className={active ? 'text-[#DC2626]' : ''}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Footer User & Controls */}
        <div className="hidden lg:flex items-center justify-between gap-2 pt-4 border-t border-[var(--h-border)]">
          <div className="min-w-0">
            <div className="text-xs font-semibold truncate">{user.name}</div>
            <div className="text-[11px] text-[var(--h-text-secondary)] truncate">{user.email}</div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg text-[var(--h-text-secondary)] hover:text-[var(--h-text-primary)] hover:bg-[var(--h-elevated)] cursor-pointer transition"
              title="Alternar tema"
            >
              {isDark ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button
              type="button"
              onClick={logout}
              className="p-2 rounded-lg text-[var(--h-text-secondary)] hover:text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer transition"
              title="Sair"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-5 lg:p-8 space-y-6 max-w-7xl w-full mx-auto">
        {demo && (
          <div className="px-4 py-2.5 rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/10 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <Sparkles size={14} className="text-[#EF4444]" />
              <span>
                <strong>Modo Demo ativo:</strong> dados fictícios interativos para exploração da
                dashboard.
              </span>
            </div>
            <button
              type="button"
              onClick={logout}
              className="font-semibold text-[#EF4444] hover:underline cursor-pointer"
            >
              Entrar com conta real →
            </button>
          </div>
        )}

        {/* Top Bar with Page Title + Month Selector */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight">{pageTitle}</h1>
            <p className="text-xs text-[var(--h-text-secondary)] mt-0.5">
              {activeHousehold.name} · Gestão compartilhada
            </p>
          </div>

          {(tab === 'overview' || tab === 'bills') && (
            <div className="inline-flex items-center gap-2 p-1 rounded-xl border border-[var(--h-border)] bg-[var(--h-surface)] self-start">
              <button
                type="button"
                onClick={() => setMonth((m) => shiftMonth(m, -1))}
                className="p-1.5 rounded-lg hover:bg-[var(--h-elevated)] text-[var(--h-text-secondary)] hover:text-[var(--h-text-primary)] cursor-pointer transition"
                aria-label="Mês anterior"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="text-xs font-semibold min-w-32 text-center">
                {formatMonthLabel(month)}
              </span>
              <button
                type="button"
                onClick={() => setMonth((m) => shiftMonth(m, 1))}
                className="p-1.5 rounded-lg hover:bg-[var(--h-elevated)] text-[var(--h-text-secondary)] hover:text-[var(--h-text-primary)] cursor-pointer transition"
                aria-label="Próximo mês"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </header>

        {/* Active View */}
        {tab === 'overview' && <OverviewPage month={month} onNavigate={(t) => setTab(t)} />}
        {tab === 'bills' && <BillsPage month={month} />}
        {tab === 'prices' && <PricesPage />}
        {tab === 'receipts' && <ReceiptsPage />}
      </main>
    </div>
  );
}

export default App;
