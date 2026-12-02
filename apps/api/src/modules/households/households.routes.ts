import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import {
  CreateHouseholdInputSchema,
  DEFAULT_HOUSEHOLD_CATEGORIES,
  JoinHouseholdInputSchema,
} from '@hestia/shared';
import { prisma } from '../../config/prisma.js';
import { authenticate, requireHousehold } from '../../lib/auth.js';
import { AppError } from '../../lib/errors.js';

function generateInviteCode(): string {
  const randomPart = crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 6);
  return `HST-${randomPart}`;
}

export async function householdRoutes(app: FastifyInstance) {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.post('/households', {
    preHandler: [authenticate],
    schema: {
      tags: ['Households'],
      summary: 'Cria uma nova casa compartilhada e popula categorias padrão',
      security: [{ bearerAuth: [] }],
      body: CreateHouseholdInputSchema,
    },
  }, async (request, reply) => {
    const { name } = request.body;

    const existingMembership = await prisma.householdMember.findFirst({
      where: { userId: request.user.sub },
      select: { householdId: true },
    });
    if (existingMembership) {
      throw new AppError(
        'Você já participa de uma casa. Cada usuário pode pertencer a apenas uma casa.',
        409,
        'ALREADY_IN_HOUSEHOLD',
      );
    }

    const inviteCode = generateInviteCode();

    const household = await prisma.$transaction(async (tx) => {
      const created = await tx.household.create({
        data: {
          name,
          inviteCode,
          members: {
            create: {
              userId: request.user.sub,
              role: 'OWNER',
            },
          },
          categories: {
            createMany: {
              data: DEFAULT_HOUSEHOLD_CATEGORIES.map((c) => ({
                name: c.name,
                color: c.color,
                icon: c.icon,
              })),
            },
          },
        },
        include: {
          categories: { orderBy: { name: 'asc' } },
          members: {
            include: {
              user: { select: { id: true, name: true, email: true } },
            },
          },
        },
      });

      return created;
    });

    return reply.status(201).send(household);
  });

  typedApp.post('/households/join', {
    preHandler: [authenticate],
    schema: {
      tags: ['Households'],
      summary: 'Entra em uma casa existente usando o código de convite',
      security: [{ bearerAuth: [] }],
      body: JoinHouseholdInputSchema,
    },
  }, async (request, reply) => {
    const rawCode = request.body.inviteCode.trim().toUpperCase().replace(/\s+/g, '');
    const candidates = rawCode.startsWith('HST-') ? [rawCode] : [rawCode, `HST-${rawCode}`];

    const household = await prisma.household.findFirst({
      where: { inviteCode: { in: candidates } },
    });

    if (!household) {
      throw new AppError('Código de convite inválido ou expirado', 404, 'INVITE_NOT_FOUND');
    }

    const existingMembership = await prisma.householdMember.findUnique({
      where: {
        householdId_userId: {
          householdId: household.id,
          userId: request.user.sub,
        },
      },
    });

    if (existingMembership) {
      return reply.status(200).send({ household, alreadyMember: true });
    }

    const otherMembership = await prisma.householdMember.findFirst({
      where: { userId: request.user.sub },
      select: { householdId: true },
    });
    if (otherMembership) {
      throw new AppError(
        'Você já participa de outra casa. Cada usuário pode pertencer a apenas uma casa.',
        409,
        'ALREADY_IN_HOUSEHOLD',
      );
    }

    await prisma.householdMember.create({
      data: {
        householdId: household.id,
        userId: request.user.sub,
        role: 'MEMBER',
      },
    });

    return reply.status(201).send({ household, alreadyMember: false });
  });

  typedApp.get('/households/current', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Households'],
      summary: 'Retorna detalhes e membros da casa ativa',
      security: [{ bearerAuth: [] }],
    },
  }, async (request) => {
    const household = await prisma.household.findUnique({
      where: { id: request.householdId! },
      include: {
        members: {
          orderBy: { joinedAt: 'asc' },
          include: {
            user: { select: { id: true, name: true, email: true } },
          },
        },
      },
    });

    if (!household) {
      throw new AppError('Casa não encontrada', 404, 'HOUSEHOLD_NOT_FOUND');
    }

    return household;
  });

  typedApp.patch('/households/current', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Households'],
      summary: 'Renomeia a casa ativa',
      security: [{ bearerAuth: [] }],
      body: CreateHouseholdInputSchema,
    },
  }, async (request) => {
    return prisma.household.update({
      where: { id: request.householdId! },
      data: { name: request.body.name },
      select: { id: true, name: true, inviteCode: true },
    });
  });

  typedApp.post('/households/current/regenerate-invite', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Households'],
      summary: 'Gera um novo código de convite (somente OWNER)',
      security: [{ bearerAuth: [] }],
    },
  }, async (request) => {
    const membership = await prisma.householdMember.findUnique({
      where: {
        householdId_userId: {
          householdId: request.householdId!,
          userId: request.user.sub,
        },
      },
    });

    if (!membership || membership.role !== 'OWNER') {
      throw new AppError('Apenas o criador da casa pode regenerar o código de convite', 403, 'FORBIDDEN');
    }

    const updated = await prisma.household.update({
      where: { id: request.householdId! },
      data: { inviteCode: generateInviteCode() },
      select: { id: true, name: true, inviteCode: true },
    });

    return updated;
  });
}
