import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
  CreateExpenseInputSchema,
  ExpenseStatusSchema,
  ReferenceMonthSchema,
} from '@hestia/shared';
import { prisma } from '../../config/prisma.js';
import { requireHousehold } from '../../lib/auth.js';
import { AppError } from '../../lib/errors.js';
import {
  generateMonthlyBillsForHousehold,
  getCurrentReferenceMonth,
} from '../recurring-bills/recurring-bills.service.js';

function getMonthDateRange(month: string): { start: Date; end: Date } {
  const [yearStr, monthStr] = month.split('-');
  const year = Number(yearStr);
  const monthIndex = Number(monthStr) - 1;
  const start = new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0));
  const end = new Date(Date.UTC(year, monthIndex + 1, 1, 0, 0, 0));
  return { start, end };
}

const UpdateExpenseInputSchema = z.object({
  categoryId: z.string().uuid().optional(),
  title: z.string().trim().min(2).max(120).optional(),
  amount: z.number().positive().nullable().optional(),
  dueDate: z.coerce.date().optional(),
  status: ExpenseStatusSchema.optional(),
});

const PayExpenseInputSchema = z.object({
  amount: z.number().positive().optional(),
  paidAt: z.coerce.date().optional(),
}).optional();

export async function expenseRoutes(app: FastifyInstance) {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.get('/expenses', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Expenses'],
      summary: 'Lista as despesas da casa com filtros por mês, status e categoria',
      security: [{ bearerAuth: [] }],
      querystring: z.object({
        month: ReferenceMonthSchema.optional(),
        status: ExpenseStatusSchema.optional(),
        categoryId: z.string().uuid().optional(),
      }),
    },
  }, async (request) => {
    const { month, status, categoryId } = request.query;
    if (month) {
      await generateMonthlyBillsForHousehold(request.householdId!, month);
    }
    const range = month ? getMonthDateRange(month) : undefined;

    return prisma.expense.findMany({
      where: {
        householdId: request.householdId!,
        ...(status ? { status } : {}),
        ...(categoryId ? { categoryId } : {}),
        ...(range ? { dueDate: { gte: range.start, lt: range.end } } : {}),
      },
      include: {
        category: true,
        createdByUser: { select: { id: true, name: true } },
        paidByUser: { select: { id: true, name: true } },
        receipt: {
          select: {
            id: true,
            purchasedAt: true,
            store: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
    });
  });

  typedApp.get('/expenses/summary', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Expenses'],
      summary: 'Retorna o resumo financeiro do mês (totais, por categoria e próximas contas)',
      security: [{ bearerAuth: [] }],
      querystring: z.object({
        month: ReferenceMonthSchema.optional(),
      }),
    },
  }, async (request) => {
    const month = request.query.month ?? getCurrentReferenceMonth();
    await generateMonthlyBillsForHousehold(request.householdId!, month);
    const { start, end } = getMonthDateRange(month);

    const [expenses, budgetedCategories] = await Promise.all([
      prisma.expense.findMany({
        where: {
          householdId: request.householdId!,
          dueDate: { gte: start, lt: end },
        },
        include: { category: true },
        orderBy: { dueDate: 'asc' },
      }),
      prisma.category.findMany({
        where: {
          householdId: request.householdId!,
          monthlyBudget: { not: null },
        },
        orderBy: { name: 'asc' },
      }),
    ]);

    let totalPaid = 0;
    let totalPending = 0;
    let awaitingAmountCount = 0;

    const categoryMap = new Map<
      string,
      {
        categoryId: string;
        name: string;
        color: string;
        icon: string;
        total: number;
        count: number;
        monthlyBudget: number | null;
      }
    >();

    for (const exp of expenses) {
      const numericAmount = exp.amount ? Number(exp.amount) : 0;

      if (exp.status === 'PAID') {
        totalPaid += numericAmount;
      } else if (exp.status === 'PENDING') {
        totalPending += numericAmount;
      } else if (exp.status === 'AWAITING_AMOUNT') {
        awaitingAmountCount += 1;
      }

      const existingCat = categoryMap.get(exp.categoryId);
      if (existingCat) {
        existingCat.total = Number((existingCat.total + numericAmount).toFixed(2));
        existingCat.count += 1;
      } else {
        categoryMap.set(exp.categoryId, {
          categoryId: exp.category.id,
          name: exp.category.name,
          color: exp.category.color,
          icon: exp.category.icon,
          total: Number(numericAmount.toFixed(2)),
          count: 1,
          monthlyBudget:
            exp.category.monthlyBudget !== null ? Number(exp.category.monthlyBudget) : null,
        });
      }
    }

    const categoryBudgets = budgetedCategories
      .map((cat) => {
        const budget = Number(cat.monthlyBudget ?? 0);
        if (budget <= 0) return null;
        const spent = categoryMap.get(cat.id)?.total ?? 0;
        const percentUsed = Number(((spent / budget) * 100).toFixed(1));
        return {
          categoryId: cat.id,
          name: cat.name,
          color: cat.color,
          icon: cat.icon,
          spent,
          budget,
          percentUsed,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => b.percentUsed - a.percentUsed);

    const upcomingBills = expenses
      .filter((e) => e.status !== 'PAID')
      .slice(0, 5);

    return {
      month,
      totalPaid: Number(totalPaid.toFixed(2)),
      totalPending: Number(totalPending.toFixed(2)),
      totalPlanned: Number((totalPaid + totalPending).toFixed(2)),
      awaitingAmountCount,
      byCategory: Array.from(categoryMap.values()).sort((a, b) => b.total - a.total),
      categoryBudgets,
      upcomingBills,
    };
  });

  typedApp.post('/expenses', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Expenses'],
      summary: 'Cria uma despesa avulsa na casa',
      security: [{ bearerAuth: [] }],
      body: CreateExpenseInputSchema,
    },
  }, async (request, reply) => {
    const { categoryId, title, amount, dueDate, status } = request.body;

    const category = await prisma.category.findFirst({
      where: { id: categoryId, householdId: request.householdId! },
    });
    if (!category) {
      throw new AppError('Categoria não encontrada nesta casa', 404, 'CATEGORY_NOT_FOUND');
    }

    const resolvedStatus =
      status ?? (amount == null ? 'AWAITING_AMOUNT' : 'PENDING');

    if (resolvedStatus === 'PAID' && amount == null) {
      throw new AppError('Informe o valor para marcar a despesa como paga', 400, 'AMOUNT_REQUIRED');
    }

    const expense = await prisma.expense.create({
      data: {
        householdId: request.householdId!,
        categoryId,
        createdByUserId: request.user.sub,
        title,
        amount: amount ?? null,
        dueDate,
        status: resolvedStatus,
        paidAt: resolvedStatus === 'PAID' ? new Date() : null,
        paidByUserId: resolvedStatus === 'PAID' ? request.user.sub : null,
      },
      include: {
        category: true,
        createdByUser: { select: { id: true, name: true } },
        paidByUser: { select: { id: true, name: true } },
      },
    });

    return reply.status(201).send(expense);
  });

  typedApp.patch('/expenses/:id', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Expenses'],
      summary: 'Atualiza uma despesa (ex.: informar valor de conta variável)',
      security: [{ bearerAuth: [] }],
      params: z.object({ id: z.string().uuid() }),
      body: UpdateExpenseInputSchema,
    },
  }, async (request) => {
    const existing = await prisma.expense.findFirst({
      where: { id: request.params.id, householdId: request.householdId! },
    });
    if (!existing) {
      throw new AppError('Despesa não encontrada', 404, 'EXPENSE_NOT_FOUND');
    }

    if (request.body.categoryId !== undefined) {
      const category = await prisma.category.findFirst({
        where: { id: request.body.categoryId, householdId: request.householdId! },
        select: { id: true },
      });
      if (!category) {
        throw new AppError('Categoria não encontrada nesta casa', 404, 'CATEGORY_NOT_FOUND');
      }
    }

    const nextAmount = request.body.amount !== undefined ? request.body.amount : existing.amount;
    let nextStatus = request.body.status ?? existing.status;

    if (
      request.body.status === undefined &&
      existing.status === 'AWAITING_AMOUNT' &&
      request.body.amount != null
    ) {
      nextStatus = 'PENDING';
    }

    if (nextStatus === 'PAID' && nextAmount == null) {
      throw new AppError('Informe o valor antes de marcar como paga', 400, 'AMOUNT_REQUIRED');
    }

    return prisma.expense.update({
      where: { id: existing.id },
      data: {
        ...(request.body.categoryId !== undefined ? { categoryId: request.body.categoryId } : {}),
        ...(request.body.title !== undefined ? { title: request.body.title } : {}),
        ...(request.body.amount !== undefined ? { amount: request.body.amount } : {}),
        ...(request.body.dueDate !== undefined ? { dueDate: request.body.dueDate } : {}),
        status: nextStatus,
        paidAt: nextStatus === 'PAID' ? existing.paidAt ?? new Date() : null,
        paidByUserId: nextStatus === 'PAID' ? existing.paidByUserId ?? request.user.sub : null,
      },
      include: { category: true },
    });
  });

  typedApp.patch('/expenses/:id/pay', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Expenses'],
      summary: 'Marca uma despesa como paga (opcionalmente informando o valor final)',
      security: [{ bearerAuth: [] }],
      params: z.object({ id: z.string().uuid() }),
      body: PayExpenseInputSchema,
    },
  }, async (request) => {
    const existing = await prisma.expense.findFirst({
      where: { id: request.params.id, householdId: request.householdId! },
    });
    if (!existing) {
      throw new AppError('Despesa não encontrada', 404, 'EXPENSE_NOT_FOUND');
    }

    const finalAmount = request.body?.amount ?? (existing.amount ? Number(existing.amount) : null);
    if (finalAmount == null) {
      throw new AppError(
        'Esta conta está aguardando valor. Informe o valor para marcá-la como paga.',
        400,
        'AMOUNT_REQUIRED',
      );
    }

    return prisma.expense.update({
      where: { id: existing.id },
      data: {
        amount: finalAmount,
        status: 'PAID',
        paidAt: request.body?.paidAt ?? new Date(),
        paidByUserId: request.user.sub,
      },
      include: { category: true },
    });
  });

  typedApp.delete('/expenses/:id', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Expenses'],
      summary: 'Remove uma despesa da casa',
      security: [{ bearerAuth: [] }],
      params: z.object({ id: z.string().uuid() }),
    },
  }, async (request, reply) => {
    const existing = await prisma.expense.findFirst({
      where: { id: request.params.id, householdId: request.householdId! },
    });
    if (!existing) {
      throw new AppError('Despesa não encontrada', 404, 'EXPENSE_NOT_FOUND');
    }

    await prisma.$transaction(async (tx) => {
      await tx.expense.delete({ where: { id: existing.id } });
      if (existing.receiptId) {
        await tx.receipt.deleteMany({
          where: { id: existing.receiptId, householdId: request.householdId! },
        });
        await tx.product.deleteMany({
          where: {
            householdId: request.householdId!,
            receiptItems: { none: {} },
          },
        });
      }
    });
    return reply.status(204).send();
  });
}
