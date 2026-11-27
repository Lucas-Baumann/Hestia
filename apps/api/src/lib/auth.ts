import type { FastifyRequest } from 'fastify';
import { prisma } from '../config/prisma.js';
import { AppError } from './errors.js';

export interface JwtUserPayload {
  sub: string;
  email: string;
  name: string;
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: JwtUserPayload;
    user: JwtUserPayload;
  }
}

declare module 'fastify' {
  interface FastifyRequest {
    householdId?: string;
  }
}

export async function authenticate(request: FastifyRequest) {
  try {
    await request.jwtVerify();
  } catch {
    throw new AppError('Token de autenticação inválido ou ausente', 401, 'UNAUTHORIZED');
  }
}

export async function requireHousehold(request: FastifyRequest) {
  await authenticate(request);

  const headerHouseholdId = request.headers['x-household-id'];
  const requestedId = typeof headerHouseholdId === 'string' && headerHouseholdId.trim()
    ? headerHouseholdId.trim()
    : undefined;

  if (requestedId) {
    const membership = await prisma.householdMember.findUnique({
      where: {
        householdId_userId: {
          householdId: requestedId,
          userId: request.user.sub,
        },
      },
      select: { householdId: true },
    });

    if (!membership) {
      throw new AppError('Usuário não pertence a esta casa', 403, 'FORBIDDEN');
    }

    request.householdId = membership.householdId;
    return;
  }

  const firstMembership = await prisma.householdMember.findFirst({
    where: { userId: request.user.sub },
    orderBy: { joinedAt: 'asc' },
    select: { householdId: true },
  });

  if (!firstMembership) {
    throw new AppError('Nenhuma casa vinculada a este usuário. Crie ou entre em uma casa primeiro.', 404, 'HOUSEHOLD_NOT_FOUND');
  }

  request.householdId = firstMembership.householdId;
}
