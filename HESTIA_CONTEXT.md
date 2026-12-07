# Hestia — Documento de Contexto & Arquitetura (Hub Olimpo)

> **Propósito deste arquivo:** servir como referência completa para qualquer novo chat, agente ou desenvolvedor no hub **Olimpo** entender rapidamente o que o **Hestia** faz, como o código está organizado, quais decisões técnicas e de segurança foram tomadas e como rodar/evoluir o projeto sem perder contexto.

---

## 1. Visão Geral do Produto

O **Hestia** (*inspirado em Héstia, deusa grega do lar e da chama da lareira*) é um ecossistema **Fullstack + Mobile** (`API REST` + `App Mobile Android/iOS` + `Dashboard Web`) localizado em `./Hestia/` dentro do hub **Olimpo**.

Ele foi criado para casais e famílias centralizarem:
1. **Contas da casa compartilhadas:** contas recorrentes **fixas** (Aluguel, Internet) e **variáveis** (Água, Luz — geradas todo mês como `AWAITING_AMOUNT`), despesas avulsas com registro de quem adicionou (`createdByUser`) e quem pagou (`paidByUser`), e **alertas locais de vencimento** no celular.
2. **Scanner de NFC-e + Leitor de Boletos:**
   - Leitura de **QR Code de NFC-e** (multi-estado, com **WebView assistida** no celular quando a SEFAZ exige CAPTCHA/Cloudflare, ex.: MG) e cadastro manual.
   - **Leitor de Boletos** (câmera de código de barras ou colar linha digitável de 47/48 dígitos): identifica banco ou concessionária (Água, Luz, Internet, IPTU), vincula automaticamente com contas variáveis em aberto e oferece **parcelamento (1x–12x + customizável)** para boletos bancários.
3. **Lista de Compras Compartilhada (Offline-First):** todos da casa adicionam e marcam itens como *"Pego"* simultaneamente (sincronização a cada 5s), com **estimativa automática do carrinho**, **recomendação do provável melhor mercado** para a lista atual (quando há histórico em 2+ mercados) e **funcionamento 100% offline** no celular.
4. **Histórico Limpo, Preços & Inflação da Casa:** normalização automática de descrições fiscais truncadas, variação percentual (`▲`/`▼`), menor preço histórico, comparativo de mercados e indicador de **Inflação da Casa** sobre a cesta recorrente.

### Decisões Explícitas de Escopo (Não Violá-las)
- **Sem divisão de dívidas** (*"quem deve para quem"*): o foco é centralização doméstica, não racha de despesas.
- **Sem poluição fiscal bruta na UI:** códigos NCM, CFOP, tributos e nomes truncados da SEFAZ são limpos antes de exibir.
- **1 casa por usuário:** um usuário pertence a apenas uma `Household` (`409 ALREADY_IN_HOUSEHOLD` ao tentar criar/entrar em outra).
- **Sem credenciais ou dados pessoais no repositório:** nunca commitar `.env`, chaves de API ou prints com dados reais.

---

## 2. Estrutura do Monorepo (`./Hestia/`)

Gerenciado via **npm workspaces** (`Node.js >= 22`, TypeScript `strict`).

