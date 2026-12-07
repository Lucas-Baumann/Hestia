export const SHOPPING_UNITS = ['un', 'kg', 'g', 'L', 'ml'] as const;
export type ShoppingUnit = (typeof SHOPPING_UNITS)[number];

export type MeasureDimension = 'unit' | 'weight' | 'volume';

export type ComparisonPriceMode = 'package' | 'per_base_unit';

export interface ProductComparisonOptionInput {
  quantity: number;
  unit: ShoppingUnit;
  price: number;
  priceMode: ComparisonPriceMode;
}

export interface ProductComparisonOptionResult {
  quantity: number;
  unit: ShoppingUnit;
  quantityInBase: number;
  baseUnitLabel: string;
  totalPrice: number;
  unitPricePerBase: number;
}

export interface ProductValueComparisonResult {
  compatible: boolean;
  reason?: string;
  baseUnitLabel: string;
  optionA: ProductComparisonOptionResult | null;
  optionB: ProductComparisonOptionResult | null;
  winner: 'A' | 'B' | 'TIE' | null;
  savingsPerBase: number;
  savingsPercent: number;
}

export function normalizeMeasureUnit(unit?: string | null): ShoppingUnit | null {
  if (!unit) return null;
  const clean = unit.trim().toLowerCase();
  if (!clean) return null;

  if (clean === 'kg' || clean === 'quilo' || clean === 'kilo') return 'kg';
  if (clean === 'g' || clean === 'gr' || clean === 'grama' || clean === 'gramas') return 'g';
  if (clean === 'l' || clean === 'lt' || clean === 'litro' || clean === 'litros') return 'L';
  if (clean === 'ml') return 'ml';
  if (
    clean === 'un' ||
    clean === 'und' ||
    clean === 'u' ||
    clean === 'pc' ||
    clean === 'pç' ||
    clean === 'pct' ||
    clean === 'cx' ||
    clean === 'fd'
  ) {
    return 'un';
  }
  return null;
}

export function getMeasureDimension(unit?: string | null): MeasureDimension | null {
  const normalized = normalizeMeasureUnit(unit);
  if (!normalized) return null;
  if (normalized === 'kg' || normalized === 'g') return 'weight';
  if (normalized === 'L' || normalized === 'ml') return 'volume';
  return 'unit';
}

export function toBaseQuantity(quantity: number, unit: ShoppingUnit): {
  quantityInBase: number;
  baseUnitLabel: string;
  dimension: MeasureDimension;
} {
  if (unit === 'kg') return { quantityInBase: quantity, baseUnitLabel: 'kg', dimension: 'weight' };
  if (unit === 'g') return { quantityInBase: quantity / 1000, baseUnitLabel: 'kg', dimension: 'weight' };
  if (unit === 'L') return { quantityInBase: quantity, baseUnitLabel: 'L', dimension: 'volume' };
  if (unit === 'ml') return { quantityInBase: quantity / 1000, baseUnitLabel: 'L', dimension: 'volume' };
  return { quantityInBase: quantity, baseUnitLabel: 'un', dimension: 'unit' };
}

/**
 * Converts a quantity from one unit to another when both belong to the same
 * physical dimension (g <-> kg, ml <-> L). Otherwise returns the original quantity.
 */
export function convertQuantityBetweenUnits(
  quantity: number,
  fromUnit?: string | null,
  toUnit?: string | null,
): number {
  const from = normalizeMeasureUnit(fromUnit);
  const to = normalizeMeasureUnit(toUnit);
  if (!from || !to || from === to) return quantity;

  const fromDim = getMeasureDimension(from);
  const toDim = getMeasureDimension(to);
  if (!fromDim || fromDim !== toDim) return quantity;

  if (from === 'g' && to === 'kg') return quantity / 1000;
  if (from === 'kg' && to === 'g') return quantity * 1000;
  if (from === 'ml' && to === 'L') return quantity / 1000;
  if (from === 'L' && to === 'ml') return quantity * 1000;

  return quantity;
}

