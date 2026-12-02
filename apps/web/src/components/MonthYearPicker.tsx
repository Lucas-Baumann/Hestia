import { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatMonthLabel, getCurrentMonth, shiftMonth } from '../lib/format';

interface MonthYearPickerProps {
  value: string; // YYYY-MM
  onChange: (month: string) => void;
}

const MONTH_LABELS = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

export function MonthYearPicker({ value, onChange }: MonthYearPickerProps) {
  const [selectedYear, selectedMonthNum] = value.split('-').map(Number);
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(selectedYear);
  const containerRef = useRef<HTMLDivElement>(null);

  const currentMonth = getCurrentMonth();

  useEffect(() => {
    setViewYear(selectedYear);
  }, [selectedYear]);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const selectMonth = (monthIndex: number) => {
    const next = `${viewYear}-${String(monthIndex + 1).padStart(2, '0')}`;
    onChange(next);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative inline-flex items-center self-start">
      <div className="inline-flex items-center gap-1 p-1 rounded-xl border border-[var(--h-border)] bg-[var(--h-surface)]">
        <button
          type="button"
          onClick={() => onChange(shiftMonth(value, -1))}
          className="p-1.5 rounded-lg hover:bg-[var(--h-elevated)] text-[var(--h-text-secondary)] hover:text-[var(--h-text-primary)] cursor-pointer transition"
          aria-label="Mês anterior"
          title="Mês anterior"
        >
          <ChevronLeft size={16} />
        </button>

        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--h-elevated)] text-xs font-semibold min-w-36 justify-center cursor-pointer transition"
          aria-haspopup="dialog"
          aria-expanded={open}
          title="Escolher mês e ano"
        >
          <Calendar size={14} className="text-[#DC2626] shrink-0" />
          <span>{formatMonthLabel(value)}</span>
          <ChevronDown
            size={14}
            className={`text-[var(--h-text-secondary)] transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>

        <button
          type="button"
          onClick={() => onChange(shiftMonth(value, 1))}
          className="p-1.5 rounded-lg hover:bg-[var(--h-elevated)] text-[var(--h-text-secondary)] hover:text-[var(--h-text-primary)] cursor-pointer transition"
          aria-label="Próximo mês"
          title="Próximo mês"
        >
          <ChevronRight size={16} />
        </button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-label="Selecionar mês e ano"
          className="absolute right-0 top-full mt-2 z-50 w-64 p-3.5 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] shadow-xl space-y-3"
        >
          {/* Year Header */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setViewYear((y) => y - 1)}
              className="p-1.5 rounded-lg hover:bg-[var(--h-elevated)] text-[var(--h-text-secondary)] hover:text-[var(--h-text-primary)] cursor-pointer transition"
              aria-label="Ano anterior"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="text-sm font-bold tabular-nums">{viewYear}</span>
            <button
              type="button"
              onClick={() => setViewYear((y) => y + 1)}
              className="p-1.5 rounded-lg hover:bg-[var(--h-elevated)] text-[var(--h-text-secondary)] hover:text-[var(--h-text-primary)] cursor-pointer transition"
              aria-label="Próximo ano"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          {/* 12-Month Grid */}
          <div className="grid grid-cols-3 gap-1.5">
            {MONTH_LABELS.map((label, idx) => {
              const candidate = `${viewYear}-${String(idx + 1).padStart(2, '0')}`;
              const isSelected = viewYear === selectedYear && idx + 1 === selectedMonthNum;
              const isCurrent = candidate === currentMonth;

              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => selectMonth(idx)}
                  className={`py-2 rounded-xl text-xs font-semibold cursor-pointer transition ${
                    isSelected
                      ? 'bg-[#DC2626] text-white shadow-sm'
                      : isCurrent
                        ? 'border border-[#DC2626]/50 text-[#EF4444] hover:bg-[#DC2626]/10'
                        : 'text-[var(--h-text-secondary)] hover:text-[var(--h-text-primary)] hover:bg-[var(--h-elevated)]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Footer Quick Jump */}
          {value !== currentMonth && (
            <div className="pt-2 border-t border-[var(--h-border)]">
              <button
                type="button"
                onClick={() => {
                  onChange(currentMonth);
                  setOpen(false);
                }}
                className="w-full py-1.5 rounded-lg text-xs font-semibold text-[#EF4444] hover:bg-[#DC2626]/10 cursor-pointer transition"
              >
                Voltar para o mês atual
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
