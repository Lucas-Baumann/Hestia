# Especificação do Projeto — Hestia

> **Status:** Planejamento aprovado · **Nome oficial:** **Hestia** *(slug do repositório: `hestia`)*  
> **Conceito da marca:** inspirado em **Héstia** (deusa grega do lar e da chama da lareira), unindo acolhimento doméstico com estética moderna em **dark mode + vermelho carmim**.  
> **Objetivo deste documento:** servir como contexto completo para iniciar o desenvolvimento com IA em um novo workspace/conversa, preservando todas as decisões de produto, identidade visual, arquitetura e escopo.

---

## 1. Visão do Produto & Contexto Real

Aplicação **Mobile + Web + API própria** criada para **casais e famílias** centralizarem:
1. **Contas da casa** (recorrentes de valor fixo e de valor variável, como água/luz, além de gastos avulsos).
2. **Compras de mercado** via leitura do **QR Code da NFC-e** (multi-estado) ou cadastro manual, compilando automaticamente todos os itens no banco de dados.
3. **Histórico de compras e variação de preços**, mostrando de forma simples e visual se um produto ficou mais caro ou mais barato entre compras e **qual mercado costuma ser mais barato**.

### O que está FORA de escopo (decisões explícitas)
- ❌ **Divisão de dívidas ("quem deve quanto para quem"):** o app existe para **centralizar** as contas da casa em um único lugar compartilhado; a divisão financeira é tratada de forma pessoal fora do app.
- ❌ **Lembrete de remédios / saúde:** ficará isolado na evolução do repositório `done-flow` (não misturar domínios).
- ❌ **Poluição fiscal na interface:** o usuário final não quer ver códigos fiscais ou textos brutos de cupom. Os dados extraídos da NFC-e devem ser tratados, limpos e exibidos de forma amigável.

---

## 2. Arquitetura & Stack Definida

### Estrutura de Monorepo
```text
hestia/
├── apps/
│   ├── api/            # Back-end REST (Node.js + TypeScript + Fastify + Prisma + PostgreSQL)
│   ├── mobile/         # App Mobile (React Native + Expo + TypeScript + Expo Router)
│   └── web/            # Dashboard Web analítica (React + Vite + TypeScript + Tailwind + Recharts)
├── packages/
│   └── shared/         # Tipos TypeScript, schemas Zod e utilitários compartilhados (normalização, DTOs)
├── docker-compose.yml  # PostgreSQL local para desenvolvimento
└── package.json        # Workspaces (npm/pnpm)
```

### Identidade Visual & Iconografia (Aprovada)
- **Guia completo:** [`docs/brand-guidelines.md`](./docs/brand-guidelines.md) · **Tokens em código:** [`packages/shared/src/constants/theme.ts`](./packages/shared/src/constants/theme.ts)
- **Conceito:** *Chama do Lar* — interface moderna, limpa e de alto contraste, com suporte a **Dark Mode** (principal) e **Light Mode**.
- **Paleta oficial:**
  - **Primária (Carmim / Chama):** `#DC2626` (hover/destaque `#EF4444`, tom profundo `#991B1B`)
  - **Fundo Dark:** `#0B0D12` · **Superfície / Cards Dark:** `#141821` · **Elevado:** `#1B2130` · **Borda:** `#232938`
  - **Fundo Light:** `#F8FAFC` · **Superfície Light:** `#FFFFFF` · **Elevado:** `#F1F5F9` · **Borda:** `#E2E8F0`
  - **Semântica financeira:** queda de preço / pago `#10B981` (verde) · atenção / pendente / variável `#F59E0B` (âmbar) · alta de preço / vencido `#EF4444` (vermelho)
- **Símbolo oficial:** **Casa + Chama Integrada** — silhueta arquitetônica minimalista acolhendo a chama carmim no centro (SVGs em [`assets/brand/`](./assets/brand/)).
- **Norte de Iconografia (Mobile + Web):** **Lucide** (`lucide-react` / `lucide-react-native`), estilo **Outline + Badge Translúcido** (`strokeWidth` `1.75` na Web / `2` no Mobile, pontas arredondadas, escala `16px / 20px / 24px`, container *squircle* `12px` com `15%` fundo / `25%` borda no Dark e `10%` / `18%` no Light).
- **Tipografia:** `Inter` (UI) + `JetBrains Mono` (códigos/CNPJs), com `tabular-nums` obrigatório em todos os valores `R$` e percentuais.

### Stack Técnica
| Camada | Tecnologias |
| :--- | :--- |
| **Back-end (`apps/api`)** | Node.js (v20+), TypeScript, **Fastify**, **Prisma ORM**, **PostgreSQL**, **Zod** (validação), **JWT** (autenticação), **Swagger/OpenAPI** (`@fastify/swagger`), **Vitest** (testes) |
| **Mobile (`apps/mobile`)** | React Native, **Expo**, TypeScript, **Expo Router**, **`expo-camera`** (scanner QR Code NFC-e), armazenamento seguro de token (`expo-secure-store`) |
| **Web (`apps/web`)** | React, **Vite**, TypeScript, **Tailwind CSS**, **Recharts** (gráficos mensais e variação de preços) |
| **Qualidade & CI** | TypeScript `strict`, ESLint, testes unitários com Vitest/Jest, **GitHub Actions** rodando lint + testes a cada push |

