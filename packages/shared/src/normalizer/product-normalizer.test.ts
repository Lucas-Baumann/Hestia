import { describe, expect, it } from 'vitest';
import { normalizeProductName } from './product-normalizer.js';

describe('normalizeProductName', () => {
  it('maps noisy NFC-e variants of the same coffee to the same normalizedKey', () => {
    const a = normalizeProductName('CAFE PILAO TRAD 500G');
    const b = normalizeProductName('CAF PILAO 500G VAC');

    expect(a.normalizedKey).toBe('cafe pilao 500g');
    expect(b.normalizedKey).toBe('cafe pilao 500g');
    expect(a.canonicalName).toBe('Cafe Pilao 500g');
    expect(a.unit).toBe('g');
  });

  it('extracts liter and kilogram units cleanly', () => {
    const milk = normalizeProductName('LEIT INTEGRAL ITALAC TP 1LT');
    expect(milk.normalizedKey).toBe('leite integral italac 1l');
    expect(milk.canonicalName).toBe('Leite Integral Italac 1L');
    expect(milk.unit).toBe('l');

    const rice = normalizeProductName('ARR TIO JOAO TIPO 1 PCT 5KG');
    expect(rice.normalizedKey).toBe('arroz tio joao 1 5kg');
    expect(rice.unit).toBe('kg');
  });

  it('handles empty or symbol-only inputs safely', () => {
    const empty = normalizeProductName('   ---  ');
    expect(empty.canonicalName).toBe('Produto sem nome');
    expect(empty.normalizedKey).toBe('produto-sem-nome');
    expect(empty.unit).toBeNull();
  });
});
