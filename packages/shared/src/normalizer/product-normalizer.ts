export interface NormalizedProductResult {
  canonicalName: string;
  normalizedKey: string;
  unit: string | null;
}

const ABBREVIATION_MAP: Record<string, string> = {
  caf: 'cafe',
  achoc: 'achocolatado',
  acuc: 'acucar',
  acucar: 'acucar',
  alg: 'algodao',
  amac: 'amaciante',
  arr: 'arroz',
  azeit: 'azeite',
  bisc: 'biscoito',
  bol: 'bolacha',
  caps: 'capsula',
  choc: 'chocolate',
  comp: 'comprimido',
  cond: 'condicionador',
  cr: 'creme',
  crem: 'creme',
  desod: 'desodorante',
  det: 'detergente',
  desinf: 'desinfetante',
  esc: 'escova',
  extr: 'extrato',
  far: 'farinha',
  feij: 'feijao',
  ferm: 'fermento',
  filt: 'filtro',
  frang: 'frango',
  hig: 'higienico',
  iog: 'iogurte',
  lav: 'lava',
  leit: 'leite',
  limp: 'limpador',
  mac: 'macarrao',
  mant: 'manteiga',
  marg: 'margarina',
  molh: 'molho',
  ol: 'oleo',
  pap: 'papel',
  pres: 'presunto',
  prot: 'protetor',
  queij: 'queijo',
  refr: 'refrigerante',
  refrig: 'refrigerante',
  sab: 'sabonete',
  shamp: 'shampoo',
  suc: 'suco',
  tom: 'tomate',
  vin: 'vinagre',
};

const NOISE_TOKENS = new Set([
  'trad',
  'tradicional',
  'vac',
  'vacuo',
  'tp',
  'pct',
  'pacote',
  'emb',
  'embalagem',
  'cx',
  'caixa',
  'fd',
  'fardo',
  'pt',
  'pote',
  'vd',
  'vidro',
  'lt',
  'lata',
  'pet',
  'sc',
  'saco',
  'c/',
  's/',
  'com',
  'sem',
  'tipo',
  'orig',
  'original',
  'especial',
  'esp',
  'un',
  'und',
  'unid',
]);

const UNIT_REGEX = /\b(\d+(?:[.,]\d+)?)\s*(kg|g|gr|mg|ml|m|l|lt|un|und|pcs|pc)\b/i;

function stripAccents(input: string): string {
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function normalizeUnitSuffix(rawUnit: string, amountStr: string): string {
  const lower = rawUnit.toLowerCase();
  if (lower === 'gr') return 'g';
  if (lower === 'lt') return 'l';
  if (lower === 'und' || lower === 'pc' || lower === 'pcs') return 'un';
  // Truncated "ml" on POS receipts (e.g. "660m", "350m", "600m") -> "ml"
  if (lower === 'm') {
    const num = Number.parseFloat(amountStr.replace(',', '.'));
    return Number.isFinite(num) && num >= 50 ? 'ml' : 'm';
  }
  return lower;
}

function formatUnitDisplay(amount: string, unit: string): string {
  const normalizedAmount = amount.replace(',', '.');
  const displayUnit = unit === 'l' ? 'L' : unit;
  return `${normalizedAmount}${displayUnit}`;
}

function toTitleCase(words: string[]): string {
  return words
    .map((word) => {
      if (/^\d/.test(word)) return word;
      if (word.length <= 2) return word.toLowerCase();
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

/**
 * Normalizes noisy NFC-e product descriptions into a clean canonical name
 * and a deterministic lookup key (e.g. "CAFE PILAO TRAD 500G" -> "Cafe Pilao 500g" / "cafe pilao 500g").
 */
export function normalizeProductName(rawName: string): NormalizedProductResult {
  const cleaned = stripAccents(rawName)
    .toLowerCase()
    .replace(/[^a-z0-9.,/\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    return {
      canonicalName: 'Produto sem nome',
      normalizedKey: 'produto-sem-nome',
      unit: null,
    };
  }

  let extractedMeasureDisplay: string | null = null;
  let extractedUnit: string | null = null;

  const measureMatch = cleaned.match(UNIT_REGEX);
  let withoutMeasure = cleaned;
  if (measureMatch && measureMatch[1] && measureMatch[2]) {
    const amount = measureMatch[1];
    const unit = normalizeUnitSuffix(measureMatch[2], amount);
    extractedUnit = unit;
    extractedMeasureDisplay = formatUnitDisplay(amount, unit);
    withoutMeasure = cleaned.replace(measureMatch[0], ' ');
  }

  const rawTokens = withoutMeasure
    .split(/\s+/)
    .map((t) => t.replace(/^[.,/]+|[.,/]+$/g, ''))
    .filter(Boolean);

  const meaningfulTokens: string[] = [];
  for (const token of rawTokens) {
    if (NOISE_TOKENS.has(token)) continue;
    const expanded = ABBREVIATION_MAP[token] ?? token;
    if (NOISE_TOKENS.has(expanded)) continue;
    meaningfulTokens.push(expanded);
  }

  // Strip dangling single-letter truncated fragment at the end (e.g. "CHOC ALPINO A" -> "Chocolate Alpino")
  while (
    meaningfulTokens.length > 1 &&
    /^[a-z]$/.test(meaningfulTokens[meaningfulTokens.length - 1] ?? '')
  ) {
    meaningfulTokens.pop();
  }

  const baseTokens = meaningfulTokens.length > 0 ? meaningfulTokens : rawTokens;
  const canonicalParts = [toTitleCase(baseTokens)];
  if (extractedMeasureDisplay) {
    canonicalParts.push(extractedMeasureDisplay);
  }

  const canonicalName = canonicalParts.join(' ').trim();
  const normalizedKey = stripAccents(canonicalName)
    .toLowerCase()
    .replace(/[^a-z0-9\s.]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    canonicalName,
    normalizedKey,
    unit: extractedUnit,
  };
}