### ADR — Por que API própria em Fastify (e não BaaS/Supabase)?
*(Esta justificativa deve constar no `README.md` do repositório final)*
1. **Controle total do parser multi-estado de NFC-e:** scraping/parse de URLs públicas das SEFAZ estaduais, tratamento de erros, cache e fallback exigem lógica dedicada de back-end.
2. **Regras de negócio centralizadas:** normalização de nomes de produtos, cálculo de variação percentual de preços, geração de contas recorrentes mensais e agregações servem tanto o **Mobile** quanto a **Dashboard Web** pela mesma API REST.
3. **Alinhamento técnico e portfólio:** demonstra domínio completo de arquitetura Fullstack + Mobile (API REST documentada em Swagger, modelagem relacional com Prisma, autenticação JWT e testes automatizados).
4. **Escolha pelo Fastify:** mais leve, performático e direto que frameworks pesados, com excelente integração com TypeScript e validação por schema.

---

## 3. Regras de Negócio & Módulos Principais

### 3.1. Casa Compartilhada (`Household`)
- Usuários fazem cadastro/login com e-mail e senha (JWT).
- Um usuário cria uma **Casa** e pode convidar outra pessoa (ex.: namorada/parceiro) via **código de convite** para ambos enxergarem e gerenciarem as mesmas contas, notas e histórico de preços.

### 3.2. Contas Recorrentes (Fixas e Variáveis)
- Cadastro de modelos de contas recorrentes (`recurring_bills`) com:
  - `name` (ex.: Aluguel, Internet, Água, Luz)
  - `dueDay` (dia do vencimento)
  - `isVariableAmount` (`boolean`)
  - `defaultAmount` (opcional, preenchido quando `isVariableAmount = false`)
- **Comportamento mensal:**
  - **Valor fixo (`isVariableAmount = false`):** gera automaticamente o lançamento do mês com o valor preenchido e status `PENDING`.
  - **Valor variável (`isVariableAmount = true` — ex.: água, luz):** gera o lançamento do mês com status `AWAITING_AMOUNT` (*"Aguardando valor"*), permitindo ao usuário apenas informar o valor da fatura quando ela chegar e marcar como `PAID`.
  - *(Arquitetura aberta para automações futuras de leitura de boletos/faturas.)*

### 3.3. Notas Fiscais (NFC-e Multi-estado) + Cadastro Manual
- **Leitura via QR Code (`expo-camera`):**
  - O mobile lê a URL do QR Code da NFC-e e envia para `POST /receipts/parse-nfce`.
  - O back-end usa um **padrão Adapter/Strategy por UF** (identifica o estado pela URL da SEFAZ — ex.: MG, SP, RJ, etc. — com um **parser HTML genérico** de fallback caso o estado ainda não tenha adapter específico).
  - Retorna JSON limpo: mercado (nome + CNPJ), data/hora, total e lista de itens (descrição bruta, sugestão de nome normalizado, quantidade, unidade, preço unitário, subtotal).
- **Conferência rápida + Salvamento:**
  - O usuário revisa rapidamente os itens limpos e confirma em 1 toque.
  - Ao confirmar (`POST /receipts`), o back-end:
    1. Salva/associa o mercado (`stores`) e os produtos normalizados (`products`).
    2. Grava a nota (`receipts`) e seus itens (`receipt_items`).
    3. Cria automaticamente uma despesa (`expenses`) vinculada na categoria **Mercado** para entrar no total do mês.
- **Cadastro Manual:** fluxo alternativo simples para compras sem NFC-e ou mercados de bairro.

### 3.4. Normalização de Produtos & Comparação de Preços
- Descrições fiscais brutas (ex.: `CAFE PILAO TRAD 500G`, `CAF PILAO 500G VAC`) são normalizadas (lowercase, remoção de abreviações/ruído, extração de peso/unidade quando possível) e mapeadas para um **Produto canônico** (`products`, ex.: `"Café Pilão 500g"`).
- O usuário pode **renomear ou mesclar** dois produtos manualmente para manter o histórico 100% preciso.
- **Duas visões dedicadas e limpas:**
  1. **Aba Histórico de Compras:** lista cronológica de compras por mercado, data e valor total; ao tocar, abre os itens de forma limpa e legível.
  2. **Aba Preços & Mercados:** permite buscar ou ver os produtos mais comprados com:
     - **Variação entre compras** do mesmo produto (`▲ +12%` ou `▼ -8%` em relação à compra anterior).
     - **Menor preço histórico** vs. último preço pago.
     - **Comparativo de mercados:** indica em qual mercado aquele produto costuma ser mais barato.

---

## 4. Modelagem Inicial de Dados (PostgreSQL / Prisma)

