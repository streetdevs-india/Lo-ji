import { OtpPurpose } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../models/prisma';
import { sendOtpSms } from '../integrations/msg91/client';
import { sendOtpEmail } from '../integrations/email/client';
import {
  generateOtp,
  hashSecret,
  normalizeMobile,
  verifySecret,
} from '../utils/crypto';
import { AppError, ErrorCodes } from '../utils/errors';

export async function requestOtp(input: {
  mobile: string;
  purpose: OtpPurpose;
  ipAddress?: string;
  email?: string | null;
  fullName?: string | null;
  /** Skip SMS — email channel signup */
  emailOnly?: boolean;
  /** Phone channel — SMS only, never email OTP */
  smsOnly?: boolean;
}) {
  const mobile = normalizeMobile(input.mobile);
  const email = input.email?.trim().toLowerCase() || null;
  const smsOnly = Boolean(input.smsOnly) && !input.emailOnly;
  const windowStart = new Date(Date.now() - env.otp.requestWindowSeconds * 1000);

  const recentCount = await prisma.otpVerification.count({
    where: {
      mobile,
      purpose: input.purpose,
      createdAt: { gte: windowStart },
    },
  });

  if (recentCount >= env.otp.maxRequestsPerWindow) {
    throw new AppError(
      'OTP request limit exceeded. Please try again later.',
      429,
      ErrorCodes.OTP_LIMIT_EXCEEDED,
    );
  }

  const latest = await prisma.otpVerification.findFirst({
    where: { mobile, purpose: input.purpose },
    orderBy: { createdAt: 'desc' },
  });

  if (latest) {
    const elapsed = (Date.now() - latest.createdAt.getTime()) / 1000;
    if (elapsed < env.otp.resendCooldownSeconds) {
      throw new AppError(
        `Please wait ${Math.ceil(env.otp.resendCooldownSeconds - elapsed)}s before resending OTP`,
        429,
        ErrorCodes.OTP_LIMIT_EXCEEDED,
      );
    }
  }

  // Resolve email for delivery (skipped entirely for smsOnly / phone channel)
  let deliveryEmail = smsOnly ? null : email;
  if (!deliveryEmail && !smsOnly) {
    const existing = await prisma.user.findUnique({
      where: { mobile },
      select: { email: true, fullName: true },
    });
    deliveryEmail = existing?.email?.trim().toLowerCase() || null;
  }

  if (
    !smsOnly &&
    (input.purpose === 'SIGNUP' || input.emailOnly) &&
    !deliveryEmail
  ) {
    throw new AppError(
      'Email is required to send signup OTP',
      400,
      ErrorCodes.INVALID_REQUEST,
    );
  }

  const otp = generateOtp(6);
  const otpHash = await hashSecret(otp);
  const expiresAt = new Date(Date.now() + env.otp.expirySeconds * 1000);

  await prisma.otpVerification.create({
    data: {
      mobile,
      otpHash,
      purpose: input.purpose,
      expiresAt,
      ipAddress: input.ipAddress,
    },
  });

  const channels: string[] = [];
  let debugOtp: string | undefined;
  let emailError: string | undefined;

  if (deliveryEmail && !smsOnly) {
    const mail = await sendOtpEmail({
      to: deliveryEmail,
      otp,
      purpose: input.purpose,
      fullName: input.fullName,
    });
    if (mail.emailed) {
      channels.push(mail.provider || 'email');
    } else {
      emailError = mail.error;
      if (input.purpose === 'SIGNUP' || input.emailOnly) {
        throw new AppError(
          `Could not send OTP email: ${mail.error || 'email provider failed'}`,
          502,
          ErrorCodes.INTERNAL_SERVER_ERROR,
        );
      }
    }
  }

  if (!input.emailOnly) {
    const sendResult = await sendOtpSms(mobile, otp);
    channels.push(sendResult.provider);
    const emailDelivered = channels.some(
      (c) =>
        c === 'brevo' ||
        c.includes('gmail') ||
        c.includes('resend') ||
        c === 'email',
    );
    if (sendResult.debugOtp && !emailDelivered) debugOtp = sendResult.debugOtp;
  }

  const emailDelivered = channels.some(
    (c) =>
      c === 'brevo' ||
      c.includes('gmail') ||
      c.includes('resend') ||
      c === 'email',
  );

  if (!channels.length && !debugOtp && emailError) {
    throw new AppError(
      `Could not send OTP: ${emailError}`,
      502,
      ErrorCodes.INTERNAL_SERVER_ERROR,
    );
  }

  return {
    mobile,
    email: deliveryEmail || undefined,
    expiresIn: env.otp.expirySeconds,
    resendCooldown: env.otp.resendCooldownSeconds,
    provider: channels.join('+') || (emailDelivered ? 'email' : 'none'),
    emailed: emailDelivered,
    // Never leak OTP in production responses
    ...(!env.isProd && debugOtp ? { debugOtp } : {}),
  };
}

export async function verifyOtp(input: {
  mobile: string;
  otp: string;
  purpose: OtpPurpose;
}) {
  const mobile = normalizeMobile(input.mobile);

  const record = await prisma.otpVerification.findFirst({
    where: {
      mobile,
      purpose: input.purpose,
      verifiedAt: null,
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!record) {
    throw new AppError('OTP not found. Request a new one.', 400, ErrorCodes.OTP_INVALID);
  }

  if (record.expiresAt.getTime() < Date.now()) {
    throw new AppError('OTP has expired', 400, ErrorCodes.OTP_EXPIRED);
  }

  if (record.attempts >= env.otp.maxAttempts) {
    throw new AppError('OTP attempt limit exceeded', 429, ErrorCodes.OTP_LIMIT_EXCEEDED);
  }

  const valid = await verifySecret(record.otpHash, input.otp);
  if (!valid) {
    await prisma.otpVerification.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    });
    throw new AppError('Invalid OTP', 400, ErrorCodes.OTP_INVALID);
  }

  await prisma.otpVerification.update({
    where: { id: record.id },
    data: { verifiedAt: new Date() },
  });

  return { mobile, otpId: record.id };
}
