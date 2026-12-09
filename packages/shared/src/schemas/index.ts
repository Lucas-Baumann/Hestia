import { z } from 'zod';

export const HouseholdRoleSchema = z.enum(['OWNER', 'MEMBER']);
export type HouseholdRole = z.infer<typeof HouseholdRoleSchema>;

export const ExpenseStatusSchema = z.enum(['AWAITING_AMOUNT', 'PENDING', 'PAID']);
export type ExpenseStatus = z.infer<typeof ExpenseStatusSchema>;

export const ReceiptSourceSchema = z.enum(['NFCE_QR', 'MANUAL']);
export type ReceiptSource = z.infer<typeof ReceiptSourceSchema>;

export const ReferenceMonthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Formato deve ser YYYY-MM');

// Auth
export const StrongPasswordSchema = z
  .string()
  .min(8, 'A senha deve ter pelo menos 8 caracteres')
  .max(128)
  .regex(/[A-Z]/, 'A senha deve conter pelo menos uma letra maiúscula')
  .regex(/[a-z]/, 'A senha deve conter pelo menos uma letra minúscula')
  .regex(/[0-9]/, 'A senha deve conter pelo menos um número');

export function checkPasswordRules(password: string) {
  return {
    minLength: password.length >= 8,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
  };
}

export const RegisterInputSchema = z.object({
  name: z.string().trim().min(2, 'Informe seu nome').max(100),
  email: z.string().trim().email('E-mail inválido').toLowerCase(),
  password: StrongPasswordSchema,
});
export type RegisterInput = z.infer<typeof RegisterInputSchema>;

export const LoginInputSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1),
});
export type LoginInput = z.infer<typeof LoginInputSchema>;

export const VerifyEmailInputSchema = z.object({
  email: z.string().trim().email('E-mail inválido').toLowerCase(),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Informe o código de 6 dígitos'),
});
export type VerifyEmailInput = z.infer<typeof VerifyEmailInputSchema>;

export const ResendVerificationInputSchema = z.object({
  email: z.string().trim().email('E-mail inválido').toLowerCase(),
});
export type ResendVerificationInput = z.infer<typeof ResendVerificationInputSchema>;

export const ForgotPasswordInputSchema = z.object({
  email: z.string().trim().email('E-mail inválido').toLowerCase(),
});
export type ForgotPasswordInput = z.infer<typeof ForgotPasswordInputSchema>;

export const ResetPasswordInputSchema = z.object({
  email: z.string().trim().email('E-mail inválido').toLowerCase(),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Informe o código de 6 dígitos'),
  newPassword: StrongPasswordSchema,
});
export type ResetPasswordInput = z.infer<typeof ResetPasswordInputSchema>;

// Household
export const CreateHouseholdInputSchema = z.object({
  name: z.string().trim().min(2).max(80),
});
export type CreateHouseholdInput = z.infer<typeof CreateHouseholdInputSchema>;

export const JoinHouseholdInputSchema = z.object({
  inviteCode: z.string().trim().min(4).max(32),
});
export type JoinHouseholdInput = z.infer<typeof JoinHouseholdInputSchema>;

// Category
export const CreateCategoryInputSchema = z.object({
  name: z.string().trim().min(2).max(50),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#DC2626'),
  icon: z.string().trim().min(1).max(40).default('tag'),
  monthlyBudget: z.number().positive().nullable().optional(),
});
export type CreateCategoryInput = z.infer<typeof CreateCategoryInputSchema>;

// Recurring Bill
export const CreateRecurringBillInputSchema = z
  .object({
    categoryId: z.string().uuid(),
    name: z.string().trim().min(2).max(100),
    dueDay: z.number().int().min(1).max(31),
    isVariableAmount: z.boolean(),
    defaultAmount: z.number().positive().optional().nullable(),
  })
  .refine((data) => data.isVariableAmount || (data.defaultAmount != null && data.defaultAmount > 0), {
    message: 'Contas de valor fixo precisam informar defaultAmount maior que zero',
    path: ['defaultAmount'],
  });
export type CreateRecurringBillInput = z.infer<typeof CreateRecurringBillInputSchema>;

// Expense
export const CreateExpenseInputSchema = z.object({
  categoryId: z.string().uuid(),
  title: z.string().trim().min(2).max(120),
  amount: z.number().positive().optional().nullable(),
  dueDate: z.coerce.date(),
  status: ExpenseStatusSchema.optional(),
});
export type CreateExpenseInput = z.infer<typeof CreateExpenseInputSchema>;

// Receipts / NFC-e
export const ParseNfceInputSchema = z.object({
  url: z.string().trim().url('URL do QR Code da NFC-e inválida'),
});
export type ParseNfceInput = z.infer<typeof ParseNfceInputSchema>;

export const ParsedReceiptItemSchema = z.object({
  rawName: z.string().min(1),
  canonicalName: z.string().min(1),
  normalizedKey: z.string().min(1),
  quantity: z.number().positive(),
  unit: z.string().nullable().optional(),
  unitPrice: z.number().nonnegative(),
  totalPrice: z.number().nonnegative(),
});
export type ParsedReceiptItem = z.infer<typeof ParsedReceiptItemSchema>;

export const CreateReceiptInputSchema = z.object({
  storeName: z.string().trim().min(2).max(120),
  storeCnpj: z.string().trim().max(20).optional().nullable(),
  storeCity: z.string().trim().max(80).optional().nullable(),
  categoryId: z.string().uuid().optional().nullable(),
  purchasedAt: z.coerce.date(),
  totalAmount: z.number().positive(),
  nfceUrl: z.string().url().optional().nullable(),
  source: ReceiptSourceSchema.default('MANUAL'),
  items: z.array(ParsedReceiptItemSchema).min(1),
});
export type CreateReceiptInput = z.infer<typeof CreateReceiptInputSchema>;

// Shopping List
export const CreateShoppingItemInputSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome do item').max(120),
  quantity: z.number().positive().default(1),
  unit: z.string().trim().max(20).optional().nullable(),
  productId: z.string().uuid().optional().nullable(),
  estimatedUnitPrice: z.number().nonnegative().optional().nullable(),
});
export type CreateShoppingItemInput = z.infer<typeof CreateShoppingItemInputSchema>;

export const UpdateShoppingItemInputSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  quantity: z.number().positive().optional(),
  unit: z.string().trim().max(20).optional().nullable(),
  estimatedUnitPrice: z.number().nonnegative().optional().nullable(),
  checked: z.boolean().optional(),
});
export type UpdateShoppingItemInput = z.infer<typeof UpdateShoppingItemInputSchema>;

// Product operations
export const RenameProductInputSchema = z.object({
  canonicalName: z.string().trim().min(2).max(120),
  unit: z.string().trim().max(20).optional().nullable(),
});
export type RenameProductInput = z.infer<typeof RenameProductInputSchema>;

export const MergeProductsInputSchema = z.object({
  sourceProductId: z.string().uuid(),
  targetProductId: z.string().uuid(),
});
export type MergeProductsInput = z.infer<typeof MergeProductsInputSchema>;
