import bcrypt from 'bcryptjs';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
  ForgotPasswordInputSchema,
  LoginInputSchema,
  RegisterInputSchema,
  ResendVerificationInputSchema,
  ResetPasswordInputSchema,
  VerifyEmailInputSchema,
} from '@hestia/shared';
import { prisma } from '../../config/prisma.js';
import { authenticate } from '../../lib/auth.js';
import { sendPasswordResetEmail, sendVerificationEmail } from '../../lib/email.js';
import { AppError } from '../../lib/errors.js';
import {
  generateOtpCode,
  getOtpExpirationDate,
  getResendCooldownRemainingSeconds,
  hashOtpCode,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
  verifyOtpCode,
} from '../../lib/otp.js';

export async function authRoutes(app: FastifyInstance) {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  const authRateLimit = {
    rateLimit: {
      max: 15,
      timeWindow: '1 minute',
    },
  };

  typedApp.get('/auth/check-email', {
    config: authRateLimit,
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
      select: { id: true, emailVerified: true },
    });
    return { available: !existing || !existing.emailVerified };
  });

  typedApp.post('/auth/register', {
    config: authRateLimit,
    schema: {
      tags: ['Auth'],
      summary: 'Cria uma nova conta e envia código de 6 dígitos para verificação de e-mail',
      body: RegisterInputSchema,
    },
  }, async (request, reply) => {
    const { name, email, password } = request.body;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing && existing.emailVerified) {
      throw new AppError('Já existe um usuário cadastrado com este e-mail', 409, 'EMAIL_IN_USE');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const now = new Date();
    const code = generateOtpCode();
    const codeHash = hashOtpCode(email, code);
    const expiresAt = getOtpExpirationDate(now);

    if (existing && !existing.emailVerified) {
      await prisma.user.update({
        where: { id: existing.id },
        data: {
          name,
          passwordHash,
          emailVerificationCodeHash: codeHash,
          emailVerificationExpiresAt: expiresAt,
          emailVerificationSentAt: now,
          emailVerificationAttempts: 0,
        },
      });
    } else {
      await prisma.user.create({
        data: {
          name,
          email,
          passwordHash,
          emailVerified: false,
          emailVerificationCodeHash: codeHash,
          emailVerificationExpiresAt: expiresAt,
          emailVerificationSentAt: now,
          emailVerificationAttempts: 0,
        },
      });
    }

    await sendVerificationEmail({ to: email, name, code });

    return reply.status(201).send({
      requiresVerification: true,
      email,
      message: 'Enviamos um código de 6 dígitos para o seu e-mail.',
    });
  });

  typedApp.post('/auth/verify-email', {
    config: authRateLimit,
    schema: {
      tags: ['Auth'],
      summary: 'Valida o código de 6 dígitos enviado por e-mail e autentica o usuário',
      body: VerifyEmailInputSchema,
    },
  }, async (request) => {
    const { email, code } = request.body;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new AppError('Código inválido ou expirado.', 400, 'INVALID_OTP_CODE');
    }

    if (user.emailVerified) {
      throw new AppError('Este e-mail já foi verificado. Faça login na sua conta.', 400, 'EMAIL_ALREADY_VERIFIED');
    }

    if (user.emailVerificationAttempts >= OTP_MAX_ATTEMPTS) {
      throw new AppError(
        'Limite de tentativas excedido. Solicite um novo código de verificação.',
        429,
        'OTP_MAX_ATTEMPTS',
      );
    }

    if (
      !user.emailVerificationCodeHash ||
      !user.emailVerificationExpiresAt ||
      user.emailVerificationExpiresAt.getTime() < Date.now()
    ) {
      throw new AppError(
        'Código expirado. Solicite um novo código de verificação.',
        400,
        'OTP_EXPIRED',
      );
    }

    const isValid = verifyOtpCode(email, code, user.emailVerificationCodeHash);
    if (!isValid) {
      await prisma.user.update({
        where: { id: user.id },
        data: { emailVerificationAttempts: { increment: 1 } },
      });
      throw new AppError('Código incorreto. Verifique o e-mail e tente novamente.', 400, 'INVALID_OTP_CODE');
    }

    const verifiedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        emailVerificationCodeHash: null,
        emailVerificationExpiresAt: null,
        emailVerificationAttempts: 0,
      },
      select: { id: true, name: true, email: true, emailVerified: true, createdAt: true },
    });

    const token = app.jwt.sign({
      sub: verifiedUser.id,
      email: verifiedUser.email,
      name: verifiedUser.name,
    });

    return { token, user: verifiedUser };
  });

  typedApp.post('/auth/resend-verification', {
    config: authRateLimit,
    schema: {
      tags: ['Auth'],
      summary: 'Reenvia o código de verificação de 6 dígitos por e-mail',
      body: ResendVerificationInputSchema,
    },
  }, async (request) => {
    const { email } = request.body;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || user.emailVerified) {
      return {
        ok: true,
        cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
        message: 'Se o e-mail estiver pendente de verificação, um novo código foi enviado.',
      };
    }

    const remaining = getResendCooldownRemainingSeconds(user.emailVerificationSentAt);
    if (remaining > 0) {
      throw new AppError(
        `Aguarde ${remaining}s antes de solicitar um novo código.`,
        429,
        'OTP_COOLDOWN',
      );
    }

    const now = new Date();
    const code = generateOtpCode();
    const codeHash = hashOtpCode(email, code);
    const expiresAt = getOtpExpirationDate(now);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerificationCodeHash: codeHash,
        emailVerificationExpiresAt: expiresAt,
        emailVerificationSentAt: now,
        emailVerificationAttempts: 0,
      },
    });

    await sendVerificationEmail({ to: user.email, name: user.name, code });

    return {
      ok: true,
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      message: 'Novo código enviado para o seu e-mail.',
    };
  });

  typedApp.post('/auth/login', {
    config: authRateLimit,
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

    if (!user.emailVerified) {
      const expiredOrMissing =
        !user.emailVerificationCodeHash ||
        !user.emailVerificationExpiresAt ||
        user.emailVerificationExpiresAt.getTime() < Date.now();

      if (expiredOrMissing) {
        const now = new Date();
        const code = generateOtpCode();
        await prisma.user.update({
          where: { id: user.id },
          data: {
            emailVerificationCodeHash: hashOtpCode(user.email, code),
            emailVerificationExpiresAt: getOtpExpirationDate(now),
            emailVerificationSentAt: now,
            emailVerificationAttempts: 0,
          },
        });
        await sendVerificationEmail({ to: user.email, name: user.name, code });
      }

      throw new AppError(
        'Confirme seu e-mail com o código de 6 dígitos enviado para sua caixa de entrada.',
        403,
        'EMAIL_NOT_VERIFIED',
      );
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
        emailVerified: user.emailVerified,
        createdAt: user.createdAt,
      },
    };
  });

  typedApp.post('/auth/forgot-password', {
    config: authRateLimit,
    schema: {
      tags: ['Auth'],
      summary: 'Envia código de 6 dígitos por e-mail para redefinição de senha',
      body: ForgotPasswordInputSchema,
    },
  }, async (request) => {
    const { email } = request.body;
    const genericResponse = {
      ok: true,
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      message: 'Se o e-mail estiver cadastrado, enviamos um código de 6 dígitos para redefinir sua senha.',
    };

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return genericResponse;
    }

    const remaining = getResendCooldownRemainingSeconds(user.passwordResetSentAt);
    if (remaining > 0) {
      throw new AppError(
        `Aguarde ${remaining}s antes de solicitar um novo código.`,
        429,
        'OTP_COOLDOWN',
      );
    }

    const now = new Date();
    const code = generateOtpCode();
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetCodeHash: hashOtpCode(user.email, code),
        passwordResetExpiresAt: getOtpExpirationDate(now),
        passwordResetSentAt: now,
        passwordResetAttempts: 0,
      },
    });

    await sendPasswordResetEmail({ to: user.email, name: user.name, code });
    return genericResponse;
  });

  typedApp.post('/auth/reset-password', {
    config: authRateLimit,
    schema: {
      tags: ['Auth'],
      summary: 'Valida o código de 6 dígitos e atualiza a senha do usuário',
      body: ResetPasswordInputSchema,
    },
  }, async (request) => {
    const { email, code, newPassword } = request.body;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new AppError('Código inválido ou expirado.', 400, 'INVALID_OTP_CODE');
    }

    if (user.passwordResetAttempts >= OTP_MAX_ATTEMPTS) {
      throw new AppError(
        'Limite de tentativas excedido. Solicite um novo código.',
        429,
        'OTP_MAX_ATTEMPTS',
      );
    }

    if (
      !user.passwordResetCodeHash ||
      !user.passwordResetExpiresAt ||
      user.passwordResetExpiresAt.getTime() < Date.now()
    ) {
      throw new AppError('Código expirado. Solicite um novo código.', 400, 'OTP_EXPIRED');
    }

    const isValid = verifyOtpCode(email, code, user.passwordResetCodeHash);
    if (!isValid) {
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordResetAttempts: { increment: 1 } },
      });
      throw new AppError('Código incorreto. Verifique o e-mail e tente novamente.', 400, 'INVALID_OTP_CODE');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        emailVerified: true,
        passwordResetCodeHash: null,
        passwordResetExpiresAt: null,
        passwordResetAttempts: 0,
      },
    });

    return {
      ok: true,
      message: 'Senha redefinida com sucesso! Já pode entrar com a nova senha.',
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
        emailVerified: true,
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
      emailVerified: user.emailVerified,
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
