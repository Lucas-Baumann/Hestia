const STORE_STRIP_PATTERNS: RegExp[] = [
  /\b(supermercados?|hipermercados?|minimercados?|mini\s+mercados?|mercadinhos?|atacarejos?)\b/gi,
  /\b(comercio\s+de\s+alimentos|com\.?\s*de\s*alimentos|comercial|distribuidora|varejista|alimentos)\b/gi,
  /\b(ltda\.?|s\/a|s\.a\.?|s\s+a|eireli|me|epp|s\.s\.?)\b/gi,
  /\b(filial\s*\d*|loja\s*\d*|matriz)\b/gi,
];

function toTitleCase(text: string): string {
  const lowerWords = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em']);
  return text
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word, index) => {
      if (index > 0 && lowerWords.has(word)) return word;
      if (word.length === 2 && !lowerWords.has(word)) return word.toUpperCase();
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

/**
 * Shortens verbose fiscal store names (e.g. "SUPERMERCADO EPA PLUS COMERCIO DE ALIMENTOS LTDA" -> "Epa Plus")
 * so they fit cleanly in mobile cards and price comparisons.
 */
export function formatShortStoreName(rawName: string): string {
  const trimmed = rawName.trim();
  if (!trimmed) return 'Mercado';

  let cleaned = trimmed
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[-–—|/]+/g, ' ');

  for (const pattern of STORE_STRIP_PATTERNS) {
    cleaned = cleaned.replace(pattern, ' ');
  }

  cleaned = cleaned.replace(/\s+/g, ' ').trim();
  const candidate = cleaned.length >= 2 ? cleaned : trimmed;
  return toTitleCase(candidate);
}

/**
 * Suggests a category name based on the fiscal store name (e.g. Pharmacy vs Market).
 */
export function suggestCategoryNameForStore(storeName: string): string {
  const normalized = storeName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  if (/(farmac|drogar|droga\s*raia|drogasil|pacheco|panvel|ultrafarma|araujo|pague\s*menos)/i.test(normalized)) {
    return 'Farmácia';
  }
  if (/(padaria|panific|confeit)/i.test(normalized)) {
    return 'Mercado';
  }
  if (/(posto|combustiv|petrobras|ipiranga|shell)/i.test(normalized)) {
    return 'Transporte';
  }
  return 'Mercado';
}
