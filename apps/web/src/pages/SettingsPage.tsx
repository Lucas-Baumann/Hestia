import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Home,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { api, type CategoryDTO, type HouseholdDetailsDTO } from '../lib/api';
import { formatCurrency } from '../lib/format';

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

interface SettingsPageProps {
  onHouseholdUpdated: () => Promise<void>;
}

export function SettingsPage({ onHouseholdUpdated }: SettingsPageProps) {
  const [house, setHouse] = useState<HouseholdDetailsDTO | null>(null);
  const [houseName, setHouseName] = useState('');
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // New Category form
  const [newCatName, setNewCatName] = useState('');
  const [newCatBudget, setNewCatBudget] = useState('');
  const [newCatColor, setNewCatColor] = useState(COLOR_SWATCHES[0]);
  const [creatingCat, setCreatingCat] = useState(false);

  // Edit Category modal
  const [editingCat, setEditingCat] = useState<CategoryDTO | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatColor, setEditCatColor] = useState(COLOR_SWATCHES[0]);
  const [editCatBudget, setEditCatBudget] = useState('');
  const [savingCat, setSavingCat] = useState(false);
  const [savingHouse, setSavingHouse] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [h, cats] = await Promise.all([api.getCurrentHousehold(), api.listCategories()]);
      setHouse(h);
      setHouseName(h.name);
      setCategories(cats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar as configurações.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function parseBudgetInput(raw: string): number | null | typeof Number.NaN {
    const clean = raw.trim().replace(',', '.');
    if (!clean) return null;
    const parsed = Number(clean);
    return Number.isFinite(parsed) && parsed > 0 ? Number(parsed.toFixed(2)) : Number.NaN;
  }

  async function handleSaveHouseName(e: FormEvent) {
    e.preventDefault();
    if (houseName.trim().length < 2) {
      setError('O nome da casa deve ter pelo menos 2 caracteres.');
      return;
    }
    setSavingHouse(true);
    setError(null);
    setFeedback(null);
    try {
      await api.renameHousehold(houseName.trim());
      await Promise.all([loadData(), onHouseholdUpdated()]);
      setFeedback('Nome da casa atualizado!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar nome da casa.');
    } finally {
      setSavingHouse(false);
    }
  }

  async function handleRegenerateCode() {
    if (
      !window.confirm(
        'Gerar um novo código de convite invalida o código anterior. Deseja continuar?',
      )
    ) {
      return;
    }
    setError(null);
    setFeedback(null);
    try {
      await api.regenerateInviteCode();
      await Promise.all([loadData(), onHouseholdUpdated()]);
      setFeedback('Novo código de convite gerado!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar novo código.');
    }
  }

  async function handleCopyCode() {
    if (!house?.inviteCode) return;
    await navigator.clipboard.writeText(house.inviteCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function handleCreateCategory(e: FormEvent) {
    e.preventDefault();
    if (newCatName.trim().length < 2) {
      setError('Informe um nome de categoria com pelo menos 2 caracteres.');
      return;
    }
    const parsedBudget = parseBudgetInput(newCatBudget);
    if (Number.isNaN(parsedBudget)) {
      setError('Limite mensal deve ser um valor positivo ou vazio.');
      return;
    }
    setCreatingCat(true);
    setError(null);
    setFeedback(null);
    try {
      await api.createCategory({
        name: newCatName.trim(),
        color: newCatColor,
        monthlyBudget: parsedBudget,
      });
      setNewCatName('');
      setNewCatBudget('');
      await loadData();
      setFeedback('Categoria criada com sucesso!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar a categoria.');
    } finally {
      setCreatingCat(false);
    }
  }

  function openEditCategory(cat: CategoryDTO) {
    setEditingCat(cat);
    setEditCatName(cat.name);
    setEditCatColor(cat.color);
    setEditCatBudget(cat.monthlyBudget != null ? String(cat.monthlyBudget) : '');
  }

  async function handleSaveCategoryEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingCat) return;
    if (editCatName.trim().length < 2) {
      setError('Nome da categoria precisa de pelo menos 2 letras.');
      return;
    }
    const parsedBudget = parseBudgetInput(editCatBudget);
    if (Number.isNaN(parsedBudget)) {
      setError('Limite mensal inválido.');
      return;
    }
    setSavingCat(true);
    setError(null);
    setFeedback(null);
    try {
      await api.updateCategory(editingCat.id, {
        name: editCatName.trim(),
        color: editCatColor,
        monthlyBudget: parsedBudget,
      });
      setEditingCat(null);
      await loadData();
      setFeedback('Categoria atualizada!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar categoria.');
    } finally {
      setSavingCat(false);
    }
  }

  async function handleDeleteCategory(cat: CategoryDTO) {
    if (
      !window.confirm(
        `Remover a categoria "${cat.name}"? Categorias com despesas ou recorrentes vinculadas não podem ser excluídas.`,
      )
    ) {
      return;
    }
    setError(null);
    setFeedback(null);
    try {
      await api.deleteCategory(cat.id);
      await loadData();
      setFeedback(`Categoria "${cat.name}" removida.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível excluir a categoria.');
    }
  }

  if (loading && !house) {
    return (
      <div className="p-8 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] text-center text-xs text-[var(--h-text-secondary)]">
        Carregando configurações da casa...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="px-4 py-3 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 text-xs text-[#EF4444] font-medium">
          {error}
        </div>
      )}
      {feedback && (
        <div className="px-4 py-3 rounded-xl border border-[#10B981]/40 bg-[#10B981]/10 text-xs text-[#10B981] font-medium">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* House Identity & Invite Code */}
        <div className="p-5 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] space-y-4">
          <div className="flex items-center gap-2.5">
            <Home size={18} className="text-[#EF4444]" />
            <div>
              <h2 className="text-sm font-bold">Identidade da Casa &amp; Convite</h2>
              <p className="text-xs text-[var(--h-text-secondary)]">
                Altere o nome do lar e compartilhe o código com moradores
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveHouseName} className="flex gap-2">
            <input
              type="text"
              value={houseName}
              onChange={(e) => setHouseName(e.target.value)}
              placeholder="Nome da casa"
              className="flex-1 px-3.5 py-2 rounded-xl text-sm bg-[var(--h-elevated)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
            />
            <button
              type="submit"
              disabled={savingHouse}
              className="px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-[#EF4444] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer transition"
            >
              {savingHouse ? 'Salvando...' : 'Salvar'}
            </button>
          </form>

          {house && (
            <div className="p-3.5 rounded-xl bg-[var(--h-elevated)] border border-[var(--h-border)] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[var(--h-text-secondary)]">
                  Código de convite
                </div>
                <div className="font-mono text-base font-bold tracking-wider">
                  {house.inviteCode}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--h-border)] bg-[var(--h-surface)] hover:bg-[var(--h-bg)] text-xs font-medium cursor-pointer"
                >
                  {copied ? <Check size={13} className="text-[#10B981]" /> : <Copy size={13} />}
                  {copied ? 'Copiado' : 'Copiar'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleRegenerateCode()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--h-border)] bg-[var(--h-surface)] hover:bg-[var(--h-bg)] text-xs font-medium cursor-pointer"
                  title="Gerar novo código"
                >
                  <RefreshCw size={13} />
                  Novo código
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Members */}
        <div className="p-5 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] space-y-4">
          <div className="flex items-center gap-2.5">
            <Users size={18} className="text-[#3B82F6]" />
            <div>
              <h2 className="text-sm font-bold">Membros ({house?.members.length ?? 0})</h2>
              <p className="text-xs text-[var(--h-text-secondary)]">
                Todos os moradores compartilham contas, notas, lista e preços
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {house?.members.map((m) => (
              <div
                key={m.user.id}
                className="p-3 rounded-xl bg-[var(--h-elevated)] border border-[var(--h-border)] flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-[#DC2626]/15 text-[#EF4444] font-bold text-xs flex items-center justify-center shrink-0">
                    {m.user.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{m.user.name}</div>
                    <div className="text-xs text-[var(--h-text-secondary)] truncate">
                      {m.user.email}
                    </div>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--h-surface)] border border-[var(--h-border)] text-[var(--h-text-secondary)]">
                  {m.role === 'OWNER' ? 'Criador' : 'Membro'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Categories & Monthly Budgets */}
      <div className="p-5 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] space-y-5">
        <div>
          <h2 className="text-sm font-bold">Categorias &amp; Limites Mensais ({categories.length})</h2>
          <p className="text-xs text-[var(--h-text-secondary)] mt-0.5">
            Organize suas despesas e defina um teto de gasto mensal opcional por categoria
          </p>
        </div>

        <form
          onSubmit={handleCreateCategory}
          className="p-4 rounded-xl bg-[var(--h-elevated)] border border-[var(--h-border)] space-y-3"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5 space-y-1">
              <label className="text-xs font-medium text-[var(--h-text-secondary)]">
                Nova categoria
              </label>
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="Ex.: Pets, Farmácia, Educação..."
                className="w-full px-3.5 py-2 rounded-xl text-sm bg-[var(--h-surface)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
              />
            </div>
            <div className="md:col-span-4 space-y-1">
              <label className="text-xs font-medium text-[var(--h-text-secondary)]">
                Limite mensal (R$, opcional)
              </label>
              <input
                type="text"
                value={newCatBudget}
                onChange={(e) => setNewCatBudget(e.target.value)}
                placeholder="Ex.: 1200,00"
                className="w-full px-3.5 py-2 rounded-xl text-sm tabular-nums bg-[var(--h-surface)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
              />
            </div>
            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={creatingCat || !newCatName.trim()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-[#EF4444] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer transition"
              >
                <Plus size={15} />
                {creatingCat ? 'Criando...' : 'Adicionar'}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap pt-1">
            <span className="text-[11px] text-[var(--h-text-secondary)] mr-1">Cor:</span>
            {COLOR_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setNewCatColor(hex)}
                className={`w-6 h-6 rounded-full cursor-pointer transition ${
                  newCatColor === hex ? 'ring-2 ring-offset-2 ring-[var(--h-text)] ring-offset-[var(--h-elevated)]' : ''
                }`}
                style={{ backgroundColor: hex }}
                aria-label={`Selecionar cor ${hex}`}
              />
            ))}
          </div>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="p-3.5 rounded-xl bg-[var(--h-elevated)] border border-[var(--h-border)] flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="w-3.5 h-3.5 rounded-full shrink-0"
                  style={{ backgroundColor: cat.color }}
                />
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{cat.name}</div>
                  <div className="text-[11px] text-[var(--h-text-secondary)] tabular-nums">
                    {cat.monthlyBudget != null
                      ? `Limite: ${formatCurrency(cat.monthlyBudget)}/mês`
                      : 'Sem limite definido'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => openEditCategory(cat)}
                  className="p-1.5 rounded-lg text-[var(--h-text-secondary)] hover:text-[var(--h-text)] hover:bg-[var(--h-surface)] cursor-pointer transition"
                  title="Editar categoria"
                >
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteCategory(cat)}
                  className="p-1.5 rounded-lg text-[var(--h-text-secondary)] hover:text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer transition"
                  title="Excluir categoria"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Edit Category Modal */}
      {editingCat && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Editar Categoria</h3>
              <button
                type="button"
                onClick={() => setEditingCat(null)}
                className="p-1.5 rounded-lg text-[var(--h-text-secondary)] hover:text-[var(--h-text)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveCategoryEdit} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--h-text-secondary)]">Nome</label>
                <input
                  type="text"
                  required
                  value={editCatName}
                  onChange={(e) => setEditCatName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl text-sm bg-[var(--h-elevated)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--h-text-secondary)]">
                  Limite mensal em R$ (deixe vazio para remover)
                </label>
                <input
                  type="text"
                  value={editCatBudget}
                  onChange={(e) => setEditCatBudget(e.target.value)}
                  placeholder="Ex.: 1200,00"
                  className="w-full px-3.5 py-2 rounded-xl text-sm tabular-nums bg-[var(--h-elevated)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
                />
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setEditCatColor(hex)}
                    className={`w-6 h-6 rounded-full cursor-pointer ${
                      editCatColor === hex ? 'ring-2 ring-offset-2 ring-[var(--h-text)] ring-offset-[var(--h-surface)]' : ''
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingCat(null)}
                  className="px-4 py-2 rounded-xl text-xs font-medium border border-[var(--h-border)] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingCat}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#DC2626] hover:bg-[#EF4444] text-white cursor-pointer"
                >
                  {savingCat ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
