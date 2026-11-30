import { useEffect, useState } from 'react';
import { QrCode, ReceiptText, ShoppingCart, Store } from 'lucide-react';
import { api, type ReceiptDetailDTO, type ReceiptListItemDTO } from '../lib/api';
import { formatCurrency, formatDateFull } from '../lib/format';
import { IconBadge } from '../components/IconBadge';

export function ReceiptsPage() {
  const [receipts, setReceipts] = useState<ReceiptListItemDTO[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ReceiptDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);

  useEffect(() => {
    setLoading(true);
    api
      .listReceipts()
      .then((list) => {
        setReceipts(list);
        if (list.length > 0) setSelectedId(list[0].id);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    setLoadingDetail(true);
    api
      .getReceipt(selectedId)
      .then((res) => setDetail(res))
      .finally(() => setLoadingDetail(false));
  }, [selectedId]);

  if (loading) {
    return (
      <div className="p-8 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] text-center text-xs text-[var(--h-text-secondary)]">
        Carregando histórico de compras...
      </div>
    );
  }

  if (receipts.length === 0) {
    return (
      <div className="p-10 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] text-center space-y-2">
        <div className="flex justify-center">
          <IconBadge icon={ShoppingCart} color="#DC2626" size="lg" />
        </div>
        <div className="text-sm font-semibold">Nenhuma nota registrada ainda</div>
        <p className="text-xs text-[var(--h-text-secondary)]">
          Escaneie o QR Code de uma NFC-e pelo app mobile para acompanhar os itens aqui.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Receipts List */}
      <div className="lg:col-span-5 space-y-2.5">
        {receipts.map((rec) => {
          const active = rec.id === selectedId;
          return (
            <button
              key={rec.id}
              type="button"
              onClick={() => setSelectedId(rec.id)}
              className={`w-full text-left p-4 rounded-2xl border cursor-pointer transition flex items-center justify-between gap-3 ${
                active
                  ? 'bg-[var(--h-surface)] border-[#DC2626] ring-1 ring-[#DC2626]/40'
                  : 'bg-[var(--h-surface)] border-[var(--h-border)] hover:border-[#DC2626]/40'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <IconBadge
                  icon={rec.source === 'NFCE_QR' ? QrCode : ReceiptText}
                  color={rec.source === 'NFCE_QR' ? '#DC2626' : '#8B5CF6'}
                  size="sm"
                />
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{rec.store.name}</div>
                  <div className="text-xs text-[var(--h-text-secondary)] mt-0.5">
                    {formatDateFull(rec.purchasedAt)} · {rec.itemsCount}{' '}
                    {rec.itemsCount === 1 ? 'item' : 'itens'}
                    {rec.createdByUser ? ` · ${rec.createdByUser.name}` : ''}
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-sm font-bold tabular-nums">
                  {formatCurrency(rec.totalAmount)}
                </div>
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[var(--h-elevated)] text-[var(--h-text-secondary)]">
                  {rec.source === 'NFCE_QR' ? 'NFC-e' : 'Manual'}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Receipt Items Detail */}
      <div className="lg:col-span-7">
        {!detail || loadingDetail ? (
          <div className="p-10 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] text-center text-xs text-[var(--h-text-secondary)]">
            Carregando itens da nota...
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] overflow-hidden">
            <div className="p-5 border-b border-[var(--h-border)] flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <IconBadge icon={Store} color="#DC2626" size="lg" />
                <div>
                  <h2 className="text-base font-bold">{detail.store.name}</h2>
                  <p className="text-xs text-[var(--h-text-secondary)]">
                    {formatDateFull(detail.purchasedAt)}
                    {detail.store.cnpj ? ` · CNPJ ${detail.store.cnpj}` : ''}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-[var(--h-text-secondary)]">Total da Compra</div>
                <div className="text-xl font-bold tabular-nums text-[#EF4444]">
                  {formatCurrency(detail.totalAmount)}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--h-border)] text-[11px] uppercase tracking-wider text-[var(--h-text-secondary)]">
                    <th className="py-3 px-4 font-semibold">Produto</th>
                    <th className="py-3 px-4 font-semibold text-right">Qtd</th>
                    <th className="py-3 px-4 font-semibold text-right">Unitário</th>
                    <th className="py-3 px-4 font-semibold text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--h-border)] text-sm">
                  {detail.items.map((item) => (
                    <tr key={item.id} className="hover:bg-[var(--h-elevated)]/50">
                      <td className="py-3 px-4">
                        <div className="font-medium text-sm">{item.canonicalName}</div>
                        <div className="text-[11px] font-mono-code text-[var(--h-text-secondary)]">
                          {item.rawName}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right text-xs tabular-nums text-[var(--h-text-secondary)]">
                        {item.quantity} {item.unit ?? 'UN'}
                      </td>
                      <td className="py-3 px-4 text-right text-xs tabular-nums">
                        {formatCurrency(item.unitPrice)}
                      </td>
                      <td className="py-3 px-4 text-right text-sm font-semibold tabular-nums">
                        {formatCurrency(item.totalPrice)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
