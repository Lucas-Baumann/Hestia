import { describe, expect, it } from 'vitest';
import {
  compareProductValue,
  computeShoppingItemSubtotal,
  convertQuantityBetweenUnits,
} from './unit-converter.js';

describe('unit-converter & product value comparator', () => {
  it('converts grams to kilograms and ml to liters when estimating shopping subtotal', () => {
    expect(convertQuantityBetweenUnits(300, 'g', 'KG')).toBeCloseTo(0.3);
    expect(convertQuantityBetweenUnits(2.4, 'kg', 'kg')).toBeCloseTo(2.4);
    expect(convertQuantityBetweenUnits(500, 'ml', 'L')).toBeCloseTo(0.5);
    // Incompatible dimensions keep original quantity
    expect(convertQuantityBetweenUnits(2, 'kg', 'UN')).toBe(2);

    // 300g of ham at R$ 40.00/kg = R$ 12.00
    expect(computeShoppingItemSubtotal(300, 'g', 40, 'KG')).toBe(12);
    // 2.4kg of sausage at R$ 24.90/kg = R$ 59.76
    expect(computeShoppingItemSubtotal(2.4, 'kg', 24.9, 'KG')).toBe(59.76);
  });

  it('compares per-kg prices (250g at R$40/kg vs 500g at R$45/kg)', () => {
    const res = compareProductValue(
      { quantity: 250, unit: 'g', price: 40, priceMode: 'per_base_unit' },
      { quantity: 500, unit: 'g', price: 45, priceMode: 'per_base_unit' },
    );

    expect(res.compatible).toBe(true);
    expect(res.winner).toBe('A');
    expect(res.optionA?.totalPrice).toBe(10);
    expect(res.optionB?.totalPrice).toBe(22.5);
    expect(res.savingsPerBase).toBe(5);
    expect(res.savingsPercent).toBe(11.1);
  });

  it('compares package prices across g and kg (250g for R$11.90 vs 1kg for R$42.00)', () => {
    const res = compareProductValue(
      { quantity: 250, unit: 'g', price: 11.9, priceMode: 'package' },
      { quantity: 1, unit: 'kg', price: 42, priceMode: 'package' },
    );

    expect(res.compatible).toBe(true);
    expect(res.winner).toBe('B');
    expect(res.optionA?.unitPricePerBase).toBe(47.6);
    expect(res.optionB?.unitPricePerBase).toBe(42);
    expect(res.savingsPerBase).toBe(5.6);
  });

  it('rejects incompatible dimensions (weight vs volume)', () => {
    const res = compareProductValue(
      { quantity: 300, unit: 'g', price: 10, priceMode: 'package' },
      { quantity: 1, unit: 'L', price: 8, priceMode: 'package' },
    );
    expect(res.compatible).toBe(false);
    expect(res.winner).toBeNull();
  });
});
