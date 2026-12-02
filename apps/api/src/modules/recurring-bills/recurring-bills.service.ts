import type { ExpenseStatus } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

export interface RecurringBillTemplate {
  id: string;
  householdId: string;
  categoryId: string;
  name: string;
  dueDay: number;
  isVariableAmount: boolean;
  defaultAmount: number | null;
  createdAt?: Date;
}

export interface GeneratedMonthlyExpensePayload {
  householdId: string;
  categoryId: string;
  recurringBillId: string;
  title: string;
  amount: number | null;
  dueDate: Date;
  referenceMonth: string;
  status: ExpenseStatus;
}

export function getCurrentReferenceMonth(now = new Date()): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function clampDueDateForMonth(referenceMonth: string, dueDay: number): Date {
  const [yearStr, monthStr] = referenceMonth.split('-');
  const year = Number(yearStr);
  const monthIndex = Number(monthStr) - 1; // 0-based
  const lastDayOfMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const clampedDay = Math.min(Math.max(1, dueDay), lastDayOfMonth);
  return new Date(Date.UTC(year, monthIndex, clampedDay, 12, 0, 0));
}

/**
 * Pure domain function that maps active recurring bills into monthly expense payloads.
 * - Bills are never applied retroactively to months earlier than their creation month.
 * - Variable bills start with status AWAITING_AMOUNT and amount = null.
 * - Fixed bills start with status PENDING and amount = defaultAmount.
 */
export function buildMonthlyBillEntries(
  bills: RecurringBillTemplate[],
  referenceMonth: string,
): GeneratedMonthlyExpensePayload[] {
  return bills
    .filter((bill) => {
      if (!bill.createdAt) return true;
      const startMonth = getCurrentReferenceMonth(bill.createdAt);
      return referenceMonth >= startMonth;
    })
    .map((bill) => ({
      householdId: bill.householdId,
      categoryId: bill.categoryId,
      recurringBillId: bill.id,
      title: bill.name,
      amount: bill.isVariableAmount ? null : bill.defaultAmount,
      dueDate: clampDueDateForMonth(referenceMonth, bill.dueDay),
      referenceMonth,
      status: bill.isVariableAmount ? 'AWAITING_AMOUNT' : 'PENDING',
    }));
}

export async function generateMonthlyBillsForHousehold(
  householdId: string,
  referenceMonth: string,
) {
  const activeBills = await prisma.recurringBill.findMany({
    where: { householdId, active: true },
    orderBy: { dueDay: 'asc' },
  });

  if (activeBills.length === 0) {
    return {
      referenceMonth,
      createdCount: 0,
      skippedCount: 0,
      expenses: [],
    };
  }

  const existing = await prisma.expense.findMany({
    where: {
      householdId,
      referenceMonth,
      recurringBillId: { not: null },
    },
    select: { recurringBillId: true },
  });

  const existingBillIds = new Set(existing.map((e) => e.recurringBillId));
  const eligibleBills = activeBills.filter(
    (bill) => referenceMonth >= getCurrentReferenceMonth(bill.createdAt),
  );
  const pendingBills = eligibleBills.filter((bill) => !existingBillIds.has(bill.id));

  const payloads = buildMonthlyBillEntries(
    pendingBills.map((b) => ({
      id: b.id,
      householdId: b.householdId,
      categoryId: b.categoryId,
      name: b.name,
      dueDay: b.dueDay,
      isVariableAmount: b.isVariableAmount,
      defaultAmount: b.defaultAmount ? Number(b.defaultAmount) : null,
      createdAt: b.createdAt,
    })),
    referenceMonth,
  );

  if (payloads.length > 0) {
    await prisma.expense.createMany({
      data: payloads,
      skipDuplicates: true,
    });
  }

  const expenses = await prisma.expense.findMany({
    where: {
      householdId,
      referenceMonth,
      recurringBillId: { not: null },
    },
    include: { category: true },
    orderBy: { dueDate: 'asc' },
  });

  return {
    referenceMonth,
    createdCount: payloads.length,
    skippedCount: activeBills.length - payloads.length,
    expenses,
  };
}
