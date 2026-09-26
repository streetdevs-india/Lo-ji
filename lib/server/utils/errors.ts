export const ErrorCodes = {
  INVALID_REQUEST: 'INVALID_REQUEST',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  USER_NOT_FOUND: 'USER_NOT_FOUND',
  OTP_EXPIRED: 'OTP_EXPIRED',
  OTP_INVALID: 'OTP_INVALID',
  OTP_LIMIT_EXCEEDED: 'OTP_LIMIT_EXCEEDED',
  COUPON_NOT_FOUND: 'COUPON_NOT_FOUND',
  COUPON_EXPIRED: 'COUPON_EXPIRED',
  COUPON_ALREADY_REDEEMED: 'COUPON_ALREADY_REDEEMED',
  COUPON_DISABLED: 'COUPON_DISABLED',
  COUPON_NOT_AVAILABLE_AT_OUTLET: 'COUPON_NOT_AVAILABLE_AT_OUTLET',
  COUPON_LIMIT_REACHED: 'COUPON_LIMIT_REACHED',
  MEMBERSHIP_REQUIRED: 'MEMBERSHIP_REQUIRED',
  MEMBERSHIP_EXPIRED: 'MEMBERSHIP_EXPIRED',
  PAYMENT_FAILED: 'PAYMENT_FAILED',
  PAYMENT_VERIFICATION_FAILED: 'PAYMENT_VERIFICATION_FAILED',
  OUTLET_NOT_FOUND: 'OUTLET_NOT_FOUND',
  OUTLET_SUSPENDED: 'OUTLET_SUSPENDED',
  DUPLICATE_REQUEST: 'DUPLICATE_REQUEST',
  INTERNAL_SERVER_ERROR: 'INTERNAL_SERVER_ERROR',
  NOT_FOUND: 'NOT_FOUND',
  RATE_LIMITED: 'RATE_LIMITED',
  CONFLICT: 'CONFLICT',
} as const;

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly errorCode: ErrorCode;
  public readonly details?: unknown;
  public readonly isOperational = true;

  constructor(
    message: string,
    statusCode = 400,
    errorCode: ErrorCode = ErrorCodes.INVALID_REQUEST,
    details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.details = details;
  }
}

export function success<T>(data: T, message = 'OK') {
  return { success: true as const, message, data };
}

export function paginated<T>(
  items: T[],
  meta: { page: number; limit: number; total: number },
  message = 'OK',
) {
  const totalPages = Math.max(1, Math.ceil(meta.total / meta.limit));
  return success(
    {
      items,
      page: meta.page,
      limit: meta.limit,
      total: meta.total,
      totalPages,
    },
    message,
  );
}
