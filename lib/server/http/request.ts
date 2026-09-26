import { NextRequest } from 'next/server';
import { ZodTypeAny } from 'zod';
import { fromZodError } from 'zod-validation-error';
import { AppError, ErrorCodes } from '../utils/errors';

export async function readJson<T = Record<string, unknown>>(req: NextRequest): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}

export function queryObject(req: NextRequest): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  req.nextUrl.searchParams.forEach((value, key) => {
    out[key] = value;
  });
  return out;
}

export function parseOrThrow<T>(schema: ZodTypeAny, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new AppError(
      fromZodError(result.error).message,
      400,
      ErrorCodes.INVALID_REQUEST,
      result.error.issues,
    );
  }
  return result.data as T;
}

export function clientIp(req: NextRequest): string | undefined {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    undefined
  );
}

/** Simple in-memory rate limit (per process). */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    throw new AppError('Too many requests', 429, ErrorCodes.RATE_LIMITED);
  }
}
