<div align="center">
  <img src="./assets/brand/hestia-mark-crimson.svg" alt="Hestia Logo" width="84" />
  <h1>Hestia</h1>
  <p>
    <strong>Gestão financeira doméstica compartilhada, leitura de notas fiscais (NFC-e), leitor de boletos, lista de compras offline e inteligência de preços para casais e famílias.</strong>
  </p>

  <p>
    <a href="https://hestia-coral.vercel.app/"><strong>Live Demo (Web)</strong></a> ·
    <a href="https://github.com/Lucas-Baumann/Hestia/releases/download/v1.0.0/hestia-v1.0.0.apk"><strong>APK Oficial (Android)</strong></a> ·
    <a href="https://github.com/Lucas-Baumann/Hestia/releases/download/v1.0.0-demo/hestia-demo.apk"><strong>APK Demo (Sem Login)</strong></a> ·
    <a href="https://hestia-api-mbgp.onrender.com/docs"><strong>Swagger / OpenAPI</strong></a> ·
    <a href="./docs/deploy.md"><strong>Guia de Deploy</strong></a>
  </p>

  <p>
    🇧🇷 <strong>Português (PT-BR)</strong> · <a href="./README.en.md">🇺🇸 Read in English</a>
  </p>
</div>

---

## Visão Geral

O **Hestia** (*inspirado em Héstia, deusa grega do lar e da chama da lareira*) é um ecossistema **Fullstack + Mobile** (API REST + App Mobile + Dashboard Web) criado para casais e famílias centralizarem:

1. **Contas da casa compartilhadas:** contas recorrentes de valor **fixo** (ex.: Aluguel, Internet) e **variável** (ex.: Água, Luz — geradas automaticamente todo mês como *Aguardando valor*, sem aplicação retroativa em meses anteriores), despesas avulsas com registro de quem adicionou/pagou e **alertas locais de vencimento** no celular.
2. **Scanner de NFC-e + Leitor de Boletos:**
   - Leitura do **QR Code da NFC-e** (multi-estado, com **WebView assistida** para portais da SEFAZ com CAPTCHA, como MG) e cadastro manual.
   - **Leitor de Boletos** (câmera ou linha digitável de 47/48 dígitos): identifica banco ou concessionária (Água, Luz, Internet, IPTU), vincula automaticamente com contas variáveis em aberto e suporta **parcelamento (1x até 12x + customizável)** para boletos bancários.
3. **Lista de Compras Compartilhada (Offline-First):** todos da casa adicionam e marcam itens como *"Pego"* simultaneamente (sincronização a cada 5s), com **estimativa automática do carrinho** pelo último preço pago e **funcionamento 100% offline** no mercado (fila local sincronizada ao reconectar).
4. **Inteligência de Preços & Inflação da Casa:** normalização automática de descrições fiscais truncadas (ex.: `CAFE PILAO TRAD 500G` → `Cafe Pilao 500g`), variação percentual entre compras (`▲` / `▼`), menor preço histórico, **comparativo de mercados** e indicador de **Inflação da Casa** sobre a cesta recorrente.
5. **Segurança & Autenticação:** senha forte + verificação de e-mail por código OTP de 6 dígitos, recuperação de senha (*Esqueci minha senha*), configurações da casa (renomear, membros e categorias personalizadas), Rate Limiting (`@fastify/rate-limit`) e proteção contra SSRF na consulta de NFC-e.

> **Decisão explícita de escopo:** o Hestia não faz divisão de dívidas (*"quem deve para quem"*) e não exibe poluição fiscal bruta na interface — o foco é clareza e centralização para o dia a dia do lar.

---

## Downloads & Acesso ao Vivo