/**
 * Computes estimated subtotal for a shopping item taking unit conversion into account
 * when itemUnit and priceUnit belong to the same weight/volume family.
 */
export function computeShoppingItemSubtotal(
  quantity: number,
  itemUnit: string | null | undefined,
  unitPrice: number | null | undefined,
  priceUnit?: string | null,
): number | null {
  if (unitPrice === null || unitPrice === undefined) return null;
  const effectiveQty = convertQuantityBetweenUnits(quantity, itemUnit, priceUnit ?? itemUnit);
  return Number((effectiveQty * unitPrice).toFixed(2));
}

function evaluateOption(input: ProductComparisonOptionInput): ProductComparisonOptionResult & {
  dimension: MeasureDimension;
} {
  const { quantityInBase, baseUnitLabel, dimension } = toBaseQuantity(input.quantity, input.unit);
  if (input.priceMode === 'per_base_unit') {
    const unitPricePerBase = Number(input.price.toFixed(2));
    const totalPrice = Number((input.price * quantityInBase).toFixed(2));
    return {
      quantity: input.quantity,
      unit: input.unit,
      quantityInBase,
      baseUnitLabel,
      totalPrice,
      unitPricePerBase,
      dimension,
    };
  }

  const totalPrice = Number(input.price.toFixed(2));
  const unitPricePerBase = Number((input.price / quantityInBase).toFixed(2));
  return {
    quantity: input.quantity,
    unit: input.unit,
    quantityInBase,
    baseUnitLabel,
    totalPrice,
    unitPricePerBase,
    dimension,
  };
}

/**
 * Compares two supermarket options (weight/volume/unit) and determines which
 * gives a lower price per kg, L, or unit, supporting both package prices and per-kg/L prices.
 */
export function compareProductValue(
  a: ProductComparisonOptionInput,
  b: ProductComparisonOptionInput,
): ProductValueComparisonResult {
  if (a.quantity <= 0 || b.quantity <= 0 || a.price <= 0 || b.price <= 0) {
    return {
      compatible: false,
      reason: 'Informe quantidade e preço maiores que zero nas duas opções.',
      baseUnitLabel: 'kg',
      optionA: null,
      optionB: null,
      winner: null,
      savingsPerBase: 0,
      savingsPercent: 0,
    };
  }

  const evalA = evaluateOption(a);
  const evalB = evaluateOption(b);

  if (evalA.dimension !== evalB.dimension) {
    return {
      compatible: false,
      reason: 'Use unidades compatíveis: peso com peso (g/kg), volume com volume (ml/L) ou unidade com unidade.',
      baseUnitLabel: evalA.baseUnitLabel,
      optionA: null,
      optionB: null,
      winner: null,
      savingsPerBase: 0,
      savingsPercent: 0,
    };
  }

  // Compare with unrounded precision so small unit differences aren't masked
  const rawPerBaseA =
    a.priceMode === 'per_base_unit' ? a.price : a.price / evalA.quantityInBase;
  const rawPerBaseB =
    b.priceMode === 'per_base_unit' ? b.price : b.price / evalB.quantityInBase;

  const diff = Math.abs(rawPerBaseA - rawPerBaseB);
  const maxRate = Math.max(rawPerBaseA, rawPerBaseB);
  const winner: 'A' | 'B' | 'TIE' =
    diff < 0.005 ? 'TIE' : rawPerBaseA < rawPerBaseB ? 'A' : 'B';

  const savingsPerBase = Number(diff.toFixed(2));
  const savingsPercent = maxRate > 0 ? Number(((diff / maxRate) * 100).toFixed(1)) : 0;

  const { dimension: _dimA, ...optionA } = evalA;
  const { dimension: _dimB, ...optionB } = evalB;

  return {
    compatible: true,
    baseUnitLabel: evalA.baseUnitLabel,
    optionA,
    optionB,
    winner,
    savingsPerBase,
    savingsPercent,
  };
}
