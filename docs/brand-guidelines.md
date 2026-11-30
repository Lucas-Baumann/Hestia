# Guia de Identidade Visual — Hestia

> **Conceito:** *Chama do Lar* — acolhimento doméstico com estética limpa e moderna em **Dark Mode + Carmim**, com suporte completo a **Light Mode**.  
> **Fonte única de verdade em código:** [`packages/shared/src/constants/theme.ts`](../packages/shared/src/constants/theme.ts)

---

## 1. Marca & Símbolo Principal

O símbolo oficial do **Hestia** é a **Casa + Chama Integrada**: uma silhueta arquitetônica minimalista de telhado/lar acolhendo a chama carmim no centro.

### Arquivos Oficiais (`assets/brand/`)
| Arquivo | Uso recomendado |
| :--- | :--- |
| [`hestia-mark-dark.svg`](../assets/brand/hestia-mark-dark.svg) | Ícone principal do App (iOS/Android Dark), Splash Screen e avatar de repositório |
| [`hestia-mark-crimson.svg`](../assets/brand/hestia-mark-crimson.svg) | Variação de destaque em fundo Carmim (`#DC2626 → #991B1B`), banners e cards promocionais |
| [`hestia-mark-transparent.svg`](../assets/brand/hestia-mark-transparent.svg) | Header/Sidebar em Dark Mode, favicon dark e ícones adaptativos |
| [`hestia-mark-light.svg`](../assets/brand/hestia-mark-light.svg) | Header/Sidebar em Light Mode e documentos claros |

### Regras de uso do símbolo
- **Tamanho mínimo legível:** `16px` (favicon) · `28–32px` (header/sidebar) · `64px+` (app icon).
- **Área de respiro:** manter margem livre de pelo menos `20%` da largura do símbolo ao redor.
- **Wordmark:** usar **Hestia** em peso `Bold` (`700`) com tracking levemente fechado (`-0.02em`), sempre alinhado verticalmente ao centro do símbolo.

---

## 2. Paleta de Cores

### Marca (Carmim / Chama)
| Token | Hex | Uso |
| :--- | :--- | :--- |
| `brand.primary` | `#DC2626` | Botões primários (ex.: *Escanear Nota*), item ativo de navegação, destaque principal |
| `brand.primaryHover` | `#EF4444` | Estado hover/pressed e gradiente superior da chama |
| `brand.primaryDeep` | `#991B1B` | Gradiente profundo do ícone carmim e estados ativos escuros |

### Superfícies & Texto
| Token | Dark Mode (Principal) | Light Mode | Uso |
| :--- | :--- | :--- | :--- |
| `background` | `#0B0D12` | `#F8FAFC` | Fundo base das telas |
| `surface` | `#141821` | `#FFFFFF` | Cards, modais, sidebar e tab bar |
| `elevated` | `#1B2130` | `#F1F5F9` | Itens internos de lista, inputs, containers de badge |
| `border` | `#232938` | `#E2E8F0` | Bordas sutis de `1px` em cards e divisores |
| `textPrimary` | `#F8FAFC` | `#0F172A` | Títulos, valores financeiros e texto principal |
| `textSecondary` | `#94A3B8` | `#475569` | Rótulos, datas, subtítulos e ícones inativos |

### Semântica Financeira
| Token | Hex | Uso |
| :--- | :--- | :--- |
| `semantic.priceDown` / `paid` | `#10B981` | Queda de preço (`▼ -8%`), economia no mês, conta `PAID` |
| `semantic.warning` / `pending` / `awaitingAmount` | `#F59E0B` | Conta `PENDING`, conta variável `AWAITING_AMOUNT`, alertas de atenção |
| `semantic.priceUp` / `danger` | `#EF4444` | Alta de preço (`▲ +14%`), conta vencida, ações destrutivas |

### Categorias Padrão da Casa
| Categoria | Cor | Ícone (Lucide) |
| :--- | :--- | :--- |
| Mercado | `#DC2626` | `shopping-cart` |
| Moradia | `#2563EB` | `home` |
| Contas | `#F59E0B` | `zap` |
| Internet & TV | `#8B5CF6` | `wifi` |
| Transporte | `#06B6D4` | `car` |
| Lazer | `#10B981` | `sparkles` |
| Outros | `#64748B` | `tag` |

---

## 3. Norte de Iconografia (Mobile + Web + Dashboards)

- **Biblioteca única:** **Lucide** (`lucide-react` na Web · `lucide-react-native` no Mobile).
- **Estilo oficial:** **Outline + Badge Translúcido**.
- **Traço:** pontas arredondadas (`strokeLinecap="round"`, `strokeLinejoin="round"`), espessura `1.75px` na Web e `2px` no Mobile.

### Escala fixa de tamanhos
| Tamanho | Contexto |
| :--- | :--- |
| `16px` (`sm`) | Badges inline, status em tabelas, variação de preço, botões compactos |
| `20px` (`md`) | Itens de lista, cards de categoria, botões padrão, navegação lateral |
| `24px` (`lg`) | Tab bar mobile, cabeçalhos de seção, cards de KPI em destaque |

### Regra do Badge Translúcido (Categorias & KPIs)
Ícones coloridos em cards de KPI e categorias devem ficar dentro de um *squircle* (`border-radius: 12px`, `36×36px`):
- **Dark Mode:** fundo com **15%** de opacidade da cor do ícone + borda de `1px` com **25%** de opacidade.
- **Light Mode:** fundo com **10%** de opacidade da cor do ícone + borda de `1px` com **18%** de opacidade.
- **Navegação inativa:** ícones sem badge, em `textSecondary` (`#94A3B8` / `#475569`). Item ativo usa `brand.primary` (`#DC2626`) com fundo translúcido (`14%` dark / `8%` light).

### Catálogo Canônico (`HESTIA_UI_ICONS`)
- **Navegação:** `layout-dashboard` (Dashboard) · `receipt-text` (Contas) · `scan-line` (Escanear NFC-e) · `tag` (Preços & Mercados) · `history` (Histórico) · `users` (Nosso Lar) · `settings` (Ajustes)
- **KPIs de Dashboard:** `wallet` (Total do Mês) · `trending-down` (Economia) · `trending-up` (Alta / Inflação) · `clock` (Aguardando Valor) · `store` (Melhor Mercado)
- **Status de Conta:** `check-circle-2` (Pago) · `clock` (Pendente) · `circle-dashed` (Aguardando Valor) · `alert-triangle` (Vencida)

---

## 4. Tipografia & Números Financeiros

- **Fonte principal (UI):** `Inter` (fallback `system-ui, -apple-system, sans-serif`).
- **Fonte monoespaçada (códigos/CNPJs/hex):** `JetBrains Mono` (fallback `ui-monospace`).
- **Regra obrigatória para dinheiro e percentuais:** aplicar sempre `font-variant-numeric: tabular-nums` (`tabular-nums` no Tailwind / `fontVariant: ['tabular-nums']` no React Native) em valores `R$`, totais de KPI e variações `%` para alinhamento perfeito em colunas e gráficos.

---

## 5. Raios de Borda & Elevação

- **Inputs / Botões internos / Itens de lista:** `8px` (`sm`) ou `12px` (`md`).
- **Cards de Dashboard / Modais:** `16px` (`lg`).
- **Sheets / Destaque Hero:** `20px` (`xl`).
- **Pills / Chips de status:** `9999px` (`full`).
- **Elevação no Dark Mode:** priorizar contraste de superfície (`#0B0D12` → `#141821` → `#1B2130`) + borda `1px solid #232938` em vez de sombras pesadas.
