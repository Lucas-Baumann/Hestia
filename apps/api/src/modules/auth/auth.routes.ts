import bcrypt from 'bcryptjs';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { LoginInputSchema, RegisterInputSchema } from '@hestia/shared';
import { prisma } from '../../config/prisma.js';
import { authenticate } from '../../lib/auth.js';
import { AppError } from '../../lib/errors.js';

export async function authRoutes(app: FastifyInstance) {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.get('/auth/check-email', {
    schema: {
      tags: ['Auth'],
      summary: 'Verifica se um e-mail está disponível para cadastro',
      querystring: z.object({
        email: z.string().trim().email().toLowerCase(),
      }),
    },
  }, async (request) => {
    const existing = await prisma.user.findUnique({
      where: { email: request.query.email },
      select: { id: true },
    });
    return { available: !existing };
  });

  typedApp.post('/auth/register', {
    schema: {
      tags: ['Auth'],
      summary: 'Cria uma nova conta de usuário',
      body: RegisterInputSchema,
    },
  }, async (request, reply) => {
    const { name, email, password } = request.body;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new AppError('Já existe um usuário cadastrado com este e-mail', 409, 'EMAIL_IN_USE');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { name, email, passwordHash },
      select: { id: true, name: true, email: true, createdAt: true },
    });

    const token = app.jwt.sign({
      sub: user.id,
      email: user.email,
      name: user.name,
    });

    return reply.status(201).send({ token, user });
  });

  typedApp.post('/auth/login', {
    schema: {
      tags: ['Auth'],
      summary: 'Autentica um usuário e retorna o JWT',
      body: LoginInputSchema,
    },
  }, async (request) => {
    const { email, password } = request.body;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new AppError('E-mail ou senha inválidos', 401, 'INVALID_CREDENTIALS');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new AppError('E-mail ou senha inválidos', 401, 'INVALID_CREDENTIALS');
    }

    const token = app.jwt.sign({
      sub: user.id,
      email: user.email,
      name: user.name,
    });

    return {
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        createdAt: user.createdAt,
      },
    };
  });

  typedApp.get('/auth/me', {
    preHandler: [authenticate],
    schema: {
      tags: ['Auth'],
      summary: 'Retorna os dados do usuário autenticado e suas casas',
      security: [{ bearerAuth: [] }],
    },
  }, async (request) => {
    const user = await prisma.user.findUnique({
      where: { id: request.user.sub },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
        memberships: {
          orderBy: { joinedAt: 'asc' },
          select: {
            role: true,
            joinedAt: true,
            household: {
              select: {
                id: true,
                name: true,
                inviteCode: true,
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw new AppError('Usuário não encontrado', 404, 'USER_NOT_FOUND');
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      createdAt: user.createdAt,
      households: user.memberships.map((m) => ({
        id: m.household.id,
        name: m.household.name,
        inviteCode: m.household.inviteCode,
        role: m.role,
        joinedAt: m.joinedAt,
      })),
    };
  });
}
