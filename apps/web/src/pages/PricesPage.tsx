import { useCallback, useEffect, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Search, Store, Tag, TrendingDown, TrendingUp } from 'lucide-react';
import {
  api,
  type HouseholdInflationDTO,
  type ProductPriceDetailDTO,
  type ProductPriceItemDTO,
} from '../lib/api';
import { formatCurrency, formatDateShort } from '../lib/format';
import { IconBadge } from '../components/IconBadge';
import { useTheme } from '../contexts/ThemeContext';

export function PricesPage() {
  const { isDark } = useTheme();
  const [search, setSearch] = useState('');
  const [products, setProducts] = useState<ProductPriceItemDTO[]>([]);
  const [inflation, setInflation] = useState<HouseholdInflationDTO | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ProductPriceDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const loadProducts = useCallback(async (query?: string) => {
    setLoading(true);
    try {
      const list = await api.listProductPrices(query);
      setProducts(list);
      if (list.length > 0) {
        setSelectedId((prev) => (prev && list.some((p) => p.id === prev) ? prev : list[0].id));
      } else {
        setSelectedId(null);
        setDetail(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void api.getHouseholdInflation().then(setInflation).catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadProducts(search);
    }, 200);
    return () => clearTimeout(timer);
  }, [search, loadProducts]);

  useEffect(() => {
    if (!selectedId) return;
    setLoadingDetail(true);
    api
      .getProductPriceDetail(selectedId)
      .then((res) => setDetail(res))
      .finally(() => setLoadingDetail(false));
  }, [selectedId]);

  const gridStroke = isDark ? '#232938' : '#E2E8F0';
  const tickColor = isDark ? '#94A3B8' : '#475569';
  const tooltipBg = isDark ? '#141821' : '#FFFFFF';
  const tooltipBorder = isDark ? '#232938' : '#E2E8F0';
  const tooltipText = isDark ? '#F8FAFC' : '#0F172A';

  const chartData =
    detail?.history.map((h) => ({
      date: formatDateShort(h.purchasedAt),
      price: h.unitPrice,
      store: h.storeName,
    })) ?? [];

  return (
    <div className="space-y-5">
      {/* Household Inflation Banner */}
      {inflation && inflation.comparedProductsCount > 0 && (
        <div className="p-4 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-5 flex items-center gap-3.5">
            <IconBadge
              icon={
                (inflation.basketVariationPercent ?? 0) > 0 ? TrendingUp : TrendingDown
              }
              color={(inflation.basketVariationPercent ?? 0) > 0 ? '#EF4444' : '#10B981'}
            />
            <div>
              <div className="text-xs font-medium text-[var(--h-text-secondary)]">
                Inflação da Casa ({inflation.comparedProductsCount} itens recorrentes)
              </div>
              <div className="flex items-baseline gap-2 mt-0.5">
                <span
                  className={`text-2xl font-bold tabular-nums ${
                    (inflation.basketVariationPercent ?? 0) > 0
                      ? 'text-[#EF4444]'
                      : (inflation.basketVariationPercent ?? 0) < 0
                        ? 'text-[#10B981]'
                        : ''
                  }`}
                >
                  {(inflation.basketVariationPercent ?? 0) > 0 ? '+' : ''}
                  {(inflation.basketVariationPercent ?? 0).toFixed(1)}%
                </span>
                <span className="text-xs text-[var(--h-text-secondary)]">
                  Cesta: {formatCurrency(inflation.baselineBasketTotal)} →{' '}
                  {formatCurrency(inflation.currentBasketTotal)}
                </span>
              </div>
            </div>
          </div>

          <div className="md:col-span-7 flex flex-wrap items-center gap-2 md:justify-end text-xs">
            <span className="px-2.5 py-1 rounded-full bg-[#EF4444]/10 text-[#EF4444] font-semibold">
              ▲ {inflation.risingCount} subiram
            </span>
            <span className="px-2.5 py-1 rounded-full bg-[#10B981]/10 text-[#10B981] font-semibold">
              ▼ {inflation.fallingCount} caíram
            </span>
            {inflation.topRisers[0] && (
              <span className="px-2.5 py-1 rounded-full border border-[var(--h-border)] bg-[var(--h-elevated)] text-[var(--h-text-secondary)]">
                Maior alta:{' '}
                <strong className="text-[#EF4444]">
                  {inflation.topRisers[0].canonicalName} (+
                  {inflation.topRisers[0].variationPercent.toFixed(1)}%)
                </strong>
              </span>
            )}
            {inflation.topFallers[0] && (
              <span className="px-2.5 py-1 rounded-full border border-[var(--h-border)] bg-[var(--h-elevated)] text-[var(--h-text-secondary)]">
                Maior queda:{' '}
                <strong className="text-[#10B981]">
                  {inflation.topFallers[0].canonicalName} (
                  {inflation.topFallers[0].variationPercent.toFixed(1)}%)
                </strong>
              </span>
            )}
          </div>
        </div>
      )}

      {/* Search Bar */}
      <div className="relative max-w-md">
        <Search
          size={16}
          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--h-text-secondary)]"
        />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar produto (ex.: café, azeite, leite)..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl text-sm bg-[var(--h-surface)] border border-[var(--h-border)] focus:outline-none focus:border-[#DC2626]"
        />
      </div>

      {/* Master-Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Product List */}
        <div className="lg:col-span-5 space-y-2.5">
          {loading ? (
            <div className="p-8 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] text-center text-xs text-[var(--h-text-secondary)]">
              Carregando histórico de preços...
            </div>
          ) : products.length === 0 ? (
            <div className="p-8 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] text-center text-xs text-[var(--h-text-secondary)]">
              Nenhum produto encontrado.
            </div>
          ) : (
            products.map((prod) => {
              const isSelected = prod.id === selectedId;
              const v = prod.analytics.variationPercent;
              return (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => setSelectedId(prod.id)}
                  className={`w-full text-left p-4 rounded-2xl border cursor-pointer transition space-y-2.5 ${
                    isSelected
                      ? 'bg-[var(--h-surface)] border-[#DC2626] ring-1 ring-[#DC2626]/40'
                      : 'bg-[var(--h-surface)] border-[var(--h-border)] hover:border-[#DC2626]/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{prod.canonicalName}</div>
                      <div className="text-xs text-[var(--h-text-secondary)] mt-0.5">
                        {prod.analytics.purchaseCount}{' '}
                        {prod.analytics.purchaseCount === 1 ? 'compra' : 'compras'} · Último:{' '}
                        {prod.analytics.lastStoreName ?? '—'}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-base font-bold tabular-nums">
                        {formatCurrency(prod.analytics.lastPrice)}
                      </div>
                      {v !== null && (
                        <span
                          className={`inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums ${
                            v <= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                          }`}
                        >
                          {v <= 0 ? <TrendingDown size={13} /> : <TrendingUp size={13} />}
                          {v > 0 ? `+${v.toFixed(1)}%` : `${v.toFixed(1)}%`}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-2 border-t border-[var(--h-border)]">
                    <span className="text-[var(--h-text-secondary)]">
                      Menor:{' '}
                      <strong className="text-[#10B981] tabular-nums">
                        {formatCurrency(prod.analytics.lowestPrice)}
                      </strong>
                    </span>
                    {prod.analytics.cheapestStore && (
                      <span className="text-[var(--h-text-secondary)] truncate">
                        Mais barato:{' '}
                        <strong className="text-[var(--h-text-primary)]">
                          {prod.analytics.cheapestStore.storeName}
                        </strong>
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Product Detail & Charts */}
        <div className="lg:col-span-7">
          {!detail || loadingDetail ? (
            <div className="p-10 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] text-center text-xs text-[var(--h-text-secondary)]">
              {loadingDetail ? 'Carregando análise do produto...' : 'Selecione um produto ao lado.'}
            </div>
          ) : (
            <div className="p-5 rounded-2xl border border-[var(--h-border)] bg-[var(--h-surface)] space-y-5">
              {/* Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <IconBadge icon={Tag} color="#DC2626" size="lg" />
                  <div>
                    <h2 className="text-base font-bold">{detail.canonicalName}</h2>
                    <p className="text-xs text-[var(--h-text-secondary)]">
                      {detail.analytics.purchaseCount} registros · Média histórica{' '}
                      <span className="tabular-nums font-medium">
                        {formatCurrency(detail.analytics.averagePrice)}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-[var(--h-text-secondary)]">Último preço</div>
                  <div className="text-xl font-bold tabular-nums">
                    {formatCurrency(detail.analytics.lastPrice)}
                  </div>
                </div>
              </div>

              {/* Price History LineChart */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--h-text-secondary)]">
                  Evolução de Preço Unitário
                </h3>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                      <XAxis
                        dataKey="date"
                        tick={{ fill: tickColor, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: tickColor, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        domain={['auto', 'auto']}
                        tickFormatter={(v) => `R$${v}`}
                        width={58}
                      />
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
                        formatter={(value) => [formatCurrency(Number(value ?? 0)), 'Preço unitário']}
                        labelFormatter={(label, payload) => {
                          const store = payload?.[0]?.payload?.store;
                          return store ? `${label} · ${store}` : label;
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="price"
                        stroke="#DC2626"
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: '#DC2626', strokeWidth: 0 }}
                        activeDot={{ r: 6, fill: '#EF4444' }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Store Comparison Ranking */}
              <div className="space-y-2.5 pt-2 border-t border-[var(--h-border)]">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--h-text-secondary)]">
                    Comparativo por Mercado
                  </h3>
                  <span className="text-xs text-[var(--h-text-secondary)]">Ordenado pelo menor preço médio</span>
                </div>

                <div className="space-y-2">
                  {[...detail.analytics.storeComparison]
                    .sort((a, b) => a.averagePrice - b.averagePrice)
                    .map((st, idx) => {
                      const isBest = idx === 0;
                      const maxAvg = Math.max(
                        ...detail.analytics.storeComparison.map((x) => x.averagePrice),
                        1,
                      );
                      const widthPct = Math.max(20, Math.round((st.averagePrice / maxAvg) * 100));
                      return (
                        <div
                          key={st.storeId}
                          className="p-3 rounded-xl bg-[var(--h-elevated)] border border-[var(--h-border)] space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <Store
                                size={15}
                                className={isBest ? 'text-[#10B981]' : 'text-[var(--h-text-secondary)]'}
                              />
                              <span className="font-semibold truncate">{st.storeName}</span>
                              {isBest && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#10B981]/15 text-[#10B981]">
                                  Mais barato
                                </span>
                              )}
                            </div>
                            <div className="text-right tabular-nums shrink-0">
                              <span className="font-bold">{formatCurrency(st.averagePrice)}</span>
                              <span className="text-[var(--h-text-secondary)] ml-1.5">
                                (mín. {formatCurrency(st.lowestPrice)})
                              </span>
                            </div>
                          </div>
                          <div className="h-1.5 rounded-full bg-[var(--h-surface)] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${widthPct}%`,
                                backgroundColor: isBest ? '#10B981' : '#DC2626',
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
