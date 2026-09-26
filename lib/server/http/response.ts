import { NextResponse } from 'next/server';
import { AppError, ErrorCodes, ErrorCode } from '../utils/errors';
import { env } from '../config/env';

export function jsonOk<T>(data: T, message = 'OK', status = 200) {
  return NextResponse.json({ success: true, message, data }, { status });
}

export function jsonPaginated<T>(
  items: T[],
  meta: { page: number; limit: number; total: number },
  message = 'OK',
) {
  const totalPages = Math.max(1, Math.ceil(meta.total / meta.limit) || 1);
  return jsonOk(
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

export function jsonError(
  message: string,
  status = 400,
  errorCode: ErrorCode = ErrorCodes.INVALID_REQUEST,
  details?: unknown,
) {
  return NextResponse.json(
    {
      success: false,
      message,
      errorCode,
      ...(env.isProd ? {} : details !== undefined ? { details } : {}),
    },
    { status },
  );
}

export function handleRouteError(err: unknown) {
  if (err instanceof AppError) {
    return jsonError(err.message, err.statusCode, err.errorCode, err.details);
  }
  console.error('[api]', err instanceof Error ? err.message : err);
  return jsonError('Internal server error', 500, ErrorCodes.INTERNAL_SERVER_ERROR);
}
