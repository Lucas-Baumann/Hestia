import { z } from 'zod';

export const DEFAULT_IRIS_CATEGORY_PRESETS = [
  { name: 'Trabalho', color: '#0EA5E9', icon: 'briefcase' },
  { name: 'Foco', color: '#8B5CF6', icon: 'target' },
  { name: 'Treino', color: '#10B981', icon: 'dumbbell' },
  { name: 'Casa', color: '#F59E0B', icon: 'home' },
  { name: 'Saúde', color: '#14B8A6', icon: 'heart-pulse' },
  { name: 'Estudos', color: '#6366F1', icon: 'book-open' },
  { name: 'Lazer', color: '#EC4899', icon: 'sparkles' },
  { name: 'Família', color: '#F43F5E', icon: 'users' },
  { name: 'Compras', color: '#FB923C', icon: 'shopping-bag' },
  { name: 'Pets', color: '#A855F7', icon: 'paw-print' },
  { name: 'Viagem', color: '#06B6D4', icon: 'plane' },
  { name: 'Compromisso', color: '#3B82F6', icon: 'calendar-check' },
  { name: 'Alimentação', color: '#84CC16', icon: 'utensils' },
  { name: 'Descanso', color: '#64748B', icon: 'moon' },
] as const;

export const localDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve estar no formato YYYY-MM-DD');

export const scheduledTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Horário deve estar no formato HH:mm');

export const hexColorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Cor deve estar no formato hexadecimal #RRGGBB');

export const irisScopeSchema = z.enum(['PERSONAL', 'SHARED']);
export const irisKindSchema = z.enum(['TIME_BLOCK', 'EVENT', 'REMINDER']);
export const irisStatusSchema = z.enum(['PENDING', 'COMPLETED', 'CANCELLED']);
export const irisRecurrenceSchema = z.enum(['NONE', 'DAILY', 'WEEKDAYS', 'WEEKLY', 'MONTHLY']);
export const irisPeriodSchema = z.enum(['MORNING', 'AFTERNOON', 'EVENING', 'ANYTIME']);
export const irisCompletionModeSchema = z.enum(['PER_USER', 'SHARED_ONCE']);
export const irisCheckinStatusSchema = z.enum(['DONE', 'SKIPPED']);

export const createIrisCategorySchema = z.object({
  scope: irisScopeSchema.default('PERSONAL'),
  name: z.string().trim().min(1).max(50),
  color: hexColorSchema.default('#0EA5E9'),
  icon: z.string().trim().min(1).max(40).default('calendar'),
});

export const updateIrisCategorySchema = createIrisCategorySchema.partial().omit({ scope: true });

export const createIrisCalendarItemSchema = z
  .object({
    scope: irisScopeSchema.default('PERSONAL'),
    categoryId: z.string().uuid().nullable().optional(),
    kind: irisKindSchema.default('TIME_BLOCK'),
    title: z.string().trim().min(1).max(160),
    description: z.string().trim().max(2000).nullable().optional(),
    location: z.string().trim().max(200).nullable().optional(),
    allDay: z.boolean().default(false),
    startAt: z.string().datetime(),
    endAt: z.string().datetime(),
    localDate: localDateSchema.nullable().optional(),
    recurrenceType: irisRecurrenceSchema.default('NONE'),
    recurrenceInterval: z.number().int().min(1).max(365).default(1),
    recurrenceDaysOfWeek: z.array(z.number().int().min(0).max(6)).default([]),
    recurrenceDayOfMonth: z.number().int().min(1).max(31).nullable().optional(),
    recurrenceUntil: z.string().datetime().nullable().optional(),
    reminderMinutesBefore: z.number().int().min(0).max(10080).nullable().optional(),
  })
  .refine((data) => new Date(data.endAt).getTime() >= new Date(data.startAt).getTime(), {
    message: 'endAt deve ser igual ou posterior a startAt',
    path: ['endAt'],
  });

export const updateIrisCalendarItemSchema = z.object({
  categoryId: z.string().uuid().nullable().optional(),
  kind: irisKindSchema.optional(),
  title: z.string().trim().min(1).max(160).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  location: z.string().trim().max(200).nullable().optional(),
  status: irisStatusSchema.optional(),
  allDay: z.boolean().optional(),
  startAt: z.string().datetime().optional(),
  endAt: z.string().datetime().optional(),
  localDate: localDateSchema.nullable().optional(),
  recurrenceType: irisRecurrenceSchema.optional(),
  recurrenceInterval: z.number().int().min(1).max(365).optional(),
  recurrenceDaysOfWeek: z.array(z.number().int().min(0).max(6)).optional(),
  recurrenceDayOfMonth: z.number().int().min(1).max(31).nullable().optional(),
  recurrenceUntil: z.string().datetime().nullable().optional(),
  reminderMinutesBefore: z.number().int().min(0).max(10080).nullable().optional(),
});

export const upsertIrisOverrideSchema = z.object({
  occurrenceDate: localDateSchema,
  title: z.string().trim().min(1).max(160).nullable().optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  startAt: z.string().datetime().nullable().optional(),
  endAt: z.string().datetime().nullable().optional(),
  status: irisStatusSchema.nullable().optional(),
  isCancelled: z.boolean().optional(),
});

export const createIrisRoutineSchema = z.object({
  scope: irisScopeSchema.default('PERSONAL'),
  categoryId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(1000).nullable().optional(),
  period: irisPeriodSchema.default('ANYTIME'),
  scheduledTime: scheduledTimeSchema.nullable().optional(),
  durationMinutes: z.number().int().min(5).max(720).nullable().optional(),
  completionMode: irisCompletionModeSchema.default('PER_USER'),
  recurrenceType: irisRecurrenceSchema.exclude(['NONE']).default('DAILY'),
  recurrenceDaysOfWeek: z.array(z.number().int().min(0).max(6)).default([]),
  recurrenceDayOfMonth: z.number().int().min(1).max(31).nullable().optional(),
  recurrenceUntil: z.string().datetime().nullable().optional(),
  reminderMinutesBefore: z.number().int().min(0).max(1440).nullable().optional(),
  sortOrder: z.number().int().min(0).default(0),
});

export const updateIrisRoutineSchema = createIrisRoutineSchema
  .partial()
  .omit({ scope: true })
  .extend({ active: z.boolean().optional() });

export const irisRoutineCheckinSchema = z.object({
  localDate: localDateSchema,
  status: irisCheckinStatusSchema.nullable(),
});

export const irisTimelineQuerySchema = z.object({
  from: localDateSchema,
  to: localDateSchema,
  scope: z.enum(['ALL', 'PERSONAL', 'SHARED']).default('ALL'),
});

export type IrisRecurrenceType = z.infer<typeof irisRecurrenceSchema>;
export type IrisCheckinStatus = z.infer<typeof irisCheckinStatusSchema>;
