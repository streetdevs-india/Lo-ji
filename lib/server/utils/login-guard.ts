import { AppError, ErrorCodes } from './errors';

type AttemptBucket = {
  fails: number;
  lockedUntil: number;
  windowStart: number;
};

/** In-memory login lockout (per process). Key = role:identifier */
const attempts = new Map<string, AttemptBucket>();

const WINDOW_MS = 15 * 60_000;
const LOCK_MS = 15 * 60_000;

export type LoginGuardPolicy = {
  /** Failed attempts before lock */
  maxFails: number;
  windowMs?: number;
  lockMs?: number;
};

const DEFAULTS: Required<LoginGuardPolicy> = {
  maxFails: 5,
  windowMs: WINDOW_MS,
  lockMs: LOCK_MS,
};

function bucketKey(scope: string, id: string) {
  return `${scope}:${id.toLowerCase()}`;
}

/** Throw if this identity is currently locked out. */
export function assertLoginAllowed(
  scope: string,
  id: string,
  policy: LoginGuardPolicy = {},
) {
  const { lockMs } = { ...DEFAULTS, ...policy };
  const key = bucketKey(scope, id);
  const b = attempts.get(key);
  if (!b) return;
  if (b.lockedUntil > Date.now()) {
    const mins = Math.max(1, Math.ceil((b.lockedUntil - Date.now()) / 60_000));
    throw new AppError(
      `Too many failed attempts. Try again in ${mins} minute(s).`,
      429,
      ErrorCodes.RATE_LIMITED,
    );
  }
  // Lock expired — allow retry (bucket may still count fails in window)
  if (b.lockedUntil > 0 && b.lockedUntil <= Date.now()) {
    attempts.delete(key);
  }
  void lockMs;
}

/** Record a failed password/OTP login. Locks after maxFails in window. */
export function recordLoginFailure(
  scope: string,
  id: string,
  policy: LoginGuardPolicy = {},
) {
  const { maxFails, windowMs, lockMs } = { ...DEFAULTS, ...policy };
  const key = bucketKey(scope, id);
  const now = Date.now();
  let b = attempts.get(key);
  if (!b || now - b.windowStart > windowMs) {
    b = { fails: 0, lockedUntil: 0, windowStart: now };
    attempts.set(key, b);
  }
  b.fails += 1;
  if (b.fails >= maxFails) {
    b.lockedUntil = now + lockMs;
    throw new AppError(
      `Too many failed attempts. Account locked for ${Math.ceil(lockMs / 60_000)} minutes.`,
      429,
      ErrorCodes.RATE_LIMITED,
    );
  }
}

/** Clear failures after successful login. */
export function clearLoginFailures(scope: string, id: string) {
  attempts.delete(bucketKey(scope, id));
}
