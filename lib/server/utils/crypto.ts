import { randomBytes, createHash, createHmac, timingSafeEqual } from 'crypto';
import argon2 from 'argon2';
import { buildRedeemQrPayload as buildQr } from '@/lib/offer-rules';

function randomFromAlphabet(alphabet: string, length: number): string {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i]! % alphabet.length];
  }
  return out;
}

const COUPON_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateOtp(length = 6): string {
  const max = 10 ** length;
  const num = randomBytes(4).readUInt32BE(0) % max;
  return String(num).padStart(length, '0');
}

export async function hashSecret(value: string): Promise<string> {
  return argon2.hash(value, { type: argon2.argon2id });
}

export async function verifySecret(hash: string, value: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, value);
  } catch {
    return false;
  }
}

export function generateQrToken(): string {
  return randomBytes(32).toString('base64url');
}

export function generateCustomerCouponCode(prefix = 'RD'): string {
  const clean = prefix
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 8) || 'RD';
  return `${clean}-${randomFromAlphabet(COUPON_ALPHABET, 8)}`;
}

export function generateCouponCode(prefix = 'OFFER'): string {
  const clean =
    prefix
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '')
      .slice(0, 8) || 'OFFER';
  return `${clean}-${randomFromAlphabet(COUPON_ALPHABET, 6)}`;
}

export const buildRedeemQrPayload = buildQr;

export function extractQrToken(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{')) return trimmed;
  try {
    const parsed = JSON.parse(trimmed) as { t?: string };
    if (parsed?.t && typeof parsed.t === 'string') return parsed.t;
  } catch {
    /* fall through */
  }
  return trimmed;
}

/** Marketing / poster QR — not a customer claim token */
export function isOutletOfferQr(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{')) return false;
  try {
    const parsed = JSON.parse(trimmed) as {
      kind?: string
      t?: string
      code?: string
    };
    if (parsed?.kind === 'outlet_offer') return true;
    if (!parsed?.t && typeof parsed?.code === 'string') return true;
  } catch {
    return false;
  }
  return false;
}

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function hmacSha256(secret: string, payload: string): string {
  return createHmac('sha256', secret).update(payload).digest('hex');
}

export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function maskMobile(mobile: string): string {
  const digits = mobile.replace(/\D/g, '');
  if (digits.length < 4) return '****';
  return `${digits.slice(0, 2)}${'*'.repeat(Math.max(0, digits.length - 4))}${digits.slice(-2)}`;
}

export function normalizeMobile(mobile: string): string {
  const digits = mobile.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.startsWith('0') && digits.length === 11) return `91${digits.slice(1)}`;
  if (digits.startsWith('91') && digits.length === 12) return digits;
  return digits;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function addDuration(from: Date, value: number, unit: 'DAY' | 'MONTH' | 'YEAR'): Date {
  const d = new Date(from);
  if (unit === 'DAY') d.setDate(d.getDate() + value);
  if (unit === 'MONTH') d.setMonth(d.getMonth() + value);
  if (unit === 'YEAR') d.setFullYear(d.getFullYear() + value);
  return d;
}

export function parsePagination(query: Record<string, unknown>) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}
