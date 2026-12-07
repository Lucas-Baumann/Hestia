import { useMemo, useState } from 'react';
import { Scale, X } from 'lucide-react';
import {
  compareProductValue,
  SHOPPING_UNITS,
  type ComparisonPriceMode,
  type ShoppingUnit,
} from '@hestia/shared';
import { formatCurrency } from '../lib/format';

interface ValueComparatorPanelProps {
  onClose: () => void;
}

function parseDecimal(raw: string): number {
  const n = Number(raw.replace(',', '.').trim());
  return Number.isFinite(n) ? n : 0;
}

export function ValueComparatorPanel({ onClose }: ValueComparatorPanelProps) {
  const [priceMode, setPriceMode] = useState<ComparisonPriceMode>('per_base_unit');
  const [qtyA, setQtyA] = useState('250');
  const [unitA, setUnitA] = useState<ShoppingUnit>('g');
  const [priceA, setPriceA] = useState('40,00');

  const [qtyB, setQtyB] = useState('500');
  const [unitB, setUnitB] = useState<ShoppingUnit>('g');
  const [priceB, setPriceB] = useState('45,00');

  const result = useMemo(
    () =>
      compareProductValue(
        { quantity: parseDecimal(qtyA), unit: unitA, price: parseDecimal(priceA), priceMode },
        { quantity: parseDecimal(qtyB), unit: unitB, price: parseDecimal(priceB), priceMode },
      ),
    [qtyA, unitA, priceA, qtyB, unitB, priceB, priceMode],
  );

  return (
    <div className="p-5 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-[#DC2626]/15 text-[#EF4444]">
            <Scale size={18} />
          </div>
          <div>
            <h2 className="text-sm font-bold">Comparador: Qual compensa mais?</h2>
            <p className="text-xs text-[var(--h-text-secondary)]">
              Compare embalagens diferentes ou preços por kg / L na hora
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex p-1 rounded-xl bg-[var(--h-elevated)] border border-[var(--h-border)] text-xs">
            <button
              type="button"
              onClick={() => setPriceMode('per_base_unit')}
              className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition ${
                priceMode === 'per_base_unit'
                  ? 'bg-[#DC2626] text-white'
                  : 'text-[var(--h-text-secondary)]'
              }`}
            >
              Preço por kg / L
            </button>
            <button
              type="button"
              onClick={() => setPriceMode('package')}
              className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition ${
                priceMode === 'package'
                  ? 'bg-[#DC2626] text-white'
                  : 'text-[var(--h-text-secondary)]'
              }`}
            >
              Preço da embalagem
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--h-text-secondary)] hover:text-[var(--h-text-primary)] cursor-pointer"
            title="Fechar comparador"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[
          {
            label: 'Opção A',
            qty: qtyA,
            setQty: setQtyA,
            unit: unitA,
            setUnit: setUnitA,
            price: priceA,
            setPrice: setPriceA,
            isWinner: result.winner === 'A',
            evalData: result.optionA,
          },
          {
            label: 'Opção B',
            qty: qtyB,
            setQty: setQtyB,
            unit: unitB,
            setUnit: setUnitB,
            price: priceB,
            setPrice: setPriceB,
            isWinner: result.winner === 'B',
            evalData: result.optionB,
          },
        ].map((opt) => (
          <div
            key={opt.label}
            className={`p-3.5 rounded-xl border space-y-3 ${
              opt.isWinner
                ? 'border-[#10B981] bg-[#10B981]/8'
                : 'border-[var(--h-border)] bg-[var(--h-elevated)]/50'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">{opt.label}</span>
              {opt.isWinner && (
                <span className="px-2 py-0.5 rounded-full bg-[#10B981]/20 text-[#10B981] text-[11px] font-bold">
                  Mais vantajosa
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <label className="text-[11px] text-[var(--h-text-secondary)]">Qtd / Peso</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={opt.qty}
                  onChange={(e) => opt.setQty(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg text-sm bg-[var(--h-surface)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-[var(--h-text-secondary)]">Unidade</label>
                <select
                  value={opt.unit}
                  onChange={(e) => opt.setUnit(e.target.value as ShoppingUnit)}
                  className="w-full px-2 py-2 rounded-lg text-sm bg-[var(--h-surface)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
                >
                  {SHOPPING_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-[var(--h-text-secondary)]">
                  {priceMode === 'per_base_unit' ? 'R$ / base' : 'Preço (R$)'}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={opt.price}
                  onChange={(e) => opt.setPrice(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg text-sm bg-[var(--h-surface)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
                />
              </div>
            </div>

            {opt.evalData && (
              <div className="flex items-center justify-between text-xs pt-1 text-[var(--h-text-secondary)]">
                <span>
                  Equivale a{' '}
                  <strong className="text-[var(--h-text-primary)] tabular-nums">
                    {formatCurrency(opt.evalData.unitPricePerBase)}/{opt.evalData.baseUnitLabel}
                  </strong>
                </span>
                <span>
                  Total na compra:{' '}
                  <strong className="text-[var(--h-text-primary)] tabular-nums">
                    {formatCurrency(opt.evalData.totalPrice)}
                  </strong>
                </span>
              </div>
            )}
          </div>
        ))}
      </div>

      {!result.compatible ? (
        <div className="p-3 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-xs text-[#F59E0B]">
          {result.reason}
        </div>
      ) : (
        <div className="p-3.5 rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[var(--h-text-primary)]">
            {result.winner === 'TIE'
              ? `Empate técnico: ambas custam praticamente o mesmo por ${result.baseUnitLabel}.`
              : `Opção ${result.winner} compensa mais: sai ${formatCurrency(result.savingsPerBase)}/${result.baseUnitLabel} mais barata (${result.savingsPercent}% de economia).`}
          </span>
          {result.winner !== 'TIE' && result.optionA && result.optionB && (
            <span className="text-[var(--h-text-secondary)]">
              Porção A: {formatCurrency(result.optionA.totalPrice)} · Porção B:{' '}
              {formatCurrency(result.optionB.totalPrice)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
