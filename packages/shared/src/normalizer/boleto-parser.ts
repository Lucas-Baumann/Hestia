export type BoletoType = 'BANK' | 'UTILITY';

export interface ParsedBoleto {
  type: BoletoType;
  barcode: string;
  digitableLine: string;
  amount: number | null;
  dueDate: string | null; // YYYY-MM-DD
  issuerName: string;
  suggestedTitle: string;
  suggestedCategoryName: string;
  bankCode?: string;
  segmentCode?: string;
}

const BANK_NAMES: Record<string, string> = {
  '001': 'Banco do Brasil',
  '033': 'Santander',
  '041': 'Banrisul',
  '070': 'BRB',
  '077': 'Banco Inter',
  '104': 'Caixa Econômica',
  '197': 'Stone',
  '208': 'BTG Pactual',
  '212': 'Banco Original',
  '237': 'Bradesco',
  '260': 'Nubank',
  '290': 'PagBank',
  '323': 'Mercado Pago',
  '336': 'C6 Bank',
  '341': 'Itaú',
  '380': 'PicPay',
  '403': 'Cora',
  '422': 'Safra',
  '748': 'Sicredi',
  '756': 'Sicoob',
};

const UTILITY_SEGMENTS: Record<
  string,
  { issuerName: string; suggestedTitle: string; suggestedCategoryName: string }
> = {
  '1': {
    issuerName: 'Prefeitura / Tributos',
    suggestedTitle: 'Tributo / Prefeitura',
    suggestedCategoryName: 'Moradia',
  },
  '2': {
    issuerName: 'Saneamento (Água/Esgoto)',
    suggestedTitle: 'Conta de Água',
    suggestedCategoryName: 'Contas',
  },
  '3': {
    issuerName: 'Energia Elétrica e Gás',
    suggestedTitle: 'Energia Elétrica',
    suggestedCategoryName: 'Contas',
  },
  '4': {
    issuerName: 'Telecomunicações',
    suggestedTitle: 'Internet / Telefone',
    suggestedCategoryName: 'Contas',
  },
  '5': {
    issuerName: 'Órgãos Governamentais',
    suggestedTitle: 'Guia Governamental',
    suggestedCategoryName: 'Outros',
  },
  '6': {
    issuerName: 'Carnê / Serviços',
    suggestedTitle: 'Carnê / Boleto',
    suggestedCategoryName: 'Contas',
  },
  '7': {
    issuerName: 'Multa de Trânsito',
    suggestedTitle: 'Multa de Trânsito',
    suggestedCategoryName: 'Transporte',
  },
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;
// Febraban reset the due-date factor to 1000 on 2025-02-22
const FEBRABAN_RESET_BASE_UTC = Date.UTC(2025, 1, 22);

function decodeFebrabanDueDate(factor: number): string | null {
  if (!Number.isInteger(factor) || factor < 1000 || factor > 9999) {
    return null;
  }
  const timestamp = FEBRABAN_RESET_BASE_UTC + (factor - 1000) * MS_PER_DAY;
  return new Date(timestamp).toISOString().slice(0, 10);
}

function formatBankDigitableLine(digits: string): string {
  return `${digits.slice(0, 5)}.${digits.slice(5, 10)} ${digits.slice(10, 15)}.${digits.slice(15, 21)} ${digits.slice(21, 26)}.${digits.slice(26, 32)} ${digits.slice(32, 33)} ${digits.slice(33, 47)}`;
}

function formatUtilityDigitableLine(digits: string): string {
  return `${digits.slice(0, 11)}-${digits.slice(11, 12)} ${digits.slice(12, 23)}-${digits.slice(23, 24)} ${digits.slice(24, 35)}-${digits.slice(35, 36)} ${digits.slice(36, 47)}-${digits.slice(47, 48)}`;
}

function parseBankBarcode(barcode: string, originalLine?: string): ParsedBoleto {
  const bankCode = barcode.slice(0, 3);
  const factor = Number(barcode.slice(5, 9));
  const rawCents = Number(barcode.slice(9, 19));

  const amount = rawCents > 0 ? Number((rawCents / 100).toFixed(2)) : null;
  const dueDate = decodeFebrabanDueDate(factor);
  const bankName = BANK_NAMES[bankCode] ?? `Banco ${bankCode}`;

  return {
    type: 'BANK',
    barcode,
    digitableLine: originalLine ? formatBankDigitableLine(originalLine) : barcode,
    amount,
    dueDate,
    issuerName: bankName,
    suggestedTitle: `Boleto ${bankName}`,
    suggestedCategoryName: 'Contas',
    bankCode,
  };
}

function parseUtilityBarcode(barcode: string, originalLine?: string): ParsedBoleto {
  const segmentCode = barcode.slice(1, 2);
  const valueId = barcode.slice(2, 3);
  const rawCents = valueId === '6' || valueId === '8' ? Number(barcode.slice(4, 15)) : 0;

  const amount = rawCents > 0 ? Number((rawCents / 100).toFixed(2)) : null;
  const segment = UTILITY_SEGMENTS[segmentCode] ?? {
    issuerName: 'Concessionária / Arrecadação',
    suggestedTitle: 'Boleto de Conta',
    suggestedCategoryName: 'Contas',
  };

  return {
    type: 'UTILITY',
    barcode,
    digitableLine: originalLine ? formatUtilityDigitableLine(originalLine) : barcode,
    amount,
    dueDate: null,
    issuerName: segment.issuerName,
    suggestedTitle: segment.suggestedTitle,
    suggestedCategoryName: segment.suggestedCategoryName,
    segmentCode,
  };
}

/**
 * Decodes a Brazilian boleto from either a 44-digit barcode (camera ITF)
 * or a 47/48-digit digitable line (copy/paste from bank, PDF, or WhatsApp).
 * Returns null if the input is not a valid Brazilian boleto format.
 */
export function parseBrazilianBoleto(rawInput: string): ParsedBoleto | null {
  const digits = rawInput.replace(/\D/g, '');

  // Concessionária / Arrecadação (starts with 8)
  if (digits.startsWith('8')) {
    if (digits.length === 48) {
      const barcode =
        digits.slice(0, 11) +
        digits.slice(12, 23) +
        digits.slice(24, 35) +
        digits.slice(36, 47);
      return parseUtilityBarcode(barcode, digits);
    }
    if (digits.length === 44) {
      return parseUtilityBarcode(digits);
    }
    return null;
  }

  // Boleto Bancário (Febraban)
  if (digits.length === 47) {
    const bankAndCurrency = digits.slice(0, 4);
    const dvGeral = digits.slice(32, 33);
    const factorAndValue = digits.slice(33, 47);
    const freeField = digits.slice(4, 9) + digits.slice(10, 20) + digits.slice(21, 31);
    const barcode = `${bankAndCurrency}${dvGeral}${factorAndValue}${freeField}`;
    return parseBankBarcode(barcode, digits);
  }

  if (digits.length === 44) {
    return parseBankBarcode(digits);
  }

  return null;
}
