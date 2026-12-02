import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';

export const OTP_TTL_MINUTES = 15;
export const OTP_RESEND_COOLDOWN_SECONDS = 45;
export const OTP_MAX_ATTEMPTS = 5;

export function generateOtpCode(): string {
  return randomInt(100000, 1000000).toString();
}

export function hashOtpCode(email: string, code: string): string {
  return createHmac('sha256', env.JWT_SECRET)
    .update(`${email.trim().toLowerCase()}:${code.trim()}`)
    .digest('hex');
}

export function verifyOtpCode(email: string, code: string, expectedHash: string): boolean {
  const actualHash = hashOtpCode(email, code);
  const actualBuf = Buffer.from(actualHash, 'hex');
  const expectedBuf = Buffer.from(expectedHash, 'hex');

  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }

  return timingSafeEqual(actualBuf, expectedBuf);
}

export function getOtpExpirationDate(from = new Date()): Date {
  return new Date(from.getTime() + OTP_TTL_MINUTES * 60 * 1000);
}

export function getResendCooldownRemainingSeconds(
  lastSentAt: Date | null | undefined,
  now = new Date(),
): number {
  if (!lastSentAt) return 0;
  const elapsedSeconds = Math.floor((now.getTime() - lastSentAt.getTime()) / 1000);
  const remaining = OTP_RESEND_COOLDOWN_SECONDS - elapsedSeconds;
  return remaining > 0 ? remaining : 0;
}