| Tabela | Campos principais | Papel |
| :--- | :--- | :--- |
| `users` | `id`, `name`, `email`, `passwordHash`, `createdAt` | Autenticação |
| `households` | `id`, `name`, `inviteCode`, `createdAt` | Espaço compartilhado da casa |
| `household_members` | `id`, `householdId`, `userId`, `role`, `joinedAt` | Vínculo usuário ↔ casa |
| `categories` | `id`, `householdId`, `name`, `color`, `icon` | Categorias de gastos (Mercado, Moradia, Contas, Lazer...) |
| `recurring_bills` | `id`, `householdId`, `categoryId`, `name`, `dueDay`, `isVariableAmount`, `defaultAmount`, `active` | Templates de contas fixas/variáveis |
| `expenses` | `id`, `householdId`, `categoryId`, `recurringBillId?`, `receiptId?`, `paidByUserId?`, `title`, `amount?`, `dueDate`, `paidAt?`, `status` (`AWAITING_AMOUNT`, `PENDING`, `PAID`) | Todos os gastos do mês |
| `stores` | `id`, `householdId`, `name`, `cnpj?`, `city?` | Mercados / estabelecimentos |
| `products` | `id`, `householdId`, `canonicalName`, `normalizedKey`, `unit?` | Catálogo normalizado de produtos |
| `receipts` | `id`, `householdId`, `storeId`, `purchasedAt`, `totalAmount`, `nfceUrl?`, `source` (`NFCE_QR`, `MANUAL`) | Cabeçalho da compra |
| `receipt_items` | `id`, `receiptId`, `productId`, `rawName`, `quantity`, `unitPrice`, `totalPrice` | Itens comprados (base do histórico de preços) |

---

## 5. Roadmap em Fases

### Fase 1 — Fundação & API (`apps/api` + `packages/shared`)
- [ ] Inicializar monorepo TypeScript + `docker-compose.yml` (PostgreSQL).
- [ ] Configurar Fastify, Prisma, Swagger (`/docs`), Zod e JWT Auth.
- [ ] Implementar módulos: Auth, Household (criação + convite), Categories, Recurring Bills (fixas/variáveis + geração mensal) e Expenses.
- [ ] Implementar serviço **NFC-e Parser** (arquitetura de adapters por UF + fallback genérico) e **Product Normalizer**.
- [ ] Implementar endpoints de **Histórico de Compras**, **Variação de Preços** e **Mercado mais barato por produto**.
- [ ] Escrever testes unitários (Vitest) para normalização, cálculo de variação de preços, geração de contas recorrentes e parser NFC-e (com HTML fixtures).

### Fase 2 — App Mobile MVP (`apps/mobile`)
- [ ] Setup Expo + Expo Router + TypeScript + autenticação persistente.
- [ ] **Dashboard do Mês:** resumo financeiro, gastos por categoria, contas próximas e botão de destaque *"Escanear Nota"*.
- [ ] **Contas & Gastos:** gestão de contas fixas/variáveis (`Aguardando valor` → `Pendente` → `Pago`) e lançamentos avulsos.
- [ ] **Scanner NFC-e + Cadastro Manual:** leitura de QR Code com `expo-camera`, conferência limpa e salvamento.
- [ ] **Aba Histórico de Compras** e **Aba Preços & Mercados** (variação `%` + mercado mais barato).

### Fase 3 — Dashboard Web (`apps/web`)
- [ ] Setup React + Vite + TypeScript + Tailwind CSS + Recharts consumindo a mesma API REST.
- [ ] Visão analítica mensal (gráficos de evolução de gastos e categorias).
- [ ] Tabela/gráficos de variação de preços e comparativo de mercados.
- [ ] Deploy ao vivo (Vercel/GitHub Pages) + modo demo para recrutadores testarem sem precisar criar conta.

### Fase 4 — Evoluções (Pós-MVP)
- [ ] **Lista de compras compartilhada** com estimativa automática do carrinho baseada no último preço pago de cada produto.
- [ ] **Indicador de "Inflação da Casa"** (variação da cesta de compras do casal ao longo dos meses).
- [ ] **Alertas de vencimento** de contas fixas/variáveis (notificações locais/push).
- [ ] **Exportação de fechamento mensal** em PDF/CSV.

---

## 6. Padrões de Engenharia & Portfólio
- Documentar o repositório com **README bilíngue (PT-BR / EN)**, incluindo a seção de **Decisões Arquiteturais (ADR)**, diagrama de arquitetura, instruções com Docker e screenshots reais do Mobile + Web.
- Configurar **GitHub Actions** para rodar build e testes automaticamente em PRs e pushes na `main`.
- Manter commits semânticos (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).

---

## 7. Prompt pronto para iniciar a nova conversa com IA

```text
Quero iniciar o desenvolvimento do projeto Hestia descrito no documento `project_spec.md` em anexo.
Vamos começar exclusivamente pela Fase 1 (Fundação do Monorepo `hestia` + API em Node.js/TypeScript/Fastify + Prisma + PostgreSQL + Parser NFC-e com padrão Adapter + Testes com Vitest).
Antes de escrever o código, confirme a estrutura de pastas inicial e o schema Prisma completo.
```
