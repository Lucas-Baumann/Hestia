import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';

describe('Hestia API bootstrap', () => {
  const app = buildApp();

  beforeAll(async () => {
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('responds ok on GET /health', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/health',
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe('ok');
    expect(body.service).toBe('hestia-api');
  });

  it('exposes OpenAPI spec at GET /docs/json with core routes', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/docs/json',
    });

    expect(res.statusCode).toBe(200);
    const spec = res.json();
    expect(spec.info.title).toBe('Hestia API');
    expect(spec.paths).toHaveProperty('/auth/login');
    expect(spec.paths).toHaveProperty('/auth/verify-email');
    expect(spec.paths).toHaveProperty('/auth/resend-verification');
    expect(spec.paths).toHaveProperty('/households');
    expect(spec.paths).toHaveProperty('/recurring-bills/generate');
    expect(spec.paths).toHaveProperty('/receipts/parse-nfce');
    expect(spec.paths).toHaveProperty('/products/prices');
    expect(spec.paths).toHaveProperty('/products/inflation');
    expect(spec.paths).toHaveProperty('/shopping-list');
  });
});
