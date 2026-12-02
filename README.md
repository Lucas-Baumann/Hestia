<div align="center">
  <img src="./assets/brand/hestia-mark-crimson.svg" alt="Hestia Logo" width="84" />
  <h1>Hestia</h1>
  <p>
    <strong>Gestão financeira doméstica compartilhada, leitura de notas fiscais (NFC-e) e inteligência de preços para casais e famílias.</strong><br/>
    <em>Shared household finance, Brazilian NFC-e receipt parsing, and grocery price intelligence for couples and families.</em>
  </p>

  <p>
    <a href="https://hestia-coral.vercel.app/"><strong>Live Demo (Web Dashboard)</strong></a> ·
    <a href="https://github.com/Lucas-Baumann/Hestia/releases/download/v1.0.0-demo/hestia-demo.apk"><strong>Download Android Demo APK</strong></a> ·
    <a href="https://hestia-api-mbgp.onrender.com/docs"><strong>Swagger / OpenAPI Docs</strong></a> ·
    <a href="./docs/deploy.md"><strong>Deploy Guide</strong></a> ·
    <a href="./docs/brand-guidelines.md"><strong>Brand Guidelines</strong></a>
  </p>

  <p>
    <a href="#-português-pt-br">Português (PT-BR)</a> ·
    <a href="#-english-en">English (EN)</a>
  </p>
</div>

---

## 🇧🇷 Português (PT-BR)

### Visão Geral

O **Hestia** (*inspirado em Héstia, deusa grega do lar e da chama da lareira*) é um ecossistema **Fullstack + Mobile** (API REST + App Mobile + Dashboard Web) criado para casais e famílias centralizarem:

1. **Contas da casa compartilhadas:** contas recorrentes de valor **fixo** (ex.: Aluguel, Internet) e de valor **variável** (ex.: Água, Luz — geradas automaticamente todo mês como *Aguardando valor*), além de despesas avulsas, com registro de quem adicionou e quem pagou.
2. **Compras de mercado e farmácia via NFC-e:** leitura do **QR Code da NFC-e** (multi-estado, com **WebView assistida** para portais da SEFAZ que exigem CAPTCHA, como MG) ou cadastro manual, com tag de categoria (*Mercado*, *Farmácia*, etc.).
3. **Histórico limpo e inteligência de preços:** normalização automática de descrições fiscais truncadas (ex.: `CAFE PILAO TRAD 500G` / `CAF PILAO 500G VAC` → `Cafe Pilao 500g`), variação percentual entre compras (`▲` / `▼`), menor preço histórico e **qual mercado costuma ser mais barato**.

> **Decisão explícita de escopo:** o Hestia não faz divisão de dívidas (*"quem deve para quem"*) e não exibe poluição fiscal bruta na interface — o foco é clareza e centralização para o dia a dia do lar.

---

### Screenshots (Web + Mobile)

#### Dashboard Web (`apps/web`)
<table>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/web-overview.png" alt="Hestia Web — Visão Geral" width="100%" /><br/>
      <sub><strong>Visão Geral</strong> — KPIs mensais, gráficos Recharts e Modo Demo</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/web-prices.png" alt="Hestia Web — Preços & Mercados" width="100%" /><br/>
      <sub><strong>Preços & Mercados</strong> — Evolução de preço e comparativo por mercado</sub>
    </td>
  </tr>
</table>

#### App Mobile (`apps/mobile` — Android / iOS / Tablet)

