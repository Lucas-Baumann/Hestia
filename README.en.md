<div align="center">
  <img src="./assets/brand/hestia-mark-crimson.svg" alt="Hestia Logo" width="84" />
  <h1>Hestia</h1>
  <p>
    <strong>Shared household finance, Brazilian NFC-e receipt parsing, boleto barcode scanner, offline-first shopping list, and grocery price intelligence for couples and families.</strong>
  </p>

  <p>
    <a href="https://hestia-coral.vercel.app/"><strong>Live Demo (Web)</strong></a> ·
    <a href="https://github.com/Lucas-Baumann/Hestia/releases/download/v1.0.0/hestia-v1.0.0.apk"><strong>Official Android APK</strong></a> ·
    <a href="https://github.com/Lucas-Baumann/Hestia/releases/download/v1.0.0-demo/hestia-demo.apk"><strong>Demo APK (No Login)</strong></a> ·
    <a href="https://hestia-api-mbgp.onrender.com/docs"><strong>Swagger / OpenAPI</strong></a> ·
    <a href="./docs/deploy.md"><strong>Deploy Guide</strong></a>
  </p>

  <p>
    <a href="./README.md">🇧🇷 Ler em Português (PT-BR)</a> · 🇺🇸 <strong>English (EN)</strong>
  </p>
</div>

---

## Overview

**Hestia** (*named after the Greek goddess of hearth and home*) is a **Fullstack + Mobile** ecosystem (REST API + Mobile App + Web Dashboard) built for couples and families to centralize:

1. **Shared household bills:** recurring **fixed** bills (Rent, Internet) and **variable** bills (Water, Electricity — auto-generated monthly as *Awaiting amount*, never retroactively applied to past months), one-off expenses with creator/payer attribution, and **local due-date notifications** on mobile.
2. **NFC-e Receipt Scanner + Brazilian Boleto Scanner:**
   - Multi-state **NFC-e QR Code** parsing (with an **assisted WebView** for SEFAZ portals requiring CAPTCHA verification, such as MG) plus manual entry.
   - **Boleto Barcode / Digitable Line Scanner** (47/48 digits): identifies bank or utility segment (Water, Electricity, Telecom, Municipal Tax), automatically matches open variable bills, and supports **installment scheduling (1x–12x + custom)** for bank boletos.
3. **Offline-First Shared Shopping List:** household members add and check off items simultaneously (5s live sync) with **automatic cart cost estimation** from historical receipt prices and **100% offline support** inside supermarkets (local operation queue synced automatically on reconnect).
4. **Price Intelligence & Household Inflation:** automatic normalization of truncated POS receipt item names (e.g., `CAFE PILAO TRAD 500G` → `Cafe Pilao 500g`), percentage variation (`▲` / `▼`), historical lowest price, **cheapest store comparison**, and a **Household Inflation** index across recurring groceries.
5. **Security & Authentication:** strong password rules + 6-digit OTP email verification, OTP password reset (*Forgot Password*), House Settings (rename household, view members, create/delete custom categories), Rate Limiting (`@fastify/rate-limit`), and strict `*.gov.br` SSRF protection on NFC-e fetches.

> **Explicit scope decision:** Hestia intentionally avoids debt splitting (*"who owes whom"*) and raw fiscal clutter in the UI — focusing purely on clarity and shared household organization.

---

## Downloads & Live Access

