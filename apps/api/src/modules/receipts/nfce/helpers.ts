export function parseBrazilianNumber(raw: string): number {
  const cleaned = raw
    .replace(/R\$/gi, '')
    .replace(/[^0-9.,-]/g, '')
    .trim();

  if (!cleaned) return 0;

  // Brazilian format: 1.234,56 -> 1234.56
  if (cleaned.includes(',')) {
    const normalized = cleaned.replace(/\./g, '').replace(',', '.');
    const parsed = Number.parseFloat(normalized);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function extractCnpj(text: string): string | null {
  const formatted = text.match(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/);
  if (formatted?.[0]) return formatted[0];

  const rawMatch = text.match(/CNPJ[:\s]*(\d{14})/i);
  if (rawMatch?.[1]) {
    const digits = rawMatch[1];
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12, 14)}`;
  }

  return null;
}

export function extractBrazilianDate(text: string): string {
  const match = text.match(
    /\b(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?\b/,
  );

  if (match && match[1] && match[2] && match[3]) {
    const day = Number(match[1]);
    const month = Number(match[2]) - 1;
    const year = Number(match[3]);
    const hour = match[4] ? Number(match[4]) : 12;
    const minute = match[5] ? Number(match[5]) : 0;
    const second = match[6] ? Number(match[6]) : 0;

    const date = new Date(Date.UTC(year, month, day, hour, minute, second));
    if (!Number.isNaN(date.getTime())) {
      return date.toISOString();
    }
  }

  return new Date().toISOString();
}

const HOST_UF_PATTERNS: Array<[RegExp, string]> = [
  [/fazenda\.sp\.gov\.br/i, 'SP'],
  [/fazenda\.mg\.gov\.br/i, 'MG'],
  [/fazenda\.rj\.gov\.br/i, 'RJ'],
  [/sef\.sc\.gov\.br|sat\.sef\.sc\.gov\.br/i, 'SC'],
  [/fazenda\.pr\.gov\.br/i, 'PR'],
  [/sefaz\.rs\.gov\.br|svrs\.rs\.gov\.br/i, 'RS'],
  [/sefaz\.ba\.gov\.br/i, 'BA'],
  [/sefaz\.pe\.gov\.br/i, 'PE'],
  [/sefaz\.ce\.gov\.br/i, 'CE'],
  [/sefaz\.go\.gov\.br/i, 'GO'],
  [/fazenda\.df\.gov\.br/i, 'DF'],
];

export function detectUfFromUrl(url: string): string {
  for (const [pattern, uf] of HOST_UF_PATTERNS) {
    if (pattern.test(url)) return uf;
  }
  return 'BR';
}

export function cleanWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}