> **Teste agora no Android (APK de Demonstração):** [Baixar `hestia-demo.apk` (`v1.0.0-demo`)](https://github.com/Lucas-Baumann/Hestia/releases/download/v1.0.0-demo/hestia-demo.apk)  
> *Este APK é exclusivo para demonstração: abre diretamente no **Modo Demo** com dados fictícios (sem tela de login e sem exigir criação de conta). O aplicativo oficial com contas reais será distribuído separadamente.*

<table>
  <tr>
    <td align="center" width="33%">
      <img src="./docs/screenshots/mobile-dashboard.png" alt="Hestia Mobile — Início" width="240" /><br/>
      <sub><strong>Início</strong> — Resumo do mês e CTA Scanner NFC-e</sub>
    </td>
    <td align="center" width="33%">
      <img src="./docs/screenshots/mobile-bills.png" alt="Hestia Mobile — Contas & Gastos" width="240" /><br/>
      <sub><strong>Contas</strong> — Fixas/variáveis (Aguardando valor → Pago)</sub>
    </td>
    <td align="center" width="33%">
      <img src="./docs/screenshots/mobile-prices.png" alt="Hestia Mobile — Preços & Mercados" width="240" /><br/>
      <sub><strong>Preços</strong> — Menor preço e mercado mais barato</sub>
    </td>
  </tr>
</table>

---

### Arquitetura do Ecossistema

```mermaid
flowchart LR
    Mobile["apps/mobile<br/>React Native + Expo SDK 58<br/>Expo Router + expo-camera"] -->|REST + JWT| API
    Web["apps/web<br/>React 19 + Vite + Tailwind v4<br/>Recharts + Modo Demo"] -->|REST + JWT| API
    Shared["packages/shared<br/>Zod Schemas + Normalizers<br/>Design Tokens"] -.-> Mobile
    Shared -.-> Web
    Shared -.-> API
    API["apps/api<br/>Node.js 22 + Fastify + TypeScript<br/>Swagger + NFC-e Adapters"] --> Prisma["Prisma ORM"]
    Prisma --> DB[("PostgreSQL 16<br/>Local Docker / Neon Cloud")]
    API -.-> SEFAZ["Portais SEFAZ Estaduais<br/>(SP, MG, Fallback HTML)"]
```

### ADR — Por que API própria em Fastify (e não BaaS/Supabase)?

1. **Controle total do parser multi-estado de NFC-e:** requisições aos portais estaduais da SEFAZ, suporte a `iframe` / `meta refresh`, decodificação `ISO-8859-1`, detecção de CAPTCHA (`NFCE_CAPTCHA_REQUIRED`) e fallback por HTML renderizado (`POST /receipts/parse-html`) exigem lógica dedicada de back-end.
2. **Regras de negócio centralizadas:** normalização de produtos e estabelecimentos, cálculo de variação percentual de preços, geração idempotente de contas recorrentes mensais e agregações financeiras servem tanto o **Mobile** quanto a **Dashboard Web** pela mesma API REST.
3. **Alinhamento técnico e portfólio:** demonstra domínio completo de arquitetura Fullstack + Mobile (API REST documentada em OpenAPI/Swagger, modelagem relacional com Prisma, autenticação JWT, testes automatizados com Vitest e CI no GitHub Actions).
4. **Escolha pelo Fastify:** leve, performático e direto, com validação nativa de tipos via Zod (`fastify-type-provider-zod`).

---

### Stack Técnica

| Camada | Tecnologias |
| :--- | :--- |
| **Back-end (`apps/api`)** | Node.js 22, TypeScript `strict`, Fastify 5, Prisma ORM, PostgreSQL 16, Zod, JWT (`@fastify/jwt`), Cheerio, Swagger (`/docs`), Vitest |
| **Mobile (`apps/mobile`)** | React Native, Expo SDK 58, Expo Router, `expo-camera`, `expo-secure-store`, `expo-clipboard`, `react-native-webview`, layout responsivo (celular + tablet/paisagem) |
| **Web (`apps/web`)** | React 19, Vite 6, TypeScript, Tailwind CSS v4, Recharts v3, Lucide Icons, Dark/Light Mode + Modo Demo |
| **Shared (`packages/shared`)** | Schemas Zod, `normalizeProductName`, `formatShortStoreName`, `suggestCategoryNameForStore`, Design Tokens |
| **Infra & Qualidade** | Docker Compose, Dockerfile multi-stage, GitHub Actions CI, Neon (Postgres), Render (API), Vercel (Web) |

---

### Estrutura do Monorepo

```text
Hestia/
├── .github/workflows/ci.yml   # Typecheck, build e testes automáticos
├── apps/
│   ├── api/                   # Back-end Fastify + Prisma + Parser NFC-e + Vitest
│   ├── mobile/                # App Mobile Expo Router (Android/iOS + Tablet)
│   └── web/                   # Dashboard Web React + Vite + Recharts + Modo Demo
├── packages/
│   └── shared/                # Schemas Zod, normalizadores e tokens compartilhados
├── assets/brand/              # SVGs oficiais da marca Hestia
├── docs/                      # Brand guidelines e guia de deploy
├── docker-compose.yml         # PostgreSQL 16 local
└── render.yaml                # Blueprint de deploy da API
```

---

### Como Rodar Localmente (Docker + npm workspaces)

**Pré-requisitos:** Node.js `>= 20`, Docker Desktop.

```bash
# 1. Instalar dependências do monorepo
npm install

# 2. Subir o PostgreSQL local
npm run db:up

# 3. Gerar o Prisma Client e aplicar as migrations
npm run db:generate
npm run db:migrate

# 4. Rodar a API (http://localhost:3333 · Swagger em /docs)
npm run dev:api

# 5. Rodar a Dashboard Web (http://localhost:5173)
npm run dev:web

# 6. Rodar o App Mobile (Expo Go)
npm run dev:mobile
```

**Verificação de qualidade:**
```bash
npm run typecheck
npm run build
npm test
```

---

### Roadmap

- [x] **Fase 1:** Monorepo, API Fastify + Prisma + PostgreSQL, Auth/Household, Contas fixas/variáveis, Parser NFC-e (Adapter/Strategy), Preços & Mercados e Testes Vitest.
- [x] **Fase 2:** App Mobile MVP (Expo SDK 58, Scanner NFC-e + WebView assistida SEFAZ, Cadastro Manual, Dark/Light Mode, suporte a Tablet/Paisagem).
- [x] **Fase 3:** Dashboard Web analítica com gráficos Recharts, Modo Demo interativo e Deploy completo em nuvem (Neon + Render + Vercel).
- [ ] **Fase 4:** Lista de compras compartilhada com estimativa automática do carrinho, indicador de *"Inflação da Casa"*, alertas de vencimento e exportação PDF/CSV.

---

## 🇺🇸 English (EN)

### Overview

**Hestia** (*named after the Greek goddess of hearth and home*) is a **Fullstack + Mobile** ecosystem (REST API + Mobile App + Web Dashboard) built for couples and families to centralize:

1. **Shared household bills:** recurring **fixed** bills (Rent, Internet) and **variable** bills (Water, Electricity — auto-generated monthly as *Awaiting amount*), plus one-off expenses with creator and payer attribution.
2. **Grocery & pharmacy receipts (Brazilian NFC-e):** QR Code scanning across states (with an **assisted WebView** for SEFAZ portals requiring human CAPTCHA verification) plus manual entry and category tagging.
3. **Price history & store comparison:** automatic normalization of noisy/truncated fiscal item names, percentage price variation (`▲` / `▼`), historical lowest price, and **cheapest store ranking** per product.

### Live Production & Demo Links

- **Web Dashboard (with interactive Demo Mode):** https://hestia-coral.vercel.app/
- **Android Demo APK (`v1.0.0-demo`, auto-logged in, no login required):** https://github.com/Lucas-Baumann/Hestia/releases/download/v1.0.0-demo/hestia-demo.apk
- **REST API OpenAPI / Swagger Docs:** https://hestia-api-mbgp.onrender.com/docs

### ADR — Why a Custom Fastify API instead of BaaS?

1. **Multi-state NFC-e parsing:** scraping and parsing Brazilian SEFAZ portals (`Adapter/Strategy` per state, `iframe`/`meta-refresh` handling, Latin-1 decoding, CAPTCHA detection, and HTML fallback) requires dedicated backend control.
2. **Centralized domain rules:** product & store normalization, price analytics, idempotent monthly bill generation, and financial summaries serve both **Mobile** and **Web** from a single REST API.
3. **Engineering standards:** end-to-end TypeScript `strict`, Zod schema validation, Prisma relational modeling, automated Vitest test suite, Dockerized production build, and GitHub Actions CI.

### Quick Start

```bash
npm install
npm run db:up
npm run db:generate && npm run db:migrate
npm run dev:api     # http://localhost:3333 (/docs)
npm run dev:web     # http://localhost:5173
npm run dev:mobile  # Expo Go
npm test            # Vitest suite
```
