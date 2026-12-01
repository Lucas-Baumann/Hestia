# Guia de Deploy em Produção — Hestia

Arquitetura gratuita recomendada para acessar o **Hestia** de qualquer lugar (Web + Mobile em 4G/5G/Wi-Fi):

- **Banco de Dados (PostgreSQL):** [Neon](https://neon.tech) (Free Tier)
- **API (`apps/api`):** [Render](https://render.com) (Docker Web Service, Free Tier)
- **Dashboard Web (`apps/web`):** [Vercel](https://vercel.com) (Hobby Free Tier)
- **Keep-Alive (evitar cold start de ~25s):** [UptimeRobot](https://uptimerobot.com) ou [cron-job.org](https://cron-job.org)

---

## 1. Banco PostgreSQL no Neon

1. Crie uma conta em https://neon.tech e clique em **New Project** (`hestia`).
2. Copie a connection string (`postgresql://...?sslmode=require`).
3. Essa URL será usada na variável `DATABASE_URL` da API.

---

## 2. API Fastify no Render

1. Acesse https://render.com → **New** → **Blueprint** (ou **Web Service**) conectado ao repositório `Lucas-Baumann/Hestia`.
2. O Render detecta automaticamente o arquivo [`render.yaml`](../render.yaml) e o [`apps/api/Dockerfile`](../apps/api/Dockerfile).
3. Configure as variáveis de ambiente:
   - `DATABASE_URL`: connection string copiada do Neon.
   - `JWT_SECRET`: gerado automaticamente pelo `render.yaml` (ou defina uma chave forte de 32+ caracteres).
   - `CORS_ORIGIN`: inicialmente `*` (depois restrinja para a URL final da Vercel, ex.: `https://hestia-web.vercel.app`).
4. No primeiro boot, o container executa `prisma migrate deploy` automaticamente e sobe a API.
5. Teste acessando `https://<sua-api>.onrender.com/health` e `/docs`.

### Evitando hibernação (Cold Start)
No **UptimeRobot** (gratuito):
- Crie um monitor HTTP(S) apontando para `https://<sua-api>.onrender.com/health` com intervalo de **10 minutos**.
- Isso mantém o serviço acordado dentro das 750h/mês gratuitas do Render.

---

## 3. Dashboard Web na Vercel

1. Acesse https://vercel.com → **Add New Project** → importe `Lucas-Baumann/Hestia`.
2. Configure:
   - **Root Directory:** deixe na raiz do monorepo (ou configure conforme abaixo):
   - **Build Command:** `npm run build --workspace=@hestia/shared && npm run build --workspace=@hestia/web`
   - **Output Directory:** `apps/web/dist`
   - **Install Command:** `npm ci`
3. Adicione a variável de ambiente:
   - `VITE_API_URL`: `https://<sua-api>.onrender.com`
4. Clique em **Deploy**. O **Modo Demo** funciona imediatamente mesmo sem login, e contas reais sincronizam com o Mobile!

---

## 4. Conectar o App Mobile à API na nuvem

Em `apps/mobile/.env`:
```env
EXPO_PUBLIC_API_URL=https://<sua-api>.onrender.com
```
Reinicie o Expo (`npm run dev:mobile`) ou gere o APK/AAB via EAS Build — o celular e o tablet passam a acessar seus dados de qualquer rede (4G/5G/Wi-Fi).
