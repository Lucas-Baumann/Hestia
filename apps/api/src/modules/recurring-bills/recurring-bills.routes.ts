import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { CreateRecurringBillInputSchema, ReferenceMonthSchema } from '@hestia/shared';
import { prisma } from '../../config/prisma.js';
import { requireHousehold } from '../../lib/auth.js';
import { AppError } from '../../lib/errors.js';
import {
  clampDueDateForMonth,
  generateMonthlyBillsForHousehold,
  getCurrentReferenceMonth,
} from './recurring-bills.service.js';

const UpdateRecurringBillInputSchema = z.object({
  categoryId: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(100).optional(),
  dueDay: z.number().int().min(1).max(31).optional(),
  isVariableAmount: z.boolean().optional(),
  defaultAmount: z.number().positive().nullable().optional(),
  active: z.boolean().optional(),
});

export async function recurringBillRoutes(app: FastifyInstance) {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.get('/recurring-bills', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Recurring Bills'],
      summary: 'Lista as contas recorrentes (fixas e variáveis) da casa',
      security: [{ bearerAuth: [] }],
      querystring: z.object({
        active: z.enum(['true', 'false']).optional(),
      }),
    },
  }, async (request) => {
    const activeFilter =
      request.query.active === undefined ? undefined : request.query.active === 'true';

    return prisma.recurringBill.findMany({
      where: {
        householdId: request.householdId!,
        ...(activeFilter !== undefined ? { active: activeFilter } : {}),
      },
      include: { category: true },
      orderBy: [{ dueDay: 'asc' }, { name: 'asc' }],
    });
  });

  typedApp.post('/recurring-bills', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Recurring Bills'],
      summary: 'Cadastra um modelo de conta recorrente (fixa ou variável)',
      security: [{ bearerAuth: [] }],
      body: CreateRecurringBillInputSchema,
    },
  }, async (request, reply) => {
    const { categoryId, name, dueDay, isVariableAmount, defaultAmount } = request.body;

    const category = await prisma.category.findFirst({
      where: { id: categoryId, householdId: request.householdId! },
    });
    if (!category) {
      throw new AppError('Categoria não encontrada nesta casa', 404, 'CATEGORY_NOT_FOUND');
    }

    const bill = await prisma.recurringBill.create({
      data: {
        householdId: request.householdId!,
        categoryId,
        name,
        dueDay,
        isVariableAmount,
        defaultAmount: isVariableAmount ? null : defaultAmount ?? null,
      },
      include: { category: true },
    });

    return reply.status(201).send(bill);
  });

  typedApp.patch('/recurring-bills/:id', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Recurring Bills'],
      summary: 'Atualiza um modelo de conta recorrente',
      security: [{ bearerAuth: [] }],
      params: z.object({ id: z.string().uuid() }),
      body: UpdateRecurringBillInputSchema,
    },
  }, async (request) => {
    const existing = await prisma.recurringBill.findFirst({
      where: { id: request.params.id, householdId: request.householdId! },
    });
    if (!existing) {
      throw new AppError('Conta recorrente não encontrada', 404, 'RECURRING_BILL_NOT_FOUND');
    }

    if (request.body.categoryId) {
      const category = await prisma.category.findFirst({
        where: { id: request.body.categoryId, householdId: request.householdId! },
      });
      if (!category) {
        throw new AppError('Categoria não encontrada nesta casa', 404, 'CATEGORY_NOT_FOUND');
      }
    }

    const updated = await prisma.recurringBill.update({
      where: { id: existing.id },
      data: request.body,
      include: { category: true },
    });

    // Propagate template updates to unpaid monthly expenses for current & future months
    const currentMonth = getCurrentReferenceMonth();
    const unpaidExpenses = await prisma.expense.findMany({
      where: {
        householdId: request.householdId!,
        recurringBillId: updated.id,
        status: { not: 'PAID' },
        referenceMonth: { gte: currentMonth },
      },
    });

    for (const exp of unpaidExpenses) {
      const nextDueDate = exp.referenceMonth
        ? clampDueDateForMonth(exp.referenceMonth, updated.dueDay)
        : exp.dueDate;

      const nextAmount = updated.isVariableAmount
        ? exp.amount
        : updated.defaultAmount;

      const nextStatus = updated.isVariableAmount
        ? nextAmount != null
          ? 'PENDING'
          : 'AWAITING_AMOUNT'
        : 'PENDING';

      await prisma.expense.update({
        where: { id: exp.id },
        data: {
          title: updated.name,
          categoryId: updated.categoryId,
          dueDate: nextDueDate,
          amount: nextAmount,
          status: nextStatus,
        },
      });
    }

    return updated;
  });

  typedApp.delete('/recurring-bills/:id', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Recurring Bills'],
      summary: 'Remove um modelo de conta recorrente',
      security: [{ bearerAuth: [] }],
      params: z.object({ id: z.string().uuid() }),
    },
  }, async (request, reply) => {
    const existing = await prisma.recurringBill.findFirst({
      where: { id: request.params.id, householdId: request.householdId! },
    });
    if (!existing) {
      throw new AppError('Conta recorrente não encontrada', 404, 'RECURRING_BILL_NOT_FOUND');
    }

    await prisma.recurringBill.delete({ where: { id: existing.id } });
    return reply.status(204).send();
  });

  typedApp.post('/recurring-bills/generate', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Recurring Bills'],
      summary: 'Gera de forma idempotente os lançamentos mensais das contas recorrentes ativas',
      security: [{ bearerAuth: [] }],
      body: z.object({
        referenceMonth: ReferenceMonthSchema.optional(),
      }).optional(),
    },
  }, async (request) => {
    const referenceMonth = request.body?.referenceMonth ?? getCurrentReferenceMonth();
    return generateMonthlyBillsForHousehold(request.householdId!, referenceMonth);
  });
}
