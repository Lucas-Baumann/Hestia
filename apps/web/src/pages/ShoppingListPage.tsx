import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { CheckSquare, Plus, Scale, ShoppingCart, Square, Store, Trash2 } from 'lucide-react';
import {
  getMeasureDimension,
  normalizeMeasureUnit,
  SHOPPING_UNITS,
  type ShoppingUnit,
} from '@hestia/shared';
import {
  api,
  type ProductPriceItemDTO,
  type ShoppingItemDTO,
  type ShoppingListResponseDTO,
} from '../lib/api';
import { ValueComparatorPanel } from '../components/ValueComparatorPanel';
import { formatCurrency } from '../lib/format';

export function ShoppingListPage() {
  const [data, setData] = useState<ShoppingListResponseDTO | null>(null);
  const [products, setProducts] = useState<ProductPriceItemDTO[]>([]);
  const [name, setName] = useState('');
  const [quantityText, setQuantityText] = useState('1');
  const [unit, setUnit] = useState<ShoppingUnit>('un');
  const [showComparator, setShowComparator] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.listShoppingItems();
      setData(res);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
    void api.listProductPrices().then(setProducts).catch(() => {});

    const timer = window.setInterval(() => {
      void loadData(true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [loadData]);

  const suggestions = useMemo(() => {
    const q = name.trim().toLowerCase();
    if (q.length < 2) return [];
    return products
      .filter((p) => p.canonicalName.toLowerCase().includes(q))
      .slice(0, 6);
  }, [name, products]);

  const handleAdd = async (
    e?: FormEvent,
    override?: {
      name: string;
      productId?: string | null;
      unit?: string | null;
      estimatedUnitPrice?: number | null;
    },
  ) => {
    e?.preventDefault();
    const clean = (override?.name ?? name).trim();
    if (!clean || submitting) return;

    const parsedQty = Number(quantityText.replace(',', '.').trim());
    const qty = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 1;
    const suggestedUnit = override ? normalizeMeasureUnit(override.unit) : null;
    const compatibleWithChoice =
      suggestedUnit !== null &&
      getMeasureDimension(unit) === getMeasureDimension(suggestedUnit);
    const chosenUnit = override
      ? compatibleWithChoice
        ? unit
        : suggestedUnit ?? unit
      : unit;

    setSubmitting(true);
    try {
      await api.addShoppingItem({
        name: clean,
        quantity: qty,
        unit: chosenUnit,
        productId: override?.productId ?? null,
        estimatedUnitPrice: override?.estimatedUnitPrice ?? null,
      });
      setName('');
      setQuantityText('1');
      setUnit('un');
      await loadData(true);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (item: ShoppingItemDTO) => {
    await api.updateShoppingItem(item.id, { checked: !item.checked });
    await loadData(true);
  };

  const handleDelete = async (item: ShoppingItemDTO) => {
    await api.deleteShoppingItem(item.id);
    await loadData(true);
  };

  const handleClearChecked = async () => {
    if (!window.confirm('Remover todos os itens já marcados como pegos?')) return;
    await api.clearCheckedShoppingItems();
    await loadData(true);
  };

  if (loading || !data) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-24 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)]" />
        <div className="h-48 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)]" />
      </div>
    );
  }

  const unchecked = data.items.filter((i) => !i.checked);
  const checked = data.items.filter((i) => i.checked);
  const progressPct =
    data.summary.totalItems > 0
      ? Math.round((data.summary.checkedCount / data.summary.totalItems) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)]">
          <div className="text-xs text-[var(--h-text-secondary)]">Estimativa do Carrinho</div>
          <div className="text-2xl font-bold tabular-nums mt-1">
            {formatCurrency(data.summary.estimatedTotal)}
          </div>
          <div className="text-xs text-[var(--h-text-secondary)] mt-1">
            Baseado no último preço pago nas notas
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)]">
          <div className="text-xs text-[var(--h-text-secondary)]">Pegos no Carrinho</div>
          <div className="text-2xl font-bold tabular-nums mt-1 text-[#10B981]">
            {formatCurrency(data.summary.checkedTotal)}
          </div>
          <div className="text-xs text-[var(--h-text-secondary)] mt-1">
            {data.summary.checkedCount} de {data.summary.totalItems} itens ({progressPct}%)
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)]">
          <div className="text-xs text-[var(--h-text-secondary)]">Faltam Pegar</div>
          <div className="text-2xl font-bold tabular-nums mt-1 text-[#F59E0B]">
            {formatCurrency(data.summary.remainingTotal)}
          </div>
          <div className="text-xs text-[var(--h-text-secondary)] mt-1">
            {data.summary.remainingCount}{' '}
            {data.summary.remainingCount === 1 ? 'item pendente' : 'itens pendentes'}
          </div>
        </div>
      </div>

      {/* Best Store Recommendation */}
      {data.storeRecommendation && (
        <div className="p-4 rounded-2xl border border-[#10B981]/40 bg-[#10B981]/8 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-[#10B981]/15 text-[#10B981]">
                <Store size={18} />
              </div>
              <div>
                <div className="text-xs font-medium text-[#10B981]">
                  Provável melhor mercado para esta lista
                </div>
                <div className="text-base font-bold">
                  {data.storeRecommendation.bestStore.storeName}{' '}
                  <span className="text-sm font-semibold text-[#10B981] tabular-nums">
                    · {formatCurrency(data.storeRecommendation.bestStore.projectedTotal)}
                  </span>
                </div>
              </div>
            </div>

            {data.storeRecommendation.savingsVsWorst > 0 && (
              <span className="px-3 py-1 rounded-full bg-[#10B981]/15 text-[#10B981] text-xs font-semibold">
                Economia estimada de {formatCurrency(data.storeRecommendation.savingsVsWorst)}
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            {data.storeRecommendation.ranking.map((opt, idx) => (
              <div
                key={opt.storeId}
                className={`px-3 py-1.5 rounded-xl border ${
                  idx === 0
                    ? 'border-[#10B981]/50 bg-[#10B981]/12 text-[var(--h-text-primary)] font-semibold'
                    : 'border-[var(--h-border)] bg-[var(--h-surface)] text-[var(--h-text-secondary)]'
                }`}
              >
                {idx + 1}º {opt.storeName}:{' '}
                <strong className="tabular-nums">{formatCurrency(opt.projectedTotal)}</strong>{' '}
                <span className="opacity-75">
                  ({opt.matchedItemsCount}/{opt.totalItemsEvaluated} itens)
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick Add Form */}
      <div className="p-4 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] space-y-3">
        <form onSubmit={(e) => void handleAdd(e)} className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Adicionar item (ex.: Presunto, Linguiça, Café)..."
            className="flex-1 min-w-56 px-3.5 py-2.5 rounded-xl text-sm bg-[var(--h-elevated)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
          />
          <input
            type="text"
            inputMode="decimal"
            value={quantityText}
            onChange={(e) => setQuantityText(e.target.value)}
            placeholder="Qtd"
            className="w-24 px-3 py-2.5 rounded-xl text-sm text-center bg-[var(--h-elevated)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
            title="Quantidade ou peso (ex.: 2,4 ou 300)"
          />
          <select
            value={unit}
            onChange={(e) => setUnit(e.target.value as ShoppingUnit)}
            className="px-3 py-2.5 rounded-xl text-sm font-semibold bg-[var(--h-elevated)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626] cursor-pointer"
            title="Unidade de medida"
          >
            {SHOPPING_UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={!name.trim() || submitting}
            className="px-4 py-2.5 rounded-xl bg-[#DC2626] hover:bg-[#EF4444] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
          >
            <Plus size={15} />
            Adicionar
          </button>
          <button
            type="button"
            onClick={() => setShowComparator((v) => !v)}
            className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
              showComparator
                ? 'border-[#DC2626] bg-[#DC2626]/12 text-[#EF4444]'
                : 'border-[var(--h-border)] bg-[var(--h-elevated)] text-[var(--h-text-secondary)] hover:text-[var(--h-text-primary)]'
            }`}
          >
            <Scale size={14} />
            Comparar kg / L
          </button>
        </form>

        {suggestions.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] text-[var(--h-text-secondary)]">
              Sugestões do seu histórico NFC-e:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {suggestions.map((prod) => (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() =>
                    void handleAdd(undefined, {
                      name: prod.canonicalName,
                      productId: prod.id,
                      unit: prod.unit,
                      estimatedUnitPrice: prod.analytics.lastPrice,
                    })
                  }
                  className="px-2.5 py-1 rounded-full text-xs border border-[var(--h-border)] bg-[var(--h-elevated)] hover:border-[#DC2626] cursor-pointer transition inline-flex items-center gap-1.5"
                >
                  <span>{prod.canonicalName}</span>
                  {prod.analytics.lastPrice !== null && (
                    <span className="text-[#10B981] font-semibold">
                      {formatCurrency(prod.analytics.lastPrice)}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {showComparator && (
        <ValueComparatorPanel onClose={() => setShowComparator(false)} />
      )}

      {/* Unchecked Items */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold">A Pegar ({unchecked.length})</h2>
        {unchecked.length === 0 ? (
          <div className="p-8 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] text-center text-xs text-[var(--h-text-secondary)] flex flex-col items-center gap-2">
            <ShoppingCart size={24} className="opacity-50" />
            <span>Nenhum item pendente na lista de compras.</span>
          </div>
        ) : (
          <div className="divide-y divide-[var(--h-border)] rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] overflow-hidden">
            {unchecked.map((item) => (
              <div
                key={item.id}
                className="p-3.5 flex items-center justify-between gap-3 hover:bg-[var(--h-elevated)]/40 transition"
              >
                <button
                  type="button"
                  onClick={() => void handleToggle(item)}
                  className="flex items-center gap-3 text-left flex-1 min-w-0 cursor-pointer"
                >
                  <Square size={20} className="text-[var(--h-text-secondary)] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{item.name}</div>
                    <div className="text-xs text-[var(--h-text-secondary)]">
                      Qtd: {item.quantity}
                      {item.unit ? ` ${item.unit}` : ''}
                      {item.lastStoreName ? ` · Último: ${item.lastStoreName}` : ''}
                      {item.addedByUser ? ` · Adicionado por ${item.addedByUser.name}` : ''}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-sm font-bold tabular-nums">
                    {item.estimatedSubtotal !== null
                      ? formatCurrency(item.estimatedSubtotal)
                      : '—'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item)}
                    className="p-1.5 rounded-lg text-[var(--h-text-secondary)] hover:text-[#EF4444] cursor-pointer"
                    title="Remover"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Checked Items */}
      {checked.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--h-text-secondary)]">
              Pegos no Carrinho ({checked.length})
            </h2>
            <button
              type="button"
              onClick={() => void handleClearChecked()}
              className="text-xs font-semibold text-[#EF4444] hover:underline cursor-pointer"
            >
              Limpar pegos
            </button>
          </div>
          <div className="divide-y divide-[var(--h-border)] rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] overflow-hidden opacity-75">
            {checked.map((item) => (
              <div key={item.id} className="p-3.5 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => void handleToggle(item)}
                  className="flex items-center gap-3 text-left flex-1 min-w-0 cursor-pointer"
                >
                  <CheckSquare size={20} className="text-[#10B981] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold line-through truncate">{item.name}</div>
                    <div className="text-xs text-[var(--h-text-secondary)]">
                      Qtd: {item.quantity}
                      {item.checkedByUser ? ` · Pego por ${item.checkedByUser.name}` : ''}
                    </div>
                  </div>
                </button>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-sm font-semibold tabular-nums">
                    {item.estimatedSubtotal !== null
                      ? formatCurrency(item.estimatedSubtotal)
                      : '—'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item)}
                    className="p-1.5 rounded-lg text-[var(--h-text-secondary)] hover:text-[#EF4444] cursor-pointer"
                    title="Remover"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
