import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, Clock, ReceiptText, TrendingDown, Wallet } from 'lucide-react';
import { api, type MonthlySummaryDTO, type ReceiptListItemDTO } from '../lib/api';
import {
  formatCurrency,
  formatDateShort,
  formatMonthLabel,
  formatMonthShort,
  shiftMonth,
} from '../lib/format';
import { IconBadge, getCategoryIcon } from '../components/IconBadge';
import { useTheme } from '../contexts/ThemeContext';

interface OverviewPageProps {
  month: string;
  onSelectMonth: (month: string) => void;
  onNavigate: (tab: 'bills' | 'prices' | 'receipts' | 'settings') => void;
}

interface MonthTrendPoint {
  month: string;
  label: string;
  paid: number;
  pending: number;
  total: number;
}

export function OverviewPage({ month, onSelectMonth, onNavigate }: OverviewPageProps) {
  const { isDark } = useTheme();
  const [summary, setSummary] = useState<MonthlySummaryDTO | null>(null);
  const [trend, setTrend] = useState<MonthTrendPoint[]>([]);
  const [receiptsCount, setReceiptsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [payingId, setPayingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const months = [-5, -4, -3, -2, -1, 0].map((d) => shiftMonth(month, d));
      const [summaries, receipts] = await Promise.all([
        Promise.all(months.map((m) => api.getSummary(m))),
        api.listReceipts().catch(() => [] as ReceiptListItemDTO[]),
      ]);

      const currentSummary = summaries[summaries.length - 1];
      setSummary(currentSummary);
      setTrend(
        summaries.map((s) => ({
          month: s.month,
          label: formatMonthShort(s.month),
          paid: Number(s.totalPaid.toFixed(2)),
          pending: Number(s.totalPending.toFixed(2)),
          total: Number(s.totalPlanned.toFixed(2)),
        })),
      );

      const monthReceipts = receipts.filter((r) => r.purchasedAt.startsWith(month));
      setReceiptsCount(monthReceipts.length);
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleQuickPay = async (id: string, needsAmount: boolean) => {
    let amount: number | undefined;
    if (needsAmount) {
      const raw = window.prompt('Informe o valor pago (ex.: 184.50):');
      if (!raw) return;
      const parsed = Number(raw.replace(',', '.'));
      if (Number.isNaN(parsed) || parsed <= 0) return;
      amount = parsed;
    }
    setPayingId(id);
    try {
      await api.payExpense(id, amount, month);
      await loadData();
    } finally {
      setPayingId(null);
    }
  };

  if (loading || !summary) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="h-28 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)]"
          />
        ))}
      </div>
    );
  }

  const paidPercent =
    summary.totalPlanned > 0
      ? Math.min(100, Math.round((summary.totalPaid / summary.totalPlanned) * 100))
      : 0;

  const gridStroke = isDark ? '#232938' : '#E2E8F0';
  const tickColor = isDark ? '#94A3B8' : '#475569';
  const tooltipBg = isDark ? '#141821' : '#FFFFFF';
  const tooltipBorder = isDark ? '#232938' : '#E2E8F0';
  const tooltipText = isDark ? '#F8FAFC' : '#0F172A';

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-[var(--h-text-secondary)]">Total Previsto</div>
            <div className="text-2xl font-bold tabular-nums mt-1">
              {formatCurrency(summary.totalPlanned)}
            </div>
            <div className="text-xs text-[var(--h-text-secondary)] mt-1 tabular-nums">
              {paidPercent}% quitado no mês
            </div>
          </div>
          <IconBadge icon={Wallet} color="#DC2626" />
        </div>

        <div className="p-4 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-[var(--h-text-secondary)]">Pago no Mês</div>
            <div className="text-2xl font-bold tabular-nums mt-1 text-[#10B981]">
              {formatCurrency(summary.totalPaid)}
            </div>
            <div className="text-xs text-[var(--h-text-secondary)] mt-1">
              Despesas confirmadas
            </div>
          </div>
          <IconBadge icon={TrendingDown} color="#10B981" />
        </div>

        <div className="p-4 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-[var(--h-text-secondary)]">
              Pendente / Variáveis
            </div>
            <div className="text-2xl font-bold tabular-nums mt-1 text-[#F59E0B]">
              {formatCurrency(summary.totalPending)}
            </div>
            <div className="text-xs text-[var(--h-text-secondary)] mt-1">
              {summary.awaitingAmountCount > 0
                ? `${summary.awaitingAmountCount} aguardando valor`
                : 'Nenhuma conta sem valor'}
            </div>
          </div>
          <IconBadge icon={Clock} color="#F59E0B" />
        </div>

        <button
          type="button"
          onClick={() => onNavigate('receipts')}
          className="text-left p-4 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] hover:border-[#DC2626]/50 flex items-start justify-between gap-3 cursor-pointer transition"
        >
          <div>
            <div className="text-xs font-medium text-[var(--h-text-secondary)]">
              Compras no Mês
            </div>
            <div className="text-2xl font-bold tabular-nums mt-1">
              {receiptsCount} {receiptsCount === 1 ? 'nota' : 'notas'}
            </div>
            <div className="text-xs text-[#EF4444] mt-1 font-medium">Ver histórico NFC-e →</div>
          </div>
          <IconBadge icon={ReceiptText} color="#8B5CF6" />
        </button>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 6-Month Evolution BarChart */}
        <div className="lg:col-span-7 p-5 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Evolução de Gastos (6 meses)</h2>
              <p className="text-xs text-[var(--h-text-secondary)]">
                Últimos 6 meses até {formatMonthLabel(month)} · Clique em uma barra para abrir o mês
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-[var(--h-text-secondary)]">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]" />
                Pago
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" />
                Pendente
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={trend}
                barGap={4}
                onClick={(state) => {
                  const idx =
                    typeof state?.activeTooltipIndex === 'number'
                      ? state.activeTooltipIndex
                      : -1;
                  const clicked = idx >= 0 ? trend[idx] : undefined;
                  if (clicked?.month && clicked.month !== month) {
                    onSelectMonth(clicked.month);
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: tickColor, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `R$${v}`}
                  width={62}
                />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.05)' }}
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    borderColor: tooltipBorder,
                    color: tooltipText,
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                  itemStyle={{ color: tooltipText }}
                  labelStyle={{ color: tickColor, fontWeight: 600 }}
                  formatter={(value, name) => [
                    formatCurrency(Number(value ?? 0)),
                    name === 'paid' ? 'Pago' : 'Pendente',
                  ]}
                />
                <Bar
                  dataKey="paid"
                  stackId="a"
                  fill="#DC2626"
                  radius={[0, 0, 4, 4]}
                  className="cursor-pointer"
                  onClick={(barData) => {
                    const targetMonth = (barData as unknown as { payload?: MonthTrendPoint })
                      ?.payload?.month;
                    if (targetMonth && targetMonth !== month) {
                      onSelectMonth(targetMonth);
                    }
                  }}
                >
                  {trend.map((entry) => (
                    <Cell
                      key={`paid-${entry.month}`}
                      fill="#DC2626"
                      fillOpacity={entry.month === month ? 1 : 0.65}
                      className="cursor-pointer"
                    />
                  ))}
                </Bar>
                <Bar
                  dataKey="pending"
                  stackId="a"
                  fill="#F59E0B"
                  radius={[6, 6, 0, 0]}
                  className="cursor-pointer"
                  onClick={(barData) => {
                    const targetMonth = (barData as unknown as { payload?: MonthTrendPoint })
                      ?.payload?.month;
                    if (targetMonth && targetMonth !== month) {
                      onSelectMonth(targetMonth);
                    }
                  }}
                >
                  {trend.map((entry) => (
                    <Cell
                      key={`pending-${entry.month}`}
                      fill="#F59E0B"
                      fillOpacity={entry.month === month ? 1 : 0.65}
                      className="cursor-pointer"
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Categories Donut */}
        <div className="lg:col-span-5 p-5 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] space-y-4">
          <div>
            <h2 className="text-sm font-semibold">Gastos por Categoria</h2>
            <p className="text-xs text-[var(--h-text-secondary)]">
              Distribuição do mês selecionado
            </p>
          </div>

          {summary.byCategory.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-[var(--h-text-secondary)]">
              Sem gastos registrados neste mês.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={summary.byCategory}
                      dataKey="total"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={74}
                      paddingAngle={3}
                      stroke="none"
                    >
                      {summary.byCategory.map((cat) => (
                        <Cell key={cat.categoryId} fill={cat.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: tooltipBg,
                        borderColor: tooltipBorder,
                        color: tooltipText,
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                      itemStyle={{ color: tooltipText }}
                      labelStyle={{ color: tickColor, fontWeight: 600 }}
                      formatter={(value) => formatCurrency(Number(value ?? 0))}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {summary.byCategory.map((cat) => {
                  const pct =
                    summary.totalPlanned > 0
                      ? Math.round((cat.total / summary.totalPlanned) * 100)
                      : 0;
                  return (
                    <div
                      key={cat.categoryId}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: cat.color }}
                        />
                        <span className="truncate font-medium">{cat.name}</span>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <span className="font-semibold">{formatCurrency(cat.total)}</span>
                        <span className="text-[var(--h-text-secondary)] ml-1.5">{pct}%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Category Budgets Progress */}
      {summary && summary.categoryBudgets && summary.categoryBudgets.length > 0 && (
        <div className="p-5 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Orçamentos por Categoria</h2>
              <p className="text-xs text-[var(--h-text-secondary)]">
                Limites mensais configurados para acompanhar os gastos da casa
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="text-xs font-medium text-[#EF4444] hover:underline cursor-pointer"
            >
              Configurar limites →
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {summary.categoryBudgets.map((b) => {
              const barPct = Math.min(100, Math.round(b.percentUsed));
              const isOver = b.percentUsed >= 100;
              const isNear = !isOver && b.percentUsed >= 80;
              const barColor = isOver ? '#EF4444' : isNear ? '#F59E0B' : '#10B981';
              const diff = Math.abs(b.budget - b.spent);
              return (
                <div
                  key={b.categoryId}
                  className="p-3.5 rounded-xl border border-[var(--h-border)] bg-[var(--h-bg)] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: b.color }}
                      />
                      <span className="text-xs font-semibold truncate">{b.name}</span>
                    </div>
                    <span
                      className="text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-full"
                      style={{ backgroundColor: `${barColor}18`, color: barColor }}
                    >
                      {b.percentUsed.toFixed(0)}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--h-surface)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${barPct}%`, backgroundColor: barColor }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--h-text-secondary)] tabular-nums">
                    <span>
                      <strong className="text-[var(--h-text)]">{formatCurrency(b.spent)}</strong> de{' '}
                      {formatCurrency(b.budget)}
                    </span>
                    <span style={{ color: isOver ? '#EF4444' : isNear ? '#F59E0B' : undefined }}>
                      {isOver
                        ? `Excedeu ${formatCurrency(diff)}`
                        : `Restam ${formatCurrency(diff)}`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Upcoming / Pending Bills */}
      <div className="p-5 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Contas Pendentes &amp; Aguardando Valor</h2>
            <p className="text-xs text-[var(--h-text-secondary)]">
              Ação rápida para dar baixa ou informar fatura variável
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('bills')}
            className="text-xs font-medium text-[#EF4444] hover:underline cursor-pointer"
          >
            Ver todas as contas →
          </button>
        </div>

        {summary.upcomingBills.length === 0 ? (
          <div className="p-6 rounded-xl bg-[var(--h-elevated)] border border-[var(--h-border)] text-center text-xs text-[var(--h-text-secondary)] flex items-center justify-center gap-2">
            <CheckCircle2 size={16} className="text-[#10B981]" />
            Todas as contas deste mês estão pagas!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {summary.upcomingBills.map((bill) => {
              const Icon = getCategoryIcon(bill.category.icon);
              const awaiting = bill.status === 'AWAITING_AMOUNT';
              return (
                <div
                  key={bill.id}
                  className="p-3.5 rounded-xl bg-[var(--h-elevated)] border border-[var(--h-border)] flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <IconBadge icon={Icon} color={bill.category.color} size="sm" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">{bill.title}</div>
                        <div className="text-xs text-[var(--h-text-secondary)]">
                          Vence {formatDateShort(bill.dueDate)} · {bill.category.name}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--h-border)]">
                    <div>
                      <div className="text-sm font-bold tabular-nums">
                        {awaiting ? 'Aguardando valor' : formatCurrency(bill.amount)}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={payingId === bill.id}
                      onClick={() => void handleQuickPay(bill.id, awaiting)}
                      className="px-3 py-1.5 rounded-lg bg-[#10B981]/15 hover:bg-[#10B981]/25 text-[#10B981] text-xs font-semibold cursor-pointer transition"
                    >
                      {payingId === bill.id
                        ? 'Salvando...'
                        : awaiting
                          ? 'Informar e pagar'
                          : 'Marcar pago'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
