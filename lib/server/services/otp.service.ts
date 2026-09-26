import { OtpPurpose } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../models/prisma';
import { sendOtpSms } from '../integrations/msg91/client';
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
}) {
  const mobile = normalizeMobile(input.mobile);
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

  const sendResult = await sendOtpSms(mobile, otp);

  return {
    mobile,
    expiresIn: env.otp.expirySeconds,
    resendCooldown: env.otp.resendCooldownSeconds,
    provider: sendResult.provider,
    ...(sendResult.debugOtp ? { debugOtp: sendResult.debugOtp } : {}),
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
