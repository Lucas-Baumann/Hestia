import { describe, expect, it } from 'vitest';
import {
  generateOtpCode,
  getOtpExpirationDate,
  getResendCooldownRemainingSeconds,
  hashOtpCode,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TTL_MINUTES,
  verifyOtpCode,
} from '../src/lib/otp.js';

describe('OTP email verification helpers', () => {
  it('generates a 6-digit numeric code', () => {
    const code = generateOtpCode();
    expect(code).toMatch(/^\d{6}$/);
  });

  it('hashes and verifies matching email + code case-insensitively', () => {
    const code = '482913';
    const hash = hashOtpCode('User@Example.COM', code);

    expect(verifyOtpCode('user@example.com', code, hash)).toBe(true);
    expect(verifyOtpCode('user@example.com', '482914', hash)).toBe(false);
    expect(verifyOtpCode('other@example.com', code, hash)).toBe(false);
  });

  it('computes OTP expiration based on TTL', () => {
    const now = new Date('2026-12-02T12:00:00.000Z');
    const exp = getOtpExpirationDate(now);
    expect(exp.getTime() - now.getTime()).toBe(OTP_TTL_MINUTES * 60 * 1000);
  });

  it('computes resend cooldown remaining seconds accurately', () => {
    const sentAt = new Date('2026-12-02T12:00:00.000Z');
    const after10s = new Date('2026-12-02T12:00:10.000Z');
    const afterCooldown = new Date(
      sentAt.getTime() + (OTP_RESEND_COOLDOWN_SECONDS + 5) * 1000,
    );

    expect(getResendCooldownRemainingSeconds(sentAt, after10s)).toBe(
      OTP_RESEND_COOLDOWN_SECONDS - 10,
    );
    expect(getResendCooldownRemainingSeconds(sentAt, afterCooldown)).toBe(0);
    expect(getResendCooldownRemainingSeconds(null, after10s)).toBe(0);
  });
});
