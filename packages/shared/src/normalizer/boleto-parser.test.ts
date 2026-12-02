import { describe, expect, it } from 'vitest';
import { parseBrazilianBoleto } from './boleto-parser.js';

describe('parseBrazilianBoleto', () => {
  it('parses a 47-digit bank boleto digitable line with post-2025 Febraban due date and amount', () => {
    // Bank 341 (Itaú), currency 9, factor 1010 -> 2025-02-22 + 10 days = 2025-03-04, value R$ 189.90
    const line = '34191.09008 63571.277308 71444.640008 1 10100000018990';
    const parsed = parseBrazilianBoleto(line);

    expect(parsed).not.toBeNull();
    expect(parsed?.type).toBe('BANK');
    expect(parsed?.bankCode).toBe('341');
    expect(parsed?.issuerName).toBe('Itaú');
    expect(parsed?.amount).toBe(189.9);
    expect(parsed?.dueDate).toBe('2025-03-04');
    expect(parsed?.barcode).toHaveLength(44);
  });

  it('parses a 44-digit bank boleto barcode scanned by camera', () => {
    // Bank 260 (Nubank), currency 9, dv 1, factor 1650 -> 2025-02-22 + 650 days = 2026-12-04, value R$ 1250.00
    const barcode = '26091165000001250001234567890123456789012345';
    const parsed = parseBrazilianBoleto(barcode);

    expect(parsed).not.toBeNull();
    expect(parsed?.type).toBe('BANK');
    expect(parsed?.issuerName).toBe('Nubank');
    expect(parsed?.amount).toBe(1250);
    expect(parsed?.dueDate).toBe('2026-12-04');
  });

  it('parses a 48-digit utility boleto (electricity) and extracts exact amount and category', () => {
    // Starts with 8, segment 3 (Energia Elétrica), valueId 6 (Real efetivo), value = 00000024875 -> R$ 248.75
    const block1 = '83670000002' + '1';
    const block2 = '48750123456' + '2';
    const block3 = '78901234567' + '3';
    const block4 = '89012345678' + '4';
    const parsed = parseBrazilianBoleto(`${block1} ${block2} ${block3} ${block4}`);

    expect(parsed).not.toBeNull();
    expect(parsed?.type).toBe('UTILITY');
    expect(parsed?.segmentCode).toBe('3');
    expect(parsed?.issuerName).toBe('Energia Elétrica e Gás');
    expect(parsed?.suggestedTitle).toBe('Energia Elétrica');
    expect(parsed?.amount).toBe(248.75);
    expect(parsed?.dueDate).toBeNull();
  });

  it('returns null for invalid or non-boleto inputs', () => {
    expect(parseBrazilianBoleto('12345')).toBeNull();
    expect(parseBrazilianBoleto('https://nfce.fazenda.mg.gov.br/portalnfce')).toBeNull();
  });
});
