import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  CircleDashed,
  Clock,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  RefreshCw,
  Repeat,
  Trash2,
  X,
} from 'lucide-react';
import type { ExpenseStatus } from '@hestia/shared';
import {
  api,
  type CategoryDTO,
  type ExpenseDTO,
  type RecurringBillDTO,
} from '../lib/api';
import { formatCurrency, formatDateFull } from '../lib/format';
import { IconBadge, getCategoryIcon } from '../components/IconBadge';

interface BillsPageProps {
  month: string;
}

const STATUS_FILTERS: Array<{ key: 'ALL' | ExpenseStatus; label: string }> = [
  { key: 'ALL', label: 'Todas' },
  { key: 'PAID', label: 'Pagas' },
  { key: 'PENDING', label: 'Pendentes' },
  { key: 'AWAITING_AMOUNT', label: 'Aguardando valor' },
];

export function BillsPage({ month }: BillsPageProps) {
  const [viewMode, setViewMode] = useState<'monthly' | 'recurring'>('monthly');
  const [expenses, setExpenses] = useState<ExpenseDTO[]>([]);
  const [recurringBills, setRecurringBills] = useState<RecurringBillDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [filter, setFilter] = useState<'ALL' | ExpenseStatus>('ALL');
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  // Add Expense Modal
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [dueDate, setDueDate] = useState(`${month}-15`);
  const [status, setStatus] = useState<ExpenseStatus>('PENDING');
  const [saving, setSaving] = useState(false);

  // Add / Edit Recurring Bill Modal
  const [showRecModal, setShowRecModal] = useState(false);
  const [editingRec, setEditingRec] = useState<RecurringBillDTO | null>(null);
  const [recName, setRecName] = useState('');
  const [recCategoryId, setRecCategoryId] = useState('');
  const [recDueDay, setRecDueDay] = useState('10');
  const [recIsVariable, setRecIsVariable] = useState(false);
  const [recDefaultAmount, setRecDefaultAmount] = useState('');
  const [savingRec, setSavingRec] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [list, cats, recs] = await Promise.all([
        api.listExpenses(month),
        api.listCategories(),
        api.listRecurringBills(),
      ]);
      setExpenses(list);
      setCategories(cats);
      setRecurringBills(recs);
      if (cats.length > 0) {
        setCategoryId((prev) => prev || cats[0].id);
        setRecCategoryId((prev) => prev || cats[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    setDueDate(`${month}-15`);
    void loadData();
  }, [month, loadData]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      await api.generateMonthlyBills(month);
      await loadData();
    } finally {
      setGenerating(false);
    }
  };

  const handlePay = async (exp: ExpenseDTO) => {
    let val: number | undefined;
    if (exp.status === 'AWAITING_AMOUNT') {
      const raw = window.prompt(`Informe o valor da conta "${exp.title}" (ex.: 189.90):`);
      if (!raw) return;
      const parsed = Number(raw.replace(',', '.'));
      if (Number.isNaN(parsed) || parsed <= 0) return;
      val = parsed;
    }
    await api.payExpense(exp.id, val, month);
    await loadData();
  };

  const handleDelete = async (exp: ExpenseDTO) => {
    if (!window.confirm(`Excluir "${exp.title}"?`)) return;
    await api.deleteExpense(exp.id, month);
    await loadData();
  };

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount.replace(',', '.'));
    if (!title.trim() || !categoryId || Number.isNaN(numeric) || numeric <= 0) return;
    setSaving(true);
    try {
      await api.createExpense({
        title: title.trim(),
        categoryId,
        amount: numeric,
        dueDate: new Date(`${dueDate}T12:00:00.000Z`).toISOString(),
        status,
      });
      setTitle('');
      setAmount('');
      setShowAdd(false);
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const openNewRecurring = () => {
    setEditingRec(null);
    setRecName('');
    setRecCategoryId(categories[0]?.id ?? '');
    setRecDueDay('10');
    setRecIsVariable(false);
    setRecDefaultAmount('');
    setShowRecModal(true);
  };

  const openEditRecurring = (bill: RecurringBillDTO) => {
    setEditingRec(bill);
    setRecName(bill.name);
    setRecCategoryId(bill.categoryId);
    setRecDueDay(String(bill.dueDay));
    setRecIsVariable(bill.isVariableAmount);
    setRecDefaultAmount(bill.defaultAmount ? String(Number(bill.defaultAmount)) : '');
    setShowRecModal(true);
  };

  const handleSaveRecurring = async (e: FormEvent) => {
    e.preventDefault();
    const dueDayNum = Number(recDueDay);
    if (!recName.trim() || !recCategoryId || Number.isNaN(dueDayNum) || dueDayNum < 1 || dueDayNum > 31) {
      return;
    }
    let parsedDefault: number | null = null;
    if (!recIsVariable) {
      const num = Number(recDefaultAmount.replace(',', '.'));
      if (Number.isNaN(num) || num <= 0) return;
      parsedDefault = num;
    }

    setSavingRec(true);
    try {
      if (editingRec) {
        await api.updateRecurringBill(editingRec.id, {
          name: recName.trim(),
          categoryId: recCategoryId,
          dueDay: Math.trunc(dueDayNum),
          isVariableAmount: recIsVariable,
          defaultAmount: parsedDefault,
        });
      } else {
        await api.createRecurringBill({
          name: recName.trim(),
          categoryId: recCategoryId,
          dueDay: Math.trunc(dueDayNum),
          isVariableAmount: recIsVariable,
          defaultAmount: parsedDefault,
        });
      }
      setShowRecModal(false);
      await loadData();
    } finally {
      setSavingRec(false);
    }
  };

  const handleToggleRecurringActive = async (bill: RecurringBillDTO) => {
    await api.updateRecurringBill(bill.id, { active: !bill.active });
    await loadData();
  };

  const handleDeleteRecurring = async (bill: RecurringBillDTO) => {
    if (!window.confirm(`Remover a conta recorrente "${bill.name}"? Os meses já lançados não serão apagados.`)) {
      return;
    }
    await api.deleteRecurringBill(bill.id);
    await loadData();
  };

  const filtered =
    filter === 'ALL' ? expenses : expenses.filter((e) => e.status === filter);

  return (
    <div className="space-y-5">
      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--h-border)] pb-3">
        <div className="inline-flex p-1 rounded-xl bg-[var(--h-surface)] border border-[var(--h-border)] gap-1">
          <button
            type="button"
            onClick={() => setViewMode('monthly')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
              viewMode === 'monthly'
                ? 'bg-[#DC2626] text-white'
                : 'text-[var(--h-text-secondary)] hover:text-[var(--h-text)]'
            }`}
          >
            Lançamentos do Mês
          </button>
          <button
            type="button"
            onClick={() => setViewMode('recurring')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
              viewMode === 'recurring'
                ? 'bg-[#DC2626] text-white'
                : 'text-[var(--h-text-secondary)] hover:text-[var(--h-text)]'
            }`}
          >
            <Repeat size={13} />
            Fixas &amp; Variáveis ({recurringBills.length})
          </button>
        </div>

        {viewMode === 'recurring' && (
          <button
            type="button"
            onClick={openNewRecurring}
            className="px-3.5 py-2 rounded-xl bg-[#DC2626] hover:bg-[#EF4444] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition"
          >
            <Plus size={15} />
            Nova recorrente
          </button>
        )}
      </div>

      {viewMode === 'recurring' ? (
        <div className="rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-xs text-[var(--h-text-secondary)]">
              Carregando contas recorrentes...
            </div>
          ) : recurringBills.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-xs text-[var(--h-text-secondary)]">
                Nenhuma conta recorrente cadastrada ainda (ex.: Aluguel, Energia, Internet).
              </p>
              <button
                type="button"
                onClick={openNewRecurring}
                className="px-3.5 py-2 rounded-xl bg-[#DC2626] text-white text-xs font-semibold cursor-pointer"
              >
                Cadastrar primeira recorrente
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--h-border)] text-[11px] uppercase tracking-wider text-[var(--h-text-secondary)]">
                    <th className="py-3 px-4 font-semibold">Conta</th>
                    <th className="py-3 px-4 font-semibold">Vencimento</th>
                    <th className="py-3 px-4 font-semibold">Tipo</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Valor padrão</th>
                    <th className="py-3 px-4 font-semibold text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--h-border)] text-sm">
                  {recurringBills.map((bill) => {
                    const Icon = getCategoryIcon(bill.category.icon);
                    return (
                      <tr key={bill.id} className="hover:bg-[var(--h-elevated)]/60 transition">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <IconBadge icon={Icon} color={bill.category.color} size="sm" />
                            <div>
                              <div className="font-semibold text-sm">{bill.name}</div>
                              <div className="text-xs text-[var(--h-text-secondary)]">
                                {bill.category.name}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-[var(--h-text-secondary)]">
                          Todo dia <strong className="text-[var(--h-text)]">{bill.dueDay}</strong>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${
                              bill.isVariableAmount
                                ? 'bg-[#F59E0B]/15 text-[#F59E0B]'
                                : 'bg-[#3B82F6]/15 text-[#3B82F6]'
                            }`}
                          >
                            {bill.isVariableAmount ? 'Variável' : 'Valor Fixo'}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${
                              bill.active
                                ? 'bg-[#10B981]/15 text-[#10B981]'
                                : 'bg-[var(--h-elevated)] text-[var(--h-text-secondary)]'
                            }`}
                          >
                            {bill.active ? 'Ativa' : 'Pausada'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-bold tabular-nums">
                          {bill.isVariableAmount || !bill.defaultAmount
                            ? 'A informar'
                            : formatCurrency(bill.defaultAmount)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleToggleRecurringActive(bill)}
                              className="p-1.5 rounded-lg text-[var(--h-text-secondary)] hover:text-[var(--h-text)] hover:bg-[var(--h-elevated)] cursor-pointer transition"
                              title={bill.active ? 'Pausar recorrente' : 'Ativar recorrente'}
                            >
                              {bill.active ? <PauseCircle size={15} /> : <PlayCircle size={15} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditRecurring(bill)}
                              className="p-1.5 rounded-lg text-[var(--h-text-secondary)] hover:text-[var(--h-text)] hover:bg-[var(--h-elevated)] cursor-pointer transition"
                              title="Editar"
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteRecurring(bill)}
                              className="p-1.5 rounded-lg text-[var(--h-text-secondary)] hover:text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer transition"
                              title="Excluir"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {STATUS_FILTERS.map((item) => {
                const active = filter === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setFilter(item.key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition ${
                      active
                        ? 'bg-[#DC2626] border-[#DC2626] text-white'
                        : 'bg-[var(--h-surface)] border-[var(--h-border)] text-[var(--h-text-secondary)] hover:text-[var(--h-text-primary)]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={generating}
                onClick={() => void handleGenerate()}
                className="px-3 py-2 rounded-xl border border-[var(--h-border)] bg-[var(--h-surface)] hover:bg-[var(--h-elevated)] text-xs font-medium flex items-center gap-1.5 cursor-pointer transition"
              >
                <RefreshCw size={14} className={generating ? 'animate-spin' : ''} />
                Gerar recorrentes
              </button>
              <button
                type="button"
                onClick={() => setShowAdd(true)}
                className="px-3.5 py-2 rounded-xl bg-[#DC2626] hover:bg-[#EF4444] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition"
              >
                <Plus size={15} />
                Nova despesa
              </button>
            </div>
          </div>

      {/* Expenses Table */}
      <div className="rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-[var(--h-text-secondary)]">
            Carregando contas...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-[var(--h-text-secondary)]">
            Nenhuma conta encontrada para este filtro.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--h-border)] text-[11px] uppercase tracking-wider text-[var(--h-text-secondary)]">
                  <th className="py-3 px-4 font-semibold">Despesa</th>
                  <th className="py-3 px-4 font-semibold">Vencimento</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Responsável</th>
                  <th className="py-3 px-4 font-semibold text-right">Valor</th>
                  <th className="py-3 px-4 font-semibold text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--h-border)] text-sm">
                {filtered.map((exp) => {
                  const Icon = getCategoryIcon(exp.category.icon);
                  return (
                    <tr
                      key={exp.id}
                      className="hover:bg-[var(--h-elevated)]/60 transition"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <IconBadge icon={Icon} color={exp.category.color} size="sm" />
                          <div className="min-w-0">
                            <div className="font-semibold text-sm truncate">{exp.title}</div>
                            <div className="text-xs text-[var(--h-text-secondary)]">
                              {exp.category.name}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-[var(--h-text-secondary)] tabular-nums">
                        {formatDateFull(exp.dueDate)}
                      </td>
                      <td className="py-3 px-4">
                        {exp.status === 'PAID' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-[#10B981]/15 text-[#10B981]">
                            <CheckCircle2 size={13} />
                            Pago
                          </span>
                        )}
                        {exp.status === 'PENDING' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-[#F59E0B]/15 text-[#F59E0B]">
                            <Clock size={13} />
                            Pendente
                          </span>
                        )}
                        {exp.status === 'AWAITING_AMOUNT' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-[#F59E0B]/15 text-[#F59E0B]">
                            <CircleDashed size={13} />
                            Aguardando valor
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-[var(--h-text-secondary)]">
                        {exp.paidByUser?.name
                          ? `Pago por ${exp.paidByUser.name}`
                          : exp.createdByUser?.name
                            ? `Criado por ${exp.createdByUser.name}`
                            : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-bold tabular-nums">
                        {exp.status === 'AWAITING_AMOUNT' ? '—' : formatCurrency(exp.amount)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {exp.status !== 'PAID' && (
                            <button
                              type="button"
                              onClick={() => void handlePay(exp)}
                              className="px-2.5 py-1 rounded-lg bg-[#10B981]/15 hover:bg-[#10B981]/25 text-[#10B981] text-xs font-semibold cursor-pointer transition"
                            >
                              {exp.status === 'AWAITING_AMOUNT' ? 'Informar' : 'Pagar'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDelete(exp)}
                            className="p-1.5 rounded-lg text-[var(--h-text-secondary)] hover:text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer transition"
                            title="Excluir"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </>
      )}

      {/* Add Expense Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Nova Despesa</h3>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="p-1.5 rounded-lg text-[var(--h-text-secondary)] hover:text-[var(--h-text-primary)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAdd} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--h-text-secondary)]">Título</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex.: Farmácia, Padaria, Condomínio..."
                  className="w-full px-3.5 py-2 rounded-xl text-sm bg-[var(--h-elevated)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--h-text-secondary)]">
                    Valor (R$)
                  </label>
                  <input
                    type="text"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="120,50"
                    className="w-full px-3.5 py-2 rounded-xl text-sm tabular-nums bg-[var(--h-elevated)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--h-text-secondary)]">Data</label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-sm bg-[var(--h-elevated)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--h-text-secondary)]">
                    Categoria
                  </label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-sm bg-[var(--h-elevated)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--h-text-secondary)]">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ExpenseStatus)}
                    className="w-full px-3 py-2 rounded-xl text-sm bg-[var(--h-elevated)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
                  >
                    <option value="PENDING">Pendente</option>
                    <option value="PAID">Pago</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium border border-[var(--h-border)] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#DC2626] hover:bg-[#EF4444] text-white cursor-pointer"
                >
                  {saving ? 'Salvando...' : 'Salvar Despesa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Recurring Bill Modal */}
      {showRecModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editingRec ? 'Editar Conta Recorrente' : 'Nova Conta Recorrente'}
              </h3>
              <button
                type="button"
                onClick={() => setShowRecModal(false)}
                className="p-1.5 rounded-lg text-[var(--h-text-secondary)] hover:text-[var(--h-text-primary)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveRecurring} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--h-text-secondary)]">Nome</label>
                <input
                  type="text"
                  required
                  value={recName}
                  onChange={(e) => setRecName(e.target.value)}
                  placeholder="Ex.: Aluguel, Energia Elétrica, Internet..."
                  className="w-full px-3.5 py-2 rounded-xl text-sm bg-[var(--h-elevated)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--h-text-secondary)]">
                    Categoria
                  </label>
                  <select
                    value={recCategoryId}
                    onChange={(e) => setRecCategoryId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-sm bg-[var(--h-elevated)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--h-text-secondary)]">
                    Dia do vencimento
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    required
                    value={recDueDay}
                    onChange={(e) => setRecDueDay(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl text-sm tabular-nums bg-[var(--h-elevated)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--h-text-secondary)]">
                  Tipo de valor
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRecIsVariable(false)}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition ${
                      !recIsVariable
                        ? 'bg-[#DC2626]/10 border-[#DC2626] text-[#EF4444]'
                        : 'bg-[var(--h-elevated)] border-[var(--h-border)] text-[var(--h-text-secondary)]'
                    }`}
                  >
                    Valor Fixo
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecIsVariable(true)}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition ${
                      recIsVariable
                        ? 'bg-[#F59E0B]/10 border-[#F59E0B] text-[#F59E0B]'
                        : 'bg-[var(--h-elevated)] border-[var(--h-border)] text-[var(--h-text-secondary)]'
                    }`}
                  >
                    Valor Variável
                  </button>
                </div>
              </div>

              {!recIsVariable && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--h-text-secondary)]">
                    Valor padrão (R$)
                  </label>
                  <input
                    type="text"
                    required
                    value={recDefaultAmount}
                    onChange={(e) => setRecDefaultAmount(e.target.value)}
                    placeholder="1850,00"
                    className="w-full px-3.5 py-2 rounded-xl text-sm tabular-nums bg-[var(--h-elevated)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRecModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium border border-[var(--h-border)] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingRec}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#DC2626] hover:bg-[#EF4444] text-white cursor-pointer"
                >
                  {savingRec ? 'Salvando...' : editingRec ? 'Salvar Alterações' : 'Criar Recorrente'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