```text
Olimpo/
├── HESTIA_CONTEXT.md                     # Este documento
└── Hestia/
    ├── .github/workflows/
    │   ├── ci.yml                        # Prisma generate -> build @hestia/shared -> typecheck -> build -> test
    │   ├── build-demo-apk.yml            # Gera hestia-demo.apk (EXPO_PUBLIC_DEMO_ONLY=true) -> release v1.0.0-demo
    │   └── build-official-apk.yml        # Gera hestia-v1.0.0.apk (login real + OTP) -> release v1.0.0
    ├── packages/shared/                  # Código compartilhado entre API, Web e Mobile
    │   └── src/
    │       ├── constants/theme.ts        # Paleta Obsidian/Crimson Ember (#DC2626) + categorias padrão
    │       ├── normalizer/
    │       │   ├── product-normalizer.ts # Limpa nomes truncados da SEFAZ (ex.: 600M -> 600ml)
    │       │   ├── store-normalizer.ts   # Encurta razão social + sugere categoria (Mercado/Farmácia)
    │       │   ├── boleto-parser.ts      # Decodifica boletos bancários (44/47) e concessionárias (44/48)
    │       │   └── unit-converter.ts     # Conversão g<->kg, ml<->L e comparador "Qual compensa mais?"
    │       └── schemas/index.ts          # Todos os schemas Zod compartilhados
    ├── apps/api/                         # Back-end Fastify 5 + Prisma 6 + PostgreSQL 16 + Vitest
    │   ├── Dockerfile                    # Multi-stage Node 22 Alpine (roda prisma migrate deploy no start)
    │   ├── prisma/
    │   │   ├── schema.prisma             # Modelagem relacional completa
    │   │   └── migrations/               # Histórico versionado de migrations SQL
    │   ├── src/
    │   │   ├── app.ts                    # Registro Fastify, CORS, Rate Limit, JWT, Swagger (/docs) e rotas
    │   │   ├── config/env.ts             # Validação Zod de env vars + trava de JWT_SECRET em produção
    │   │   ├── lib/
    │   │   │   ├── auth.ts               # authenticate & requireHousehold (multi-tenancy)
    │   │   │   ├── otp.ts                # Código 6 dígitos (randomInt), HMAC-SHA256, TTL 15m, cooldown 45s
    │   │   │   ├── email.ts              # Envio via Resend API (verificação de e-mail + reset de senha)
    │   │   │   └── errors.ts             # AppError e errorHandler padronizado
    │   │   └── modules/
    │   │       ├── auth/                 # register, verify-email, resend, login, forgot/reset-password, me
    │   │       ├── households/           # create, join, current, rename (PATCH /current), regenerate-invite
    │   │       ├── categories/           # CRUD de categorias (bloqueia delete se em uso)
    │   │       ├── recurring-bills/      # CRUD + geração idempotente e NÃO retroativa por mês
    │   │       ├── expenses/             # CRUD + pay + resumo mensal (byCategory, totais, upcomingBills)
    │   │       ├── receipts/             # parse-nfce (anti-SSRF *.gov.br), parse-html, CRUD + limpeza órfãos
    │   │       ├── products/             # histórico de preços, comparativo de mercados, Inflação da Casa
    │   │       └── shopping-list/        # CRUD lista compartilhada + otimizador de melhor mercado
    │   └── tests/                        # Suíte Vitest (20 testes na API + 10 no shared = 30/30)
    ├── apps/web/                         # Dashboard Web React 19 + Vite 6 + Tailwind v4 + Recharts v3
    │   └── src/
    │       ├── contexts/                 # AuthContext (inclui Modo Demo), ThemeContext (Dark/Light)
    │       ├── lib/                      # api.ts, demo-data.ts, format.ts
    │       ├── components/               # HestiaLogo, IconBadge, MonthYearPicker (calendário Mês/Ano)
    │       └── pages/                    # LoginPage (OTP + Reset), OverviewPage, BillsPage, ShoppingListPage, PricesPage, ReceiptsPage
    ├── apps/mobile/                      # App Mobile React Native + Expo SDK 58 + Expo Router
    │   ├── app.json                      # Ícone oficial, Adaptive Icon Android, Splash (#0B0D12), câmera
    │   ├── assets/                       # icon.png, adaptive-icon.png, splash-icon.png
    │   ├── src/
    │   │   ├── contexts/AuthContext.tsx  # Suporta conta real, Modo Demo e build EXPO_PUBLIC_DEMO_ONLY=true
    │   │   ├── hooks/useResponsiveLayout.ts # Suporte a celular, tablet e modo paisagem
    │   │   ├── lib/
    │   │   │   ├── api.ts                # Cliente REST (credenciais em globalThis + fallback SecureStore)
    │   │   │   ├── demo-data.ts          # Dados fictícios locais para Modo Demo
    │   │   │   ├── shopping-offline.ts   # Cache AsyncStorage + fila offline (add/toggle/delete/clear)
    │   │   │   └── notifications.ts      # Alertas locais expo-notifications (2 dias antes + dia às 09:00)
    │   │   └── theme/ThemeContext.tsx    # Dark/Light Mode
    │   └── app/
    │       ├── _layout.tsx               # Guards de autenticação e modals (scan, boleto, settings)
    │       ├── (auth)/                   # login, register, verify-email, forgot-password
    │       ├── (tabs)/                   # index (Início), bills (Contas), receipts (Compras), shopping-list (Lista), prices (Preços)
    │       ├── onboarding.tsx            # Criar casa ou entrar via código HST-XXXXXX
    │       ├── scan.tsx                  # Scanner QR NFC-e + WebView assistida SEFAZ + manual
    │       ├── boleto.tsx                # Scanner código de barras/linha digitável + parcelamento
    │       ├── settings.tsx              # Renomear casa, membros, criar/excluir categorias
    │       ├── receipt/[id].tsx          # Detalhes de uma compra/nota
    │       └── product/[id].tsx          # Histórico de preços e comparativo de mercados do produto
    ├── assets/brand/                     # SVGs oficiais da marca Hestia
    ├── docs/                             # brand-guidelines.md, deploy.md, screenshots/
    ├── README.md                         # Documentação principal em PT-BR
    ├── README.en.md                      # Documentação espelhada em Inglês
    ├── docker-compose.yml                # PostgreSQL 16 local
    └── render.yaml                       # Blueprint de deploy da API no Render
```

