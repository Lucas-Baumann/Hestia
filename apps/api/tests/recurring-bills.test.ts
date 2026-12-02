import { describe, expect, it } from 'vitest';
import {
  buildMonthlyBillEntries,
  clampDueDateForMonth,
} from '../src/modules/recurring-bills/recurring-bills.service.js';

describe('recurring-bills.service', () => {
  it('clamps dueDay to the last valid day of shorter months', () => {
    const febNonLeap = clampDueDateForMonth('2026-02', 31);
    expect(febNonLeap.toISOString().slice(0, 10)).toBe('2026-02-28');

    const febLeap = clampDueDateForMonth('2024-02', 31);
    expect(febLeap.toISOString().slice(0, 10)).toBe('2024-02-29');

    const apr = clampDueDateForMonth('2026-04', 31);
    expect(apr.toISOString().slice(0, 10)).toBe('2026-04-30');
  });

  it('creates PENDING entries for fixed bills and AWAITING_AMOUNT for variable bills', () => {
    const entries = buildMonthlyBillEntries(
      [
        {
          id: 'bill-fixed',
          householdId: 'hh-1',
          categoryId: 'cat-housing',
          name: 'Aluguel',
          dueDay: 10,
          isVariableAmount: false,
          defaultAmount: 1850,
        },
        {
          id: 'bill-var',
          householdId: 'hh-1',
          categoryId: 'cat-utilities',
          name: 'Energia Elétrica',
          dueDay: 20,
          isVariableAmount: true,
          defaultAmount: null,
        },
      ],
      '2026-11',
    );

    expect(entries).toHaveLength(2);

    expect(entries[0]).toMatchObject({
      recurringBillId: 'bill-fixed',
      title: 'Aluguel',
      amount: 1850,
      status: 'PENDING',
      referenceMonth: '2026-11',
    });
    expect(entries[0]?.dueDate.toISOString().slice(0, 10)).toBe('2026-11-10');

    expect(entries[1]).toMatchObject({
      recurringBillId: 'bill-var',
      title: 'Energia Elétrica',
      amount: null,
      status: 'AWAITING_AMOUNT',
      referenceMonth: '2026-11',
    });
    expect(entries[1]?.dueDate.toISOString().slice(0, 10)).toBe('2026-11-20');
  });

  it('does not generate recurring bills retroactively for months earlier than createdAt', () => {
    const decemberBill = {
      id: 'bill-dec',
      householdId: 'hh-1',
      categoryId: 'cat-housing',
      name: 'Aluguel',
      dueDay: 10,
      isVariableAmount: false,
      defaultAmount: 1850,
      createdAt: new Date('2026-12-02T12:00:00.000Z'),
    };

    expect(buildMonthlyBillEntries([decemberBill], '2026-11')).toHaveLength(0);
    expect(buildMonthlyBillEntries([decemberBill], '2026-07')).toHaveLength(0);
    expect(buildMonthlyBillEntries([decemberBill], '2026-12')).toHaveLength(1);
    expect(buildMonthlyBillEntries([decemberBill], '2027-01')).toHaveLength(1);
  });
});
