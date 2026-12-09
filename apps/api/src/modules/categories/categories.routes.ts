import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { CreateCategoryInputSchema } from '@hestia/shared';
import { prisma } from '../../config/prisma.js';
import { requireHousehold } from '../../lib/auth.js';
import { AppError } from '../../lib/errors.js';

const UpdateCategoryInputSchema = CreateCategoryInputSchema.partial();

function serializeCategory<
  T extends {
    id: string;
    householdId: string;
    name: string;
    color: string;
    icon: string;
    monthlyBudget: unknown;
    createdAt: Date;
  },
>(c: T) {
  return {
    id: c.id,
    householdId: c.householdId,
    name: c.name,
    color: c.color,
    icon: c.icon,
    monthlyBudget: c.monthlyBudget !== null && c.monthlyBudget !== undefined ? Number(c.monthlyBudget) : null,
    createdAt: c.createdAt,
  };
}

export async function categoryRoutes(app: FastifyInstance) {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.get('/categories', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Categories'],
      summary: 'Lista as categorias da casa ativa',
      security: [{ bearerAuth: [] }],
    },
  }, async (request) => {
    const rows = await prisma.category.findMany({
      where: { householdId: request.householdId! },
      orderBy: { name: 'asc' },
    });
    return rows.map(serializeCategory);
  });

  typedApp.post('/categories', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Categories'],
      summary: 'Cria uma nova categoria na casa ativa',
      security: [{ bearerAuth: [] }],
      body: CreateCategoryInputSchema,
    },
  }, async (request, reply) => {
    const { name, color, icon, monthlyBudget } = request.body;

    const existing = await prisma.category.findUnique({
      where: {
        householdId_name: {
          householdId: request.householdId!,
          name,
        },
      },
    });

    if (existing) {
      throw new AppError('Já existe uma categoria com esse nome nesta casa', 409, 'CATEGORY_EXISTS');
    }

    const category = await prisma.category.create({
      data: {
        householdId: request.householdId!,
        name,
        color,
        icon,
        ...(monthlyBudget !== undefined ? { monthlyBudget } : {}),
      },
    });

    return reply.status(201).send(serializeCategory(category));
  });

  typedApp.patch('/categories/:id', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Categories'],
      summary: 'Atualiza uma categoria existente',
      security: [{ bearerAuth: [] }],
      params: z.object({ id: z.string().uuid() }),
      body: UpdateCategoryInputSchema,
    },
  }, async (request) => {
    const existing = await prisma.category.findFirst({
      where: { id: request.params.id, householdId: request.householdId! },
    });

    if (!existing) {
      throw new AppError('Categoria não encontrada', 404, 'CATEGORY_NOT_FOUND');
    }

    const updated = await prisma.category.update({
      where: { id: existing.id },
      data: request.body,
    });
    return serializeCategory(updated);
  });

  typedApp.delete('/categories/:id', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Categories'],
      summary: 'Remove uma categoria sem vínculos',
      security: [{ bearerAuth: [] }],
      params: z.object({ id: z.string().uuid() }),
    },
  }, async (request, reply) => {
    const existing = await prisma.category.findFirst({
      where: { id: request.params.id, householdId: request.householdId! },
      include: {
        _count: { select: { expenses: true, recurringBills: true } },
      },
    });

    if (!existing) {
      throw new AppError('Categoria não encontrada', 404, 'CATEGORY_NOT_FOUND');
    }

    if (existing._count.expenses > 0 || existing._count.recurringBills > 0) {
      throw new AppError(
        'Não é possível remover uma categoria vinculada a despesas ou contas recorrentes',
        409,
        'CATEGORY_IN_USE',
      );
    }

    await prisma.category.delete({ where: { id: existing.id } });
    return reply.status(204).send();
  });
}