---

## 3. Modelagem de Dados (Prisma / PostgreSQL 16)

Arquivo: `Hestia/apps/api/prisma/schema.prisma`

- **`User`**: `id`, `name`, `email` (unique), `passwordHash`, campos de verificação de e-mail (`emailVerified`, `emailVerificationCodeHash`, `emailVerificationExpiresAt`, `emailVerificationSentAt`, `emailVerificationAttempts`) e redefinição de senha (`passwordResetCodeHash`, `passwordResetExpiresAt`, `passwordResetSentAt`, `passwordResetAttempts`).
- **`Household`** & **`HouseholdMember`**: `name`, `inviteCode` (`HST-XXXXXX`), `role` (`OWNER` | `MEMBER`). Regra de negócio: 1 casa por usuário.
- **`Category`**: `name`, `color`, `icon` (unique por casa).
- **`RecurringBill`**: `name`, `dueDay`, `isVariableAmount`, `defaultAmount`, `active`, `createdAt`.
- **`Expense`**: `title`, `amount`, `dueDate`, `paidAt`, `referenceMonth` (`YYYY-MM`), `status` (`AWAITING_AMOUNT` | `PENDING` | `PAID`), `recurringBillId?`, `receiptId?`, `createdByUserId?`, `paidByUserId?`.
- **`Store`**, **`Product`**, **`Receipt`**, **`ReceiptItem`**: normalização por `normalizedKey` (unique por casa), relacionamento `Receipt` 1:1 `Expense` (excluir despesa ou nota limpa a vinculada e remove produtos órfãos sem `ReceiptItem`).
- **`ShoppingItem`**: `name`, `quantity`, `unit`, `productId?`, `estimatedUnitPrice`, `checked`, `checkedAt`, `addedByUserId?`, `checkedByUserId?`.

---

## 4. Regras de Negócio & Segurança Importantes

1. **Contas Recorrentes Não Retroativas (`recurring-bills.service.ts`):**
   - `buildMonthlyBillEntries` filtra `referenceMonth >= createdAtMonth`. Uma conta criada em dezembro **nunca** é gerada retroativamente para novembro e meses anteriores.
2. **Parser de NFC-e (`nfce-parser.service.ts`):**
   - Usa padrão **Adapter/Strategy** (`MgNfceAdapter`, `SpNfceAdapter`, `GenericNfceAdapter`), decodifica `ISO-8859-1`, segue `iframe`/`meta refresh`, detecta CAPTCHA (`422 NFCE_CAPTCHA_REQUIRED`) e aceita HTML renderizado (`POST /receipts/parse-html`).
   - **Proteção SSRF (`assertAllowedNfceUrl`):** só permite requisições server-side para domínios oficiais `*.gov.br` em portas `80`/`443` (bloqueia `localhost`, IPs privados e redirects maliciosos).
3. **Parser de Boletos (`boleto-parser.ts`):**
   - Suporta códigos de barras de **44 dígitos** e linhas digitáveis de **47 dígitos (Febraban bancário)** ou **48 dígitos (concessionárias iniciando com `8`)**.
   - Implementa a regra do **reset do fator de vencimento da Febraban de 22/02/2025** (`fator 1000 = 2025-02-22`).
   - No Mobile (`boleto.tsx`), vincula automaticamente boletos de concessionária com contas `AWAITING_AMOUNT` do mês e libera parcelamento (`1x–12x` + customizável) apenas para boletos bancários.
