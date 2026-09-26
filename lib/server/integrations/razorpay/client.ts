import crypto from 'crypto';
import Razorpay from 'razorpay';
import { env } from '../../config/env';
import { AppError, ErrorCodes } from '../../utils/errors';
import { safeEqual } from '../../utils/crypto';

let client: Razorpay | null = null;

export function getRazorpayClient(): Razorpay {
  if (!env.razorpay.keyId || !env.razorpay.keySecret) {
    throw new AppError(
      'Razorpay is not configured',
      503,
      ErrorCodes.PAYMENT_FAILED,
    );
  }
  if (!client) {
    client = new Razorpay({
      key_id: env.razorpay.keyId,
      key_secret: env.razorpay.keySecret,
    });
  }
  return client;
}

export async function createRazorpayOrder(input: {
  amountPaise: number;
  currency?: string;
  receipt: string;
  notes?: Record<string, string>;
}) {
  const rzp = getRazorpayClient();
  const order = await rzp.orders.create({
    amount: input.amountPaise,
    currency: input.currency ?? 'INR',
    receipt: input.receipt,
    notes: input.notes,
  });
  return order;
}

export function verifyPaymentSignature(input: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  if (!env.razorpay.keySecret) return false;
  const payload = `${input.orderId}|${input.paymentId}`;
  const expected = crypto
    .createHmac('sha256', env.razorpay.keySecret)
    .update(payload)
    .digest('hex');
  return safeEqual(expected, input.signature);
}

export function verifyWebhookSignature(rawBody: string, signature: string): boolean {
  if (!env.razorpay.webhookSecret) return false;
  const expected = crypto
    .createHmac('sha256', env.razorpay.webhookSecret)
    .update(rawBody)
    .digest('hex');
  return safeEqual(expected, signature);
}