- **Dashboard Web (com Modo Demo em 1 clique):** https://hestia-coral.vercel.app/
- **APK Oficial Android (`v1.0.0` — contas reais, login + verificação de e-mail):** [Baixar `hestia-v1.0.0.apk`](https://github.com/Lucas-Baumann/Hestia/releases/download/v1.0.0/hestia-v1.0.0.apk)
- **APK Demo Android (`v1.0.0-demo` — abre direto no Modo Demo, sem login):** [Baixar `hestia-demo.apk`](https://github.com/Lucas-Baumann/Hestia/releases/download/v1.0.0-demo/hestia-demo.apk)
- **API REST / Swagger OpenAPI:** https://hestia-api-mbgp.onrender.com/docs

---

## Screenshots (Web + Mobile)

### Dashboard Web (`apps/web`)

<p align="center">
  <img src="./docs/screenshots/web-overview.png" alt="Hestia Web — Visão Geral" width="100%" /><br/>
  <sub><strong>Visão Geral</strong> — KPIs mensais, calendário Mês/Ano, gráfico clicável de 6 meses e distribuição por categoria</sub>
</p>

<table>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/web-prices.png" alt="Hestia Web — Preços & Inflação da Casa" width="100%" /><br/>
      <sub><strong>Preços & Inflação da Casa</strong> — Índice da cesta recorrente, evolução unitária e comparativo por mercado</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/web-shopping.png" alt="Hestia Web — Lista de Compras" width="100%" /><br/>
      <sub><strong>Lista de Compras Compartilhada</strong> — Estimativa automática do carrinho e checklist sincronizado</sub>
    </td>
  </tr>
</table>

### App Mobile (`apps/mobile` — Android / iOS / Tablet)

<table>
  <tr>
    <td align="center" width="25%">
      <img src="./docs/screenshots/mobile-dashboard.png" alt="Hestia Mobile — Início" width="210" /><br/>
      <sub><strong>Início</strong> — Resumo, NFC-e e Leitor de Boletos</sub>
    </td>
    <td align="center" width="25%">
      <img src="./docs/screenshots/mobile-bills.png" alt="Hestia Mobile — Contas & Gastos" width="210" /><br/>
      <sub><strong>Contas</strong> — Fixas/variáveis e alertas</sub>
    </td>
    <td align="center" width="25%">
      <img src="./docs/screenshots/mobile-shopping.png" alt="Hestia Mobile — Lista de Compras" width="210" /><br/>
      <sub><strong>Lista Offline</strong> — Carrinho compartilhado</sub>
    </td>
    <td align="center" width="25%">
      <img src="./docs/screenshots/mobile-prices.png" alt="Hestia Mobile — Preços & Mercados" width="210" /><br/>
      <sub><strong>Preços</strong> — Inflação da Casa e mercados</sub>
    </td>
  </tr>
</table>

---

## Arquitetura do Ecossistema

```mermaid
flowchart LR
    Mobile["apps/mobile<br/>React Native + Expo SDK 58<br/>Offline Shopping + NFC-e + Boletos"] -->|REST + JWT| API
    Web["apps/web<br/>React 19 + Vite + Tailwind v4<br/>Recharts v3 + Modo Demo"] -->|REST + JWT| API
    Shared["packages/shared<br/>Zod Schemas + Normalizers<br/>Boleto Parser + Design Tokens"] -.-> Mobile
    Shared -.-> Web
    Shared -.-> API
    API["apps/api<br/>Node.js 22 + Fastify 5 + TypeScript<br/>Rate Limit + OTP Mailer + NFC-e"] --> Prisma["Prisma ORM"]
    Prisma --> DB[("PostgreSQL 16<br/>Local Docker / Neon Cloud")]
    API -.-> SEFAZ["Portais SEFAZ (*.gov.br)<br/>SP, MG, Fallback HTML"]
    API -.-> Resend["Resend API<br/>OTP E-mail & Reset Senha"]
```

### ADR — Por que API própria em Fastify (e não BaaS/Supabase)?

1. **Controle total do parser multi-estado de NFC-e:** requisições seguras (`*.gov.br` anti-SSRF) aos portais estaduais da SEFAZ, suporte a `iframe` / `meta refresh`, decodificação `ISO-8859-1`, detecção de CAPTCHA (`NFCE_CAPTCHA_REQUIRED`) e fallback por HTML renderizado (`POST /receipts/parse-html`).
2. **Regras de negócio centralizadas:** normalização de produtos e estabelecimentos, cálculo de variação percentual e **Inflação da Casa**, geração idempotente e não retroativa de contas recorrentes, estimativa da lista de compras e autenticação OTP servem tanto o **Mobile** quanto a **Web** pela mesma API REST.
3. **Qualidade & Engenharia:** TypeScript `strict` de ponta a ponta, validação Zod (`fastify-type-provider-zod`), Prisma ORM, 28 testes automatizados em Vitest, Docker multi-stage, CI e build automatizado de APKs no GitHub Actions.

---

## Stack Técnica

| Camada | Tecnologias |
| :--- | :--- |
| **Back-end (`apps/api`)** | Node.js 22, TypeScript `strict`, Fastify 5, `@fastify/rate-limit`, Prisma ORM, PostgreSQL 16, Zod, JWT, Cheerio, Resend API, Swagger (`/docs`), Vitest |
| **Mobile (`apps/mobile`)** | React Native, Expo SDK 58, Expo Router, `expo-camera`, `expo-notifications`, `expo-secure-store`, `AsyncStorage` (offline-first), `react-native-webview`, layout responsivo (celular + tablet) |
| **Web (`apps/web`)** | React 19, Vite 6, TypeScript, Tailwind CSS v4, Recharts v3, Lucide Icons, Dark/Light Mode + Modo Demo |
| **Shared (`packages/shared`)** | Schemas Zod, `normalizeProductName`, `formatShortStoreName`, `parseBrazilianBoleto`, Design Tokens |
| **Infra & Qualidade** | Docker Compose, Dockerfile multi-stage, GitHub Actions (CI + Build APKs), Neon (Postgres), Render (API), Vercel (Web) |

---

## Estrutura do Monorepo

```text
Hestia/
├── .github/workflows/         # CI (typecheck/build/test) + Build APK Demo & Oficial
├── apps/
│   ├── api/                   # Back-end Fastify + Prisma + Parser NFC-e + Vitest
│   ├── mobile/                # App Mobile Expo Router (Android/iOS + Tablet)
│   └── web/                   # Dashboard Web React + Vite + Recharts + Modo Demo
├── packages/
│   └── shared/                # Schemas Zod, normalizadores, parser de boletos e tokens
├── assets/brand/              # SVGs oficiais da marca Hestia
├── docs/                      # Brand guidelines, guia de deploy e screenshots
├── docker-compose.yml         # PostgreSQL 16 local
└── render.yaml                # Blueprint de deploy da API
```

---

## Como Rodar Localmente (Docker + npm workspaces)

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

## Roadmap

- [x] **Fase 1:** Monorepo, API Fastify + Prisma + PostgreSQL, Auth/Household, Contas fixas/variáveis, Parser NFC-e (Adapter/Strategy), Preços & Mercados e Testes Vitest.
- [x] **Fase 2:** App Mobile MVP (Expo SDK 58, Scanner NFC-e + WebView assistida SEFAZ, Cadastro Manual, Dark/Light Mode, Tablet/Paisagem, Ícone & Splash oficiais).
- [x] **Fase 3:** Dashboard Web analítica com Recharts v3, Calendário Mês/Ano, Gráfico interativo, Modo Demo e Deploy completo em nuvem (Neon + Render + Vercel).
- [x] **Fase 4:** Verificação de e-mail OTP & Recuperação de senha, Leitor de Boletos (com vínculo de contas variáveis e parcelamento), Lista de Compras Compartilhada offline-first, Indicador de *"Inflação da Casa"*, Alertas locais de vencimento, Configurações da Casa & Categorias e Hardening de segurança.
