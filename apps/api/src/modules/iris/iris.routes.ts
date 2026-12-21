import type { FastifyInstance } from 'fastify';
import { prisma } from '../../config/prisma.js';
import { authenticate } from '../../lib/auth.js';
import { AppError } from '../../lib/errors.js';
import {
  calculateRoutineStreak,
  detectTimeConflicts,
  diffDaysLocalDate,
  getTodayLocalDateInTimezone,
  listLocalDatesBetween,
  matchesRecurrence,
} from './iris.engine.js';
import {
  DEFAULT_IRIS_CATEGORY_PRESETS,
  createIrisCalendarItemSchema,
  createIrisCategorySchema,
  createIrisRoutineSchema,
  irisRoutineCheckinSchema,
  irisTimelineQuerySchema,
  updateIrisCalendarItemSchema,
  updateIrisCategorySchema,
  updateIrisRoutineSchema,
  upsertIrisOverrideSchema,
} from './iris.schemas.js';

const MS_PER_DAY = 86_400_000;

async function getUserHouseholdId(userId: string): Promise<string | null> {
  const membership = await prisma.householdMember.findFirst({
    where: { userId },
    orderBy: { joinedAt: 'asc' },
    select: { householdId: true },
  });
  return membership?.householdId ?? null;
}

function formatHHmmInTimezone(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

async function assertNoTimeConflict(params: {
  userId: string;
  householdId: string | null;
  startAt: Date;
  endAt: Date;
  allDay: boolean;
  excludeItemId?: string;
}): Promise<void> {
  if (params.allDay || params.endAt.getTime() <= params.startAt.getTime()) return;

  const user = await prisma.user.findUnique({
    where: { id: params.userId },
    select: { timezone: true },
  });
  const timezone = user?.timezone ?? 'America/Sao_Paulo';
  const targetDate = getTodayLocalDateInTimezone(timezone, params.startAt);

  const candidates = await prisma.irisCalendarItem.findMany({
    where: {
      allDay: false,
      status: { not: 'CANCELLED' },
      ...(params.excludeItemId ? { id: { not: params.excludeItemId } } : {}),
      OR: [
        { scope: 'PERSONAL', userId: params.userId },
        ...(params.householdId ? [{ scope: 'SHARED' as const, householdId: params.householdId }] : []),
      ],
    },
    include: {
      user: { select: { id: true, name: true } },
      overrides: true,
    },
  });

  const newStartMs = params.startAt.getTime();
  const newEndMs = params.endAt.getTime();

  for (const item of candidates) {
    const startLocalDate = item.localDate ?? getTodayLocalDateInTimezone(timezone, item.startAt);
    const untilLocalDate = item.recurrenceUntil
      ? getTodayLocalDateInTimezone(timezone, item.recurrenceUntil)
      : null;

    const matches = matchesRecurrence(
      {
        recurrenceType: item.recurrenceType,
        recurrenceInterval: item.recurrenceInterval,
        recurrenceDaysOfWeek: item.recurrenceDaysOfWeek,
        recurrenceDayOfMonth: item.recurrenceDayOfMonth,
        recurrenceUntilLocalDate: untilLocalDate,
      },
      startLocalDate,
      targetDate,
    );
    if (!matches) continue;

    const override = item.overrides.find((o) => o.occurrenceDate === targetDate);
    if (override?.isCancelled || override?.status === 'CANCELLED') continue;

    const offsetDays = diffDaysLocalDate(startLocalDate, targetDate);
    const existingStart = override?.startAt
      ? override.startAt
      : new Date(item.startAt.getTime() + offsetDays * MS_PER_DAY);
    const existingEnd = override?.endAt
      ? override.endAt
      : new Date(item.endAt.getTime() + offsetDays * MS_PER_DAY);

    if (existingStart.getTime() < newEndMs && existingEnd.getTime() > newStartMs) {
      const startLabel = formatHHmmInTimezone(existingStart, timezone);
      const endLabel = formatHHmmInTimezone(existingEnd, timezone);
      const itemTitle = override?.title ?? item.title;
      const originLabel =
        item.scope === 'SHARED'
          ? item.user.id === params.userId
            ? 'Casa'
            : `Casa · criado por ${item.user.name}`
          : 'Pessoal';

      throw new AppError(
        `Conflito de horário com "${itemTitle}" (${startLabel}–${endLabel} · ${originLabel}). Escolha outro horário.`,
        409,
        'TIME_CONFLICT',
      );
    }
  }
}

export async function irisRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate);

  // ==========================================
  // CATEGORIAS (/iris/categories)
  // ==========================================

  app.get('/iris/categories', async (request, reply) => {
    const userId = request.user.sub;
    const householdId = await getUserHouseholdId(userId);

    const existingPersonal = await prisma.irisCategory.findMany({
      where: { scope: 'PERSONAL', userId },
      select: { name: true },
    });
    const existingNames = new Set(existingPersonal.map((c) => c.name.toLowerCase()));
    const missingPresets = DEFAULT_IRIS_CATEGORY_PRESETS.filter(
      (preset) => !existingNames.has(preset.name.toLowerCase()),
    );

    if (missingPresets.length > 0) {
      await prisma.irisCategory.createMany({
        data: missingPresets.map((preset) => ({
          scope: 'PERSONAL',
          userId,
          name: preset.name,
          color: preset.color,
          icon: preset.icon,
        })),
      });
    }

    const categories = await prisma.irisCategory.findMany({
      where: {
        OR: [
          { scope: 'PERSONAL', userId },
          ...(householdId ? [{ scope: 'SHARED' as const, householdId }] : []),
        ],
      },
      orderBy: [{ scope: 'asc' }, { name: 'asc' }],
    });

    return reply.send({ categories });
  });

  app.post('/iris/categories', async (request, reply) => {
    const parsed = createIrisCategorySchema.safeParse(request.body);
    if (!parsed.success) {
      throw new AppError('Dados inválidos', 400, 'VALIDATION_ERROR');
    }

    const userId = request.user.sub;
    let householdId: string | null = null;

    if (parsed.data.scope === 'SHARED') {
      householdId = await getUserHouseholdId(userId);
      if (!householdId) {
        throw new AppError(
          'Crie ou entre em uma casa antes de criar categorias compartilhadas',
          400,
          'HOUSEHOLD_REQUIRED',
        );
      }
    }

    const category = await prisma.irisCategory.create({
      data: {
        scope: parsed.data.scope,
        userId,
        householdId,
        name: parsed.data.name,
        color: parsed.data.color,
        icon: parsed.data.icon,
      },
    });

    return reply.status(201).send({ category });
  });

  app.patch<{ Params: { id: string } }>('/iris/categories/:id', async (request, reply) => {
    const parsed = updateIrisCategorySchema.safeParse(request.body);
    if (!parsed.success) {
      throw new AppError('Dados inválidos', 400, 'VALIDATION_ERROR');
    }

    const userId = request.user.sub;
    const householdId = await getUserHouseholdId(userId);
    const existing = await prisma.irisCategory.findUnique({ where: { id: request.params.id } });
    if (!existing) throw new AppError('Categoria não encontrada', 404, 'NOT_FOUND');

    const canAccess =
      (existing.scope === 'PERSONAL' && existing.userId === userId) ||
      (existing.scope === 'SHARED' && existing.householdId === householdId);
    if (!canAccess) throw new AppError('Sem permissão', 403, 'FORBIDDEN');

    const category = await prisma.irisCategory.update({
      where: { id: existing.id },
      data: parsed.data,
    });
    return reply.send({ category });
  });

  app.delete<{ Params: { id: string } }>('/iris/categories/:id', async (request, reply) => {
    const userId = request.user.sub;
    const householdId = await getUserHouseholdId(userId);
    const existing = await prisma.irisCategory.findUnique({ where: { id: request.params.id } });
    if (!existing) throw new AppError('Categoria não encontrada', 404, 'NOT_FOUND');

    const canAccess =
      (existing.scope === 'PERSONAL' && existing.userId === userId) ||
      (existing.scope === 'SHARED' && existing.householdId === householdId);
    if (!canAccess) throw new AppError('Sem permissão', 403, 'FORBIDDEN');

    await prisma.irisCategory.delete({ where: { id: existing.id } });
    return reply.status(204).send();
  });

  // ==========================================
  // BLOCOS & EVENTOS (/iris/calendar-items)
  // ==========================================

  app.get('/iris/calendar-items', async (request, reply) => {
    const userId = request.user.sub;
    const householdId = await getUserHouseholdId(userId);

    const items = await prisma.irisCalendarItem.findMany({
      where: {
        OR: [
          { scope: 'PERSONAL', userId },
          ...(householdId ? [{ scope: 'SHARED' as const, householdId }] : []),
        ],
      },
      include: { category: true, overrides: true },
      orderBy: { startAt: 'asc' },
    });

    return reply.send({ items });
  });

  app.post('/iris/calendar-items', async (request, reply) => {
    const parsed = createIrisCalendarItemSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new AppError('Dados inválidos', 400, 'VALIDATION_ERROR');
    }

    const userId = request.user.sub;
    const userHouseholdId = await getUserHouseholdId(userId);
    let householdId: string | null = null;
    if (parsed.data.scope === 'SHARED') {
      householdId = userHouseholdId;
      if (!householdId) {
        throw new AppError(
          'Crie ou entre em uma casa antes de criar itens compartilhados',
          400,
          'HOUSEHOLD_REQUIRED',
        );
      }
    }

    await assertNoTimeConflict({
      userId,
      householdId: userHouseholdId,
      startAt: new Date(parsed.data.startAt),
      endAt: new Date(parsed.data.endAt),
      allDay: parsed.data.allDay,
    });

    const item = await prisma.irisCalendarItem.create({
      data: {
        scope: parsed.data.scope,
        userId,
        householdId,
        categoryId: parsed.data.categoryId ?? null,
        kind: parsed.data.kind,
        title: parsed.data.title,
        description: parsed.data.description ?? null,
        location: parsed.data.location ?? null,
        allDay: parsed.data.allDay,
        startAt: new Date(parsed.data.startAt),
        endAt: new Date(parsed.data.endAt),
        localDate: parsed.data.localDate ?? null,
        recurrenceType: parsed.data.recurrenceType,
        recurrenceInterval: parsed.data.recurrenceInterval,
        recurrenceDaysOfWeek: parsed.data.recurrenceDaysOfWeek,
        recurrenceDayOfMonth: parsed.data.recurrenceDayOfMonth ?? null,
        recurrenceUntil: parsed.data.recurrenceUntil ? new Date(parsed.data.recurrenceUntil) : null,
        reminderMinutesBefore: parsed.data.reminderMinutesBefore ?? null,
      },
      include: { category: true },
    });

    return reply.status(201).send({ item });
  });

  app.patch<{ Params: { id: string } }>('/iris/calendar-items/:id', async (request, reply) => {
    const parsed = updateIrisCalendarItemSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new AppError('Dados inválidos', 400, 'VALIDATION_ERROR');
    }

    const userId = request.user.sub;
    const householdId = await getUserHouseholdId(userId);
    const existing = await prisma.irisCalendarItem.findUnique({ where: { id: request.params.id } });
    if (!existing) throw new AppError('Item não encontrado', 404, 'NOT_FOUND');

    const canAccess =
      (existing.scope === 'PERSONAL' && existing.userId === userId) ||
      (existing.scope === 'SHARED' && existing.householdId === householdId);
    if (!canAccess) throw new AppError('Sem permissão', 403, 'FORBIDDEN');

    const data = parsed.data;
    const nextStartAt = data.startAt ? new Date(data.startAt) : existing.startAt;
    const nextEndAt = data.endAt ? new Date(data.endAt) : existing.endAt;
    const nextAllDay = data.allDay !== undefined ? data.allDay : existing.allDay;

    await assertNoTimeConflict({
      userId,
      householdId,
      startAt: nextStartAt,
      endAt: nextEndAt,
      allDay: nextAllDay,
      excludeItemId: existing.id,
    });

    const item = await prisma.irisCalendarItem.update({
      where: { id: existing.id },
      data: {
        ...(data.categoryId !== undefined ? { categoryId: data.categoryId } : {}),
        ...(data.kind !== undefined ? { kind: data.kind } : {}),
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.location !== undefined ? { location: data.location } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.allDay !== undefined ? { allDay: data.allDay } : {}),
        ...(data.startAt !== undefined ? { startAt: new Date(data.startAt) } : {}),
        ...(data.endAt !== undefined ? { endAt: new Date(data.endAt) } : {}),
        ...(data.localDate !== undefined ? { localDate: data.localDate } : {}),
        ...(data.recurrenceType !== undefined ? { recurrenceType: data.recurrenceType } : {}),
        ...(data.recurrenceInterval !== undefined
          ? { recurrenceInterval: data.recurrenceInterval }
          : {}),
        ...(data.recurrenceDaysOfWeek !== undefined
          ? { recurrenceDaysOfWeek: data.recurrenceDaysOfWeek }
          : {}),
        ...(data.recurrenceDayOfMonth !== undefined
          ? { recurrenceDayOfMonth: data.recurrenceDayOfMonth }
          : {}),
        ...(data.recurrenceUntil !== undefined
          ? { recurrenceUntil: data.recurrenceUntil ? new Date(data.recurrenceUntil) : null }
          : {}),
        ...(data.reminderMinutesBefore !== undefined
          ? { reminderMinutesBefore: data.reminderMinutesBefore }
          : {}),
      },
      include: { category: true, overrides: true },
    });

    return reply.send({ item });
  });

  app.delete<{ Params: { id: string } }>('/iris/calendar-items/:id', async (request, reply) => {
    const userId = request.user.sub;
    const householdId = await getUserHouseholdId(userId);
    const existing = await prisma.irisCalendarItem.findUnique({ where: { id: request.params.id } });
    if (!existing) throw new AppError('Item não encontrado', 404, 'NOT_FOUND');

    const canAccess =
      (existing.scope === 'PERSONAL' && existing.userId === userId) ||
      (existing.scope === 'SHARED' && existing.householdId === householdId);
    if (!canAccess) throw new AppError('Sem permissão', 403, 'FORBIDDEN');

    await prisma.irisCalendarItem.delete({ where: { id: existing.id } });
    return reply.status(204).send();
  });

  app.post<{ Params: { id: string } }>(
    '/iris/calendar-items/:id/overrides',
    async (request, reply) => {
      const parsed = upsertIrisOverrideSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new AppError('Dados inválidos', 400, 'VALIDATION_ERROR');
      }

      const userId = request.user.sub;
      const householdId = await getUserHouseholdId(userId);
      const existing = await prisma.irisCalendarItem.findUnique({
        where: { id: request.params.id },
      });
      if (!existing) throw new AppError('Item não encontrado', 404, 'NOT_FOUND');

      const canAccess =
        (existing.scope === 'PERSONAL' && existing.userId === userId) ||
        (existing.scope === 'SHARED' && existing.householdId === householdId);
      if (!canAccess) throw new AppError('Sem permissão', 403, 'FORBIDDEN');

      const data = parsed.data;
      const override = await prisma.irisCalendarItemOverride.upsert({
        where: {
          calendarItemId_occurrenceDate: {
            calendarItemId: existing.id,
            occurrenceDate: data.occurrenceDate,
          },
        },
        create: {
          calendarItemId: existing.id,
          occurrenceDate: data.occurrenceDate,
          title: data.title ?? null,
          description: data.description ?? null,
          startAt: data.startAt ? new Date(data.startAt) : null,
          endAt: data.endAt ? new Date(data.endAt) : null,
          status: data.status ?? null,
          isCancelled: data.isCancelled ?? false,
        },
        update: {
          ...(data.title !== undefined ? { title: data.title } : {}),
          ...(data.description !== undefined ? { description: data.description } : {}),
          ...(data.startAt !== undefined
            ? { startAt: data.startAt ? new Date(data.startAt) : null }
            : {}),
          ...(data.endAt !== undefined
            ? { endAt: data.endAt ? new Date(data.endAt) : null }
            : {}),
          ...(data.status !== undefined ? { status: data.status } : {}),
          ...(data.isCancelled !== undefined ? { isCancelled: data.isCancelled } : {}),
        },
      });

      return reply.send({ override });
    },
  );

  // ==========================================
  // ROTINAS & STREAKS (/iris/routines)
  // ==========================================

  app.get('/iris/routines', async (request, reply) => {
    const userId = request.user.sub;
    const householdId = await getUserHouseholdId(userId);

    const routines = await prisma.irisRoutine.findMany({
      where: {
        OR: [
          { scope: 'PERSONAL', userId },
          ...(householdId ? [{ scope: 'SHARED' as const, householdId }] : []),
        ],
      },
      include: { category: true },
      orderBy: [{ period: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
    });

    return reply.send({ routines });
  });

  app.post('/iris/routines', async (request, reply) => {
    const parsed = createIrisRoutineSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new AppError('Dados inválidos', 400, 'VALIDATION_ERROR');
    }

    const userId = request.user.sub;
    let householdId: string | null = null;
    if (parsed.data.scope === 'SHARED') {
      householdId = await getUserHouseholdId(userId);
      if (!householdId) {
        throw new AppError(
          'Crie ou entre em uma casa antes de criar rotinas compartilhadas',
          400,
          'HOUSEHOLD_REQUIRED',
        );
      }
    }

    const routine = await prisma.irisRoutine.create({
      data: {
        scope: parsed.data.scope,
        userId,
        householdId,
        categoryId: parsed.data.categoryId ?? null,
        title: parsed.data.title,
        description: parsed.data.description ?? null,
        period: parsed.data.period,
        scheduledTime: parsed.data.scheduledTime ?? null,
        durationMinutes: parsed.data.durationMinutes ?? null,
        completionMode: parsed.data.completionMode,
        recurrenceType: parsed.data.recurrenceType,
        recurrenceDaysOfWeek: parsed.data.recurrenceDaysOfWeek,
        recurrenceDayOfMonth: parsed.data.recurrenceDayOfMonth ?? null,
        recurrenceUntil: parsed.data.recurrenceUntil ? new Date(parsed.data.recurrenceUntil) : null,
        reminderMinutesBefore: parsed.data.reminderMinutesBefore ?? null,
        sortOrder: parsed.data.sortOrder,
      },
      include: { category: true },
    });

    return reply.status(201).send({ routine });
  });

  app.patch<{ Params: { id: string } }>('/iris/routines/:id', async (request, reply) => {
    const parsed = updateIrisRoutineSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new AppError('Dados inválidos', 400, 'VALIDATION_ERROR');
    }

    const userId = request.user.sub;
    const householdId = await getUserHouseholdId(userId);
    const existing = await prisma.irisRoutine.findUnique({ where: { id: request.params.id } });
    if (!existing) throw new AppError('Rotina não encontrada', 404, 'NOT_FOUND');

    const canAccess =
      (existing.scope === 'PERSONAL' && existing.userId === userId) ||
      (existing.scope === 'SHARED' && existing.householdId === householdId);
    if (!canAccess) throw new AppError('Sem permissão', 403, 'FORBIDDEN');

    const rData = parsed.data;
    const routine = await prisma.irisRoutine.update({
      where: { id: existing.id },
      data: {
        ...rData,
        ...(rData.recurrenceUntil !== undefined
          ? { recurrenceUntil: rData.recurrenceUntil ? new Date(rData.recurrenceUntil) : null }
          : {}),
      },
      include: { category: true },
    });

    return reply.send({ routine });
  });

  app.delete<{ Params: { id: string } }>('/iris/routines/:id', async (request, reply) => {
    const userId = request.user.sub;
    const householdId = await getUserHouseholdId(userId);
    const existing = await prisma.irisRoutine.findUnique({ where: { id: request.params.id } });
    if (!existing) throw new AppError('Rotina não encontrada', 404, 'NOT_FOUND');

    const canAccess =
      (existing.scope === 'PERSONAL' && existing.userId === userId) ||
      (existing.scope === 'SHARED' && existing.householdId === householdId);
    if (!canAccess) throw new AppError('Sem permissão', 403, 'FORBIDDEN');

    await prisma.irisRoutine.delete({ where: { id: existing.id } });
    return reply.status(204).send();
  });

  app.post<{ Params: { id: string } }>('/iris/routines/:id/checkin', async (request, reply) => {
    const parsed = irisRoutineCheckinSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new AppError('Dados inválidos', 400, 'VALIDATION_ERROR');
    }

    const userId = request.user.sub;
    const householdId = await getUserHouseholdId(userId);
    const routine = await prisma.irisRoutine.findUnique({ where: { id: request.params.id } });
    if (!routine) throw new AppError('Rotina não encontrada', 404, 'NOT_FOUND');

    const canAccess =
      (routine.scope === 'PERSONAL' && routine.userId === userId) ||
      (routine.scope === 'SHARED' && routine.householdId === householdId);
    if (!canAccess) throw new AppError('Sem permissão', 403, 'FORBIDDEN');

    const { localDate, status } = parsed.data;

    if (status === null) {
      if (routine.completionMode === 'SHARED_ONCE') {
        await prisma.irisRoutineCheckin.deleteMany({
          where: { routineId: routine.id, localDate },
        });
      } else {
        await prisma.irisRoutineCheckin.deleteMany({
          where: { routineId: routine.id, userId, localDate },
        });
      }
      return reply.send({ checkin: null });
    }

    const checkin = await prisma.irisRoutineCheckin.upsert({
      where: {
        routineId_userId_localDate: {
          routineId: routine.id,
          userId,
          localDate,
        },
      },
      create: {
        routineId: routine.id,
        userId,
        localDate,
        status,
      },
      update: {
        status,
        completedAt: new Date(),
      },
    });

    return reply.send({ checkin });
  });

  app.get<{ Querystring: { days?: string } }>('/iris/routines/stats', async (request, reply) => {
    const userId = request.user.sub;
    const windowDays = Math.min(365, Math.max(7, Number(request.query.days ?? 30) || 30));

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { timezone: true },
    });
    const timezone = user?.timezone ?? 'America/Sao_Paulo';
    const todayLocalDate = getTodayLocalDateInTimezone(timezone);
    const householdId = await getUserHouseholdId(userId);

    const routines = await prisma.irisRoutine.findMany({
      where: {
        active: true,
        OR: [
          { scope: 'PERSONAL', userId },
          ...(householdId ? [{ scope: 'SHARED' as const, householdId }] : []),
        ],
      },
      include: { category: true, checkins: true },
      orderBy: [{ period: 'asc' }, { sortOrder: 'asc' }],
    });

    const stats = routines.map((routine) => {
      const relevantCheckins =
        routine.completionMode === 'SHARED_ONCE'
          ? routine.checkins
          : routine.checkins.filter((c) => c.userId === userId);

      const checkinsByDate = new Map<string, 'DONE' | 'SKIPPED'>();
      for (const c of relevantCheckins) {
        const existing = checkinsByDate.get(c.localDate);
        if (!existing || c.status === 'DONE') {
          checkinsByDate.set(c.localDate, c.status);
        }
      }

      const startLocalDate = getTodayLocalDateInTimezone(timezone, routine.createdAt);
      const untilLocalDate = routine.recurrenceUntil
        ? getTodayLocalDateInTimezone(timezone, routine.recurrenceUntil)
        : null;
      const streak = calculateRoutineStreak(
        {
          recurrenceType: routine.recurrenceType,
          recurrenceDaysOfWeek: routine.recurrenceDaysOfWeek,
          recurrenceDayOfMonth: routine.recurrenceDayOfMonth,
          recurrenceUntilLocalDate: untilLocalDate,
        },
        startLocalDate,
        checkinsByDate,
        todayLocalDate,
        windowDays,
      );

      return {
        routineId: routine.id,
        title: routine.title,
        scope: routine.scope,
        period: routine.period,
        scheduledTime: routine.scheduledTime,
        durationMinutes: routine.durationMinutes,
        completionMode: routine.completionMode,
        recurrenceType: routine.recurrenceType,
        recurrenceDaysOfWeek: routine.recurrenceDaysOfWeek,
        recurrenceUntil: routine.recurrenceUntil ? routine.recurrenceUntil.toISOString() : null,
        reminderMinutesBefore: routine.reminderMinutesBefore,
        category: routine.category,
        todayStatus: checkinsByDate.get(todayLocalDate) ?? null,
        ...streak,
      };
    });

    return reply.send({ todayLocalDate, windowDays, stats });
  });

  // ==========================================
  // TIMELINE UNIFICADA (/iris/timeline)
  // ==========================================

  app.get('/iris/timeline', async (request, reply) => {
    const parsed = irisTimelineQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      throw new AppError('Parâmetros inválidos', 400, 'VALIDATION_ERROR');
    }

    const { from, to, scope } = parsed.data;
    const spanDays = diffDaysLocalDate(from, to);
    if (spanDays < 0 || spanDays > 42) {
      throw new AppError('O intervalo entre from e to deve ser de 0 até 42 dias', 400, 'INVALID_RANGE');
    }

    const userId = request.user.sub;
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { timezone: true },
    });
    const timezone = user?.timezone ?? 'America/Sao_Paulo';
    const householdId = await getUserHouseholdId(userId);

    const scopeWhere =
      scope === 'PERSONAL'
        ? [{ scope: 'PERSONAL' as const, userId }]
        : scope === 'SHARED'
          ? householdId
            ? [{ scope: 'SHARED' as const, householdId }]
            : []
          : [
              { scope: 'PERSONAL' as const, userId },
              ...(householdId ? [{ scope: 'SHARED' as const, householdId }] : []),
            ];

    if (scopeWhere.length === 0) {
      return reply.send({
        from,
        to,
        timezone,
        items: [],
        routines: [],
        projectedRoutineBlocks: [],
      });
    }

    const dates = listLocalDatesBetween(from, to);

    const rangeStart = new Date(`${from}T00:00:00.000Z`);
    rangeStart.setUTCDate(rangeStart.getUTCDate() - 1);
    const rangeEnd = new Date(`${to}T23:59:59.999Z`);
    rangeEnd.setUTCDate(rangeEnd.getUTCDate() + 1);

    const [rawItems, rawRoutines, hestiaExpenses] = await Promise.all([
      prisma.irisCalendarItem.findMany({
        where: { OR: scopeWhere },
        include: { category: true, overrides: true },
      }),
      prisma.irisRoutine.findMany({
        where: { active: true, OR: scopeWhere },
        include: {
          category: true,
          checkins: { where: { localDate: { gte: from, lte: to } } },
        },
        orderBy: [{ period: 'asc' }, { sortOrder: 'asc' }],
      }),
      householdId && scope !== 'PERSONAL'
        ? prisma.expense.findMany({
            where: {
              householdId,
              dueDate: { gte: rangeStart, lte: rangeEnd },
            },
            orderBy: { dueDate: 'asc' },
          })
        : Promise.resolve([]),
    ]);

    const expandedItems: Array<{
      occurrenceId: string;
      calendarItemId: string;
      occurrenceDate: string;
      scope: string;
      kind: string;
      title: string;
      description: string | null;
      location: string | null;
      status: string;
      allDay: boolean;
      startAt: string;
      endAt: string;
      recurrenceType: string;
      recurrenceDaysOfWeek: number[];
      recurrenceUntil: string | null;
      reminderMinutesBefore: number | null;
      source: string;
      category: typeof rawItems[number]['category'];
      hasConflict: boolean;
    }> = [];

    for (const item of rawItems) {
      const startLocalDate = item.localDate ?? getTodayLocalDateInTimezone(timezone, item.startAt);
      const untilLocalDate = item.recurrenceUntil
        ? getTodayLocalDateInTimezone(timezone, item.recurrenceUntil)
        : null;
      const overridesByDate = new Map(item.overrides.map((o) => [o.occurrenceDate, o]));

      for (const date of dates) {
        const matches = matchesRecurrence(
          {
            recurrenceType: item.recurrenceType,
            recurrenceInterval: item.recurrenceInterval,
            recurrenceDaysOfWeek: item.recurrenceDaysOfWeek,
            recurrenceDayOfMonth: item.recurrenceDayOfMonth,
            recurrenceUntilLocalDate: untilLocalDate,
          },
          startLocalDate,
          date,
        );
        if (!matches) continue;

        const override = overridesByDate.get(date);
        if (override?.isCancelled) continue;

        const offsetDays = diffDaysLocalDate(startLocalDate, date);
        const startAt = override?.startAt
          ? override.startAt
          : new Date(item.startAt.getTime() + offsetDays * MS_PER_DAY);
        const endAt = override?.endAt
          ? override.endAt
          : new Date(item.endAt.getTime() + offsetDays * MS_PER_DAY);

        expandedItems.push({
          occurrenceId: `${item.id}:${date}`,
          calendarItemId: item.id,
          occurrenceDate: date,
          scope: item.scope,
          kind: item.kind,
          title: override?.title ?? item.title,
          description: override?.description ?? item.description,
          location: item.location,
          status: override?.status ?? item.status,
          allDay: item.allDay,
          startAt: startAt.toISOString(),
          endAt: endAt.toISOString(),
          recurrenceType: item.recurrenceType,
          recurrenceDaysOfWeek: item.recurrenceDaysOfWeek,
          recurrenceUntil: item.recurrenceUntil ? item.recurrenceUntil.toISOString() : null,
          reminderMinutesBefore: item.reminderMinutesBefore,
          source: item.source,
          category: item.category,
          hasConflict: false,
        });
      }
    }

    // Integração nativa Héstia → Íris: contas a pagar em Carmim (#DC2626)
    for (const expense of hestiaExpenses) {
      const dueLocalDate = getTodayLocalDateInTimezone(timezone, expense.dueDate);
      if (dueLocalDate < from || dueLocalDate > to) continue;

      const formattedAmount =
        expense.amount != null
          ? `R$ ${Number(expense.amount).toFixed(2).replace('.', ',')}`
          : 'valor pendente';

      expandedItems.push({
        occurrenceId: `hestia-expense:${expense.id}`,
        calendarItemId: expense.id,
        occurrenceDate: dueLocalDate,
        scope: 'SHARED',
        kind: 'REMINDER',
        title: `${expense.title} · ${formattedAmount}`,
        description:
          expense.status === 'PAID'
            ? 'Conta paga no Héstia'
            : 'Vencimento de conta no Héstia',
        location: null,
        status: expense.status === 'PAID' ? 'COMPLETED' : 'PENDING',
        allDay: true,
        startAt: expense.dueDate.toISOString(),
        endAt: expense.dueDate.toISOString(),
        recurrenceType: 'NONE',
        recurrenceDaysOfWeek: [],
        recurrenceUntil: null,
        reminderMinutesBefore: null,
        source: 'HESTIA',
        category: {
          id: 'hestia-bill',
          scope: 'SHARED',
          userId,
          householdId,
          name: 'Héstia · Contas',
          color: '#DC2626',
          icon: 'receipt',
          createdAt: expense.createdAt,
        },
        hasConflict: false,
      });
    }

    const conflictedIds = detectTimeConflicts(
      expandedItems.map((i) => ({
        id: i.occurrenceId,
        allDay: i.allDay,
        startAt: i.startAt,
        endAt: i.endAt,
      })),
    );
    for (const item of expandedItems) {
      item.hasConflict = conflictedIds.has(item.occurrenceId);
    }
    expandedItems.sort((a, b) => a.startAt.localeCompare(b.startAt));

    const routineOccurrences: Array<{
      routineId: string;
      localDate: string;
      scope: string;
      title: string;
      description: string | null;
      period: string;
      scheduledTime: string | null;
      durationMinutes: number | null;
      completionMode: string;
      recurrenceType: string;
      recurrenceDaysOfWeek: number[];
      recurrenceUntil: string | null;
      reminderMinutesBefore: number | null;
      status: 'DONE' | 'SKIPPED' | null;
      category: typeof rawRoutines[number]['category'];
    }> = [];

    const projectedRoutineBlocks: Array<{
      routineId: string;
      localDate: string;
      scheduledTime: string;
      durationMinutes: number;
      title: string;
      scope: string;
      status: 'DONE' | 'SKIPPED' | null;
      category: typeof rawRoutines[number]['category'];
    }> = [];

    for (const routine of rawRoutines) {
      const startLocalDate = getTodayLocalDateInTimezone(timezone, routine.createdAt);
      const untilLocalDate = routine.recurrenceUntil
        ? getTodayLocalDateInTimezone(timezone, routine.recurrenceUntil)
        : null;

      for (const date of dates) {
        const matches = matchesRecurrence(
          {
            recurrenceType: routine.recurrenceType,
            recurrenceDaysOfWeek: routine.recurrenceDaysOfWeek,
            recurrenceDayOfMonth: routine.recurrenceDayOfMonth,
            recurrenceUntilLocalDate: untilLocalDate,
          },
          startLocalDate,
          date,
        );
        if (!matches) continue;

        const matchingCheckins =
          routine.completionMode === 'SHARED_ONCE'
            ? routine.checkins.filter((c) => c.localDate === date)
            : routine.checkins.filter((c) => c.localDate === date && c.userId === userId);

        const checkinStatus: 'DONE' | 'SKIPPED' | null = matchingCheckins.some(
          (c) => c.status === 'DONE',
        )
          ? 'DONE'
          : matchingCheckins.some((c) => c.status === 'SKIPPED')
            ? 'SKIPPED'
            : null;

        routineOccurrences.push({
          routineId: routine.id,
          localDate: date,
          scope: routine.scope,
          title: routine.title,
          description: routine.description,
          period: routine.period,
          scheduledTime: routine.scheduledTime,
          durationMinutes: routine.durationMinutes,
          completionMode: routine.completionMode,
          recurrenceType: routine.recurrenceType,
          recurrenceDaysOfWeek: routine.recurrenceDaysOfWeek,
          recurrenceUntil: routine.recurrenceUntil ? routine.recurrenceUntil.toISOString() : null,
          reminderMinutesBefore: routine.reminderMinutesBefore,
          status: checkinStatus,
          category: routine.category,
        });

        if (routine.scheduledTime) {
          projectedRoutineBlocks.push({
            routineId: routine.id,
            localDate: date,
            scheduledTime: routine.scheduledTime,
            durationMinutes: routine.durationMinutes ?? 30,
            title: routine.title,
            scope: routine.scope,
            status: checkinStatus,
            category: routine.category,
          });
        }
      }
    }

    return reply.send({
      from,
      to,
      timezone,
      items: expandedItems,
      routines: routineOccurrences,
      projectedRoutineBlocks,
    });
  });
}