4. **Lista de Compras Offline-First + Peso/Unidades + Melhor Mercado + Comparador:**
   - Suporta quantidades decimais e unidades (`un`, `kg`, `g`, `L`, `ml`) com conversão automática (`g <-> kg`, `ml <-> L`) em `unit-converter.ts` para estimativa do carrinho e otimizador de mercado.
   - Inclui o comparador **"Qual compensa mais?"** (`compareProductValue`, `ValueComparatorPanel.tsx` na Web e `ValueComparatorModal.tsx` no Mobile) nos modos *Preço por kg/L* e *Preço da embalagem*.
   - No Mobile (`shopping-offline.ts`), todas as operações funcionam offline via `AsyncStorage` + fila local com mapeamento de `tempId -> realId` ao reconectar.
   - `computeBestStoreForShoppingList` (`shopping-optimizer.service.ts`) calcula o provável melhor mercado e economia estimada quando há histórico de preços em **2 ou mais mercados**.
5. **Segurança da API:**
   - **SQL Injection:** 100% Prisma ORM parametrizado (zero raw SQL).
   - **Rate Limiting:** `@fastify/rate-limit` global (`120 req/min`) e `15 req/min` nas rotas `/auth/*`.
   - **JWT em Produção:** `env.ts` impede subir em `production` com o `JWT_SECRET` padrão de desenvolvimento.
   - **Multi-tenancy / IDOR:** `requireHousehold` em todas as rotas protegidas + validação de pertencimento de `categoryId` em `POST` e `PATCH /expenses/:id`.

---

## 5. Produção, CI/CD & Releases

- **Repositório GitHub:** `https://github.com/Lucas-Baumann/Hestia` (branch `main`, commits semânticos).
- **Dashboard Web (Vercel):** `https://hestia-coral.vercel.app/` (Root Directory `apps/web`, `VITE_API_URL` apontando para o Render).
- **API REST (Render — Docker):** `https://hestia-api-mbgp.onrender.com` (Swagger em `/docs`, keep-alive via UptimeRobot em `/health` a cada 5 min).
- **Banco de Produção:** Neon PostgreSQL (`sa-east-1`, São Paulo) — migrations aplicadas automaticamente no boot do container (`prisma migrate deploy`).
- **E-mails Transacionais (OTP):** Resend API (`RESEND_API_KEY` e `EMAIL_FROM` configurados no Render; em dev sem chave, o código é impresso no console).
- **Releases Android (GitHub Actions `ubuntu-latest`):**
  - `v1.0.0` (`hestia-v1.0.0.apk`): APK **Oficial** (`EXPO_PUBLIC_DEMO_ONLY=false`, login real + OTP).
  - `v1.0.0-demo` (`hestia-demo.apk`): APK **Demo** (`EXPO_PUBLIC_DEMO_ONLY=true`, abre direto logado com dados fictícios).

---

## 6. Comandos & Notas Técnicas para Novos Chats

```bash
# Dentro de Olimpo/Hestia:
npm install
npm run db:up                                    # Sobe PostgreSQL 16 local (Docker)
npm run db:generate && npm run db:migrate        # Prisma Client + migrations
npm run build --workspace=@hestia/shared         # Sempre rodar após alterar packages/shared
npm run typecheck                                # Verifica todos os 4 workspaces
npm run build                                    # Build shared + api + web
npm test                                         # 30 testes Vitest (20 api + 10 shared)
```

### Armadilhas Conhecidas (Evitar Perder Tempo)
- **Build Android no Windows:** o CMake/Ninja do Android SDK bate no limite de 260 caracteres do Windows com React Native 0.88. **Sempre** gere APKs usando os workflows do GitHub Actions (`build-official-apk.yml` / `build-demo-apk.yml` em Linux).
- **Expo SDK 58:** não habilitar `"experiments": { "typedRoutes": true }` no `app.json` (causa crash no `expo-router`).
- **Fastify `DELETE` sem body:** no cliente mobile/web, só enviar header `Content-Type: application/json` quando `init.body !== undefined`.
- **Recharts v3 + React 19:** `apps/web` usa Recharts v3 por compatibilidade de tipos JSX com React 19.
- **Dispositivos ADB:** nunca interagir com tablets USB conectados sem permissão explícita; sempre mirar o aparelho do usuário via `-s <IP>:<PORTA>`.