- **Web Dashboard (with 1-click Interactive Demo Mode):** https://hestia-coral.vercel.app/
- **Official Android APK (`v1.0.0` — real accounts, login + OTP email verification):** [Download `hestia-v1.0.0.apk`](https://github.com/Lucas-Baumann/Hestia/releases/download/v1.0.0/hestia-v1.0.0.apk)
- **Demo Android APK (`v1.0.0-demo` — boots directly in Demo Mode, no login required):** [Download `hestia-demo.apk`](https://github.com/Lucas-Baumann/Hestia/releases/download/v1.0.0-demo/hestia-demo.apk)
- **REST API / OpenAPI Swagger Docs:** https://hestia-api-mbgp.onrender.com/docs

---

## Screenshots (Web + Mobile)

### Web Dashboard (`apps/web`)

<p align="center">
  <img src="./docs/screenshots/web-overview.png" alt="Hestia Web — Overview" width="100%" /><br/>
  <sub><strong>Overview</strong> — Monthly KPIs, Month/Year calendar picker, clickable 6-month bar chart, and category breakdown</sub>
</p>

<table>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/web-prices.png" alt="Hestia Web — Prices & Household Inflation" width="100%" /><br/>
      <sub><strong>Prices & Household Inflation</strong> — Recurring basket index, unit price chart, and store comparison</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/web-shopping.png" alt="Hestia Web — Shared Shopping List" width="100%" /><br/>
      <sub><strong>Shared Shopping List</strong> — Automatic cart estimate and live synced checklist</sub>
    </td>
  </tr>
</table>

### Mobile App (`apps/mobile` — Android / iOS / Tablet)

<table>
  <tr>
    <td align="center" width="25%">
      <img src="./docs/screenshots/mobile-dashboard.png" alt="Hestia Mobile — Home" width="210" /><br/>
      <sub><strong>Home</strong> — Summary, NFC-e & Boleto</sub>
    </td>
    <td align="center" width="25%">
      <img src="./docs/screenshots/mobile-bills.png" alt="Hestia Mobile — Bills & Expenses" width="210" /><br/>
      <sub><strong>Bills</strong> — Fixed/variable & alerts</sub>
    </td>
    <td align="center" width="25%">
      <img src="./docs/screenshots/mobile-shopping.png" alt="Hestia Mobile — Shopping List" width="210" /><br/>
      <sub><strong>Offline List</strong> — Shared cart estimate</sub>
    </td>
    <td align="center" width="25%">
      <img src="./docs/screenshots/mobile-prices.png" alt="Hestia Mobile — Prices & Markets" width="210" /><br/>
      <sub><strong>Prices</strong> — Household Inflation & stores</sub>
    </td>
  </tr>
</table>

---

## System Architecture

```mermaid
flowchart LR
    Mobile["apps/mobile<br/>React Native + Expo SDK 58<br/>Offline Shopping + NFC-e + Boletos"] -->|REST + JWT| API
    Web["apps/web<br/>React 19 + Vite + Tailwind v4<br/>Recharts v3 + Demo Mode"] -->|REST + JWT| API
    Shared["packages/shared<br/>Zod Schemas + Normalizers<br/>Boleto Parser + Design Tokens"] -.-> Mobile
    Shared -.-> Web
    Shared -.-> API
    API["apps/api<br/>Node.js 22 + Fastify 5 + TypeScript<br/>Rate Limit + OTP Mailer + NFC-e"] --> Prisma["Prisma ORM"]
    Prisma --> DB[("PostgreSQL 16<br/>Local Docker / Neon Cloud")]
    API -.-> SEFAZ["SEFAZ Portals (*.gov.br)<br/>SP, MG, HTML Fallback"]
    API -.-> Resend["Resend API<br/>OTP Email & Password Reset"]
```

### ADR — Why a Custom Fastify API instead of BaaS?

1. **Multi-state NFC-e parsing:** secure (`*.gov.br` SSRF-protected) scraping/parsing across Brazilian SEFAZ portals (`Adapter/Strategy` pattern), `iframe`/`meta-refresh` handling, `ISO-8859-1` decoding, CAPTCHA detection (`NFCE_CAPTCHA_REQUIRED`), and rendered HTML fallback (`POST /receipts/parse-html`).
2. **Centralized domain rules:** product & store normalization, price analytics and **Household Inflation**, idempotent non-retroactive monthly bill generation, cart estimation, and OTP email flows power both **Mobile** and **Web** from a single REST API.
3. **Engineering standards:** end-to-end TypeScript `strict`, Zod schema validation, Prisma relational modeling, 28 automated Vitest tests, multi-stage Docker production image, and GitHub Actions CI + automated APK releases.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Back-end (`apps/api`)** | Node.js 22, TypeScript `strict`, Fastify 5, `@fastify/rate-limit`, Prisma ORM, PostgreSQL 16, Zod, JWT, Cheerio, Resend API, Swagger (`/docs`), Vitest |
| **Mobile (`apps/mobile`)** | React Native, Expo SDK 58, Expo Router, `expo-camera`, `expo-notifications`, `expo-secure-store`, `AsyncStorage` (offline-first), `react-native-webview`, responsive phone & tablet layout |
| **Web (`apps/web`)** | React 19, Vite 6, TypeScript, Tailwind CSS v4, Recharts v3, Lucide Icons, Dark/Light Mode + Demo Mode |
| **Shared (`packages/shared`)** | Zod Schemas, `normalizeProductName`, `formatShortStoreName`, `parseBrazilianBoleto`, Design Tokens |
| **Infra & Quality** | Docker Compose, multi-stage Dockerfile, GitHub Actions (CI + Demo & Official APK builds), Neon (Postgres), Render (API), Vercel (Web) |

---

## Monorepo Structure

```text
Hestia/
├── .github/workflows/         # CI (typecheck/build/test) + Demo & Official APK builds
├── apps/
│   ├── api/                   # Fastify API + Prisma + NFC-e Parser + Vitest
│   ├── mobile/                # Expo Router Mobile App (Android/iOS + Tablet)
│   └── web/                   # React + Vite + Recharts Web Dashboard + Demo Mode
├── packages/
│   └── shared/                # Shared Zod schemas, normalizers, boleto parser, and tokens
├── assets/brand/              # Official Hestia brand SVGs
├── docs/                      # Brand guidelines, deploy guide, and screenshots
├── docker-compose.yml         # Local PostgreSQL 16
└── render.yaml                # API cloud deployment blueprint
```

---

## Quick Start (Docker + npm workspaces)

**Prerequisites:** Node.js `>= 20`, Docker Desktop.

```bash
# 1. Install monorepo dependencies
npm install

# 2. Start local PostgreSQL
npm run db:up

# 3. Generate Prisma Client and run migrations
npm run db:generate
npm run db:migrate

# 4. Run API (http://localhost:3333 · Swagger at /docs)
npm run dev:api

# 5. Run Web Dashboard (http://localhost:5173)
npm run dev:web

# 6. Run Mobile App (Expo Go)
npm run dev:mobile
```

**Quality checks:**
```bash
npm run typecheck
npm run build
npm test
```

---

## Roadmap

- [x] **Phase 1:** Monorepo, Fastify + Prisma + PostgreSQL API, Auth/Household, Fixed & variable bills, Multi-state NFC-e parser, Price & Store Analytics, and Vitest test suite.
- [x] **Phase 2:** Mobile MVP (Expo SDK 58, NFC-e Scanner + assisted SEFAZ WebView, Manual entry, Dark/Light Mode, Tablet/Landscape layout, official App Icon & Splash).
- [x] **Phase 3:** Analytical Web Dashboard with Recharts v3, Month/Year calendar picker, interactive 6-month chart, Demo Mode, and full cloud deployment (Neon + Render + Vercel).
- [x] **Phase 4:** 6-digit OTP email verification & password reset, Brazilian Boleto Scanner (variable bill matching & installments), Offline-first Shared Shopping List, *Household Inflation* index, Local due-date notifications, House Settings & Categories, and Security hardening.
