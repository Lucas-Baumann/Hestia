import { env } from '../config/env.js';
import { AppError } from './errors.js';
import { OTP_TTL_MINUTES } from './otp.js';

export interface SendVerificationEmailParams {
  to: string;
  name: string;
  code: string;
}

export interface SendVerificationEmailResult {
  delivered: boolean;
  provider: 'resend' | 'console';
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildVerificationEmailHtml(name: string, code: string): string {
  const safeName = escapeHtml(name.split(' ')[0] || name);
  const formattedCode = `${code.slice(0, 3)} ${code.slice(3)}`;

  return `
<!DOCTYPE html>
<html lang="pt-BR">
  <body style="margin:0;padding:24px;background-color:#09090B;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#F4F4F5;">
    <table width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto;background-color:#18181B;border:1px solid #27272A;border-radius:16px;overflow:hidden;">
      <tr>
        <td style="padding:28px 28px 16px 28px;border-bottom:1px solid #27272A;">
          <div style="font-size:20px;font-weight:700;color:#F4F4F5;letter-spacing:-0.02em;">
            <span style="color:#DC2626;">●</span> Hestia
          </div>
          <div style="font-size:13px;color:#A1A1AA;margin-top:4px;">
            Confirmação de e-mail
          </div>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <p style="margin:0 0 14px 0;font-size:15px;line-height:1.5;color:#F4F4F5;">
            Olá, <strong>${safeName}</strong>!
          </p>
          <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#A1A1AA;">
            Use o código de 6 dígitos abaixo para confirmar seu e-mail e liberar sua conta no Hestia:
          </p>
          <div style="background-color:#09090B;border:1px solid #DC2626;border-radius:12px;padding:18px;text-align:center;margin:0 0 20px 0;">
            <span style="font-size:32px;font-weight:800;letter-spacing:0.25em;color:#F4F4F5;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">
              ${formattedCode}
            </span>
          </div>
          <p style="margin:0;font-size:12px;line-height:1.5;color:#71717A;">
            Este código expira em <strong>${OTP_TTL_MINUTES} minutos</strong>. Se você não solicitou este cadastro, pode ignorar este e-mail com segurança.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`.trim();
}

export async function sendVerificationEmail({
  to,
  name,
  code,
}: SendVerificationEmailParams): Promise<SendVerificationEmailResult> {
  if (!env.RESEND_API_KEY) {
    if (env.NODE_ENV === 'production') {
      throw new AppError(
        'Serviço de envio de e-mail não configurado no servidor (RESEND_API_KEY ausente).',
        503,
        'EMAIL_SERVICE_NOT_CONFIGURED',
      );
    }

    if (env.NODE_ENV !== 'test') {
      // eslint-disable-next-line no-console
      console.log(`\n[Hestia Email DEV] Código de verificação para ${to}: ${code}\n`);
    }

    return { delivered: false, provider: 'console' };
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [to],
      subject: `${code} é o seu código de verificação do Hestia`,
      html: buildVerificationEmailHtml(name, code),
      text: `Olá, ${name}! Seu código de verificação do Hestia é: ${code}. Ele expira em ${OTP_TTL_MINUTES} minutos.`,
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => '');
    throw new AppError(
      `Não foi possível enviar o e-mail de verificação. Verifique o endereço informado ou tente novamente.${errorBody ? '' : ''}`,
      502,
      'EMAIL_DELIVERY_FAILED',
    );
  }

  return { delivered: true, provider: 'resend' };
}

export async function sendPasswordResetEmail({
  to,
  name,
  code,
}: SendVerificationEmailParams): Promise<SendVerificationEmailResult> {
  if (!env.RESEND_API_KEY) {
    if (env.NODE_ENV === 'production') {
      throw new AppError(
        'Serviço de envio de e-mail não configurado no servidor (RESEND_API_KEY ausente).',
        503,
        'EMAIL_SERVICE_NOT_CONFIGURED',
      );
    }

    if (env.NODE_ENV !== 'test') {
      // eslint-disable-next-line no-console
      console.log(`\n[Hestia Email DEV] Código de redefinição de senha para ${to}: ${code}\n`);
    }

    return { delivered: false, provider: 'console' };
  }

  const safeName = escapeHtml(name.split(' ')[0] || name);
  const formattedCode = `${code.slice(0, 3)} ${code.slice(3)}`;

  const html = `
<!DOCTYPE html>
<html lang="pt-BR">
  <body style="margin:0;padding:24px;background-color:#09090B;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#F4F4F5;">
    <table width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto;background-color:#18181B;border:1px solid #27272A;border-radius:16px;overflow:hidden;">
      <tr>
        <td style="padding:28px 28px 16px 28px;border-bottom:1px solid #27272A;">
          <div style="font-size:20px;font-weight:700;color:#F4F4F5;letter-spacing:-0.02em;">
            <span style="color:#DC2626;">●</span> Hestia
          </div>
          <div style="font-size:13px;color:#A1A1AA;margin-top:4px;">
            Redefinição de senha
          </div>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <p style="margin:0 0 14px 0;font-size:15px;line-height:1.5;color:#F4F4F5;">
            Olá, <strong>${safeName}</strong>!
          </p>
          <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#A1A1AA;">
            Use o código de 6 dígitos abaixo para criar uma nova senha no Hestia:
          </p>
          <div style="background-color:#09090B;border:1px solid #DC2626;border-radius:12px;padding:18px;text-align:center;margin:0 0 20px 0;">
            <span style="font-size:32px;font-weight:800;letter-spacing:0.25em;color:#F4F4F5;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">
              ${formattedCode}
            </span>
          </div>
          <p style="margin:0;font-size:12px;line-height:1.5;color:#71717A;">
            Este código expira em <strong>${OTP_TTL_MINUTES} minutos</strong>. Se você não pediu para trocar sua senha, ignore este e-mail.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`.trim();

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [to],
      subject: `${code} é o seu código para redefinir a senha no Hestia`,
      html,
      text: `Olá, ${name}! Seu código para redefinir a senha no Hestia é: ${code}. Ele expira em ${OTP_TTL_MINUTES} minutos.`,
    }),
  });

  if (!response.ok) {
    throw new AppError(
      'Não foi possível enviar o e-mail de redefinição de senha. Tente novamente.',
      502,
      'EMAIL_DELIVERY_FAILED',
    );
  }

  return { delivered: true, provider: 'resend' };
}
