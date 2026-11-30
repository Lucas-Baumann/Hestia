import { describe, expect, it } from 'vitest';
import { formatShortStoreName, suggestCategoryNameForStore } from './store-normalizer.js';

describe('store-normalizer', () => {
  it('strips Supermercado and legal suffixes into a clean short name', () => {
    expect(formatShortStoreName('SUPERMERCADO EPA PLUS COMERCIO DE ALIMENTOS LTDA')).toBe('Epa Plus');
    expect(formatShortStoreName('SUPERMERCADOS BH COMERCIO DE ALIMENTOS S/A')).toBe('BH');
    expect(formatShortStoreName('HIPERMERCADO CARREFOUR FILIAL 12')).toBe('Carrefour');
  });

  it('suggests Farmácia for drugstores and Mercado for supermarkets', () => {
    expect(suggestCategoryNameForStore('DROGARIA ARAUJO S/A')).toBe('Farmácia');
    expect(suggestCategoryNameForStore('SUPERMERCADO VERDEMAR LTDA')).toBe('Mercado');
    expect(suggestCategoryNameForStore('AUTO POSTO SHELL LTDA')).toBe('Transporte');
  });
});
