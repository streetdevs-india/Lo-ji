import { env } from '../../config/env';

type SendOtpResult = {
  provider: 'MSG91' | 'DEV';
  requestId?: string;
  /** Returned when SMS provider is not configured (shown in UI for testing) */
  debugOtp?: string;
};

/**
 * MSG91 SMS OTP integration.
 * If MSG91 env is missing, falls back to DEV mode and returns debugOtp
 * so signup/login still works on Render before SMS is wired.
 */
export async function sendOtpSms(mobile: string, otp: string): Promise<SendOtpResult> {
  const authKey = env.msg91.authKey || env.msg91.apiKey;
  const templateId = env.msg91.templateId;
  const allowDevFallback =
    !authKey || !templateId || env.otpDevFallback;

  if (!authKey || !templateId) {
    // Never leak OTP in production responses. Dev may use debugOtp for local testing.
    if (env.isProd && !env.otpDevFallback) {
      console.error(
        '[msg91] SMS not configured in production (MSG91_AUTH_KEY + MSG91_TEMPLATE_ID)',
      );
      return { provider: 'DEV' };
    }
    console.warn(
      `[msg91] not configured — DEV OTP for ${mobile.slice(0, 4)}**** (set MSG91_AUTH_KEY + MSG91_TEMPLATE_ID for SMS)`,
    );
    return { provider: 'DEV', debugOtp: otp };
  }

  const url = `https://control.msg91.com/api/v5/flow/`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      authkey: authKey,
    },
    body: JSON.stringify({
      template_id: templateId,
      short_url: '0',
      recipients: [
        {
          mobiles: mobile.startsWith('91') ? mobile : `91${mobile}`,
          otp,
          VAR1: otp,
        },
      ],
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    console.error('[msg91] send failed', response.status, text.slice(0, 200));
    if (allowDevFallback && !env.isProd) {
      console.warn('[msg91] falling back to DEV OTP after provider error');
      return { provider: 'DEV', debugOtp: otp };
    }
    throw new Error(`MSG91 send failed: ${response.status}`);
  }

  const data = (await response.json().catch(() => ({}))) as { request_id?: string };
  return { provider: 'MSG91', requestId: data.request_id };
}

export type Msg91WidgetVerified = {
  identifier: string;
  raw: Record<string, unknown>;
};

/** Validate JWT from OTP Widget after client-side verifyOtp success. */
export async function verifyWidgetAccessToken(
  accessToken: string,
): Promise<Msg91WidgetVerified> {
  const authKey = env.msg91.authKey || env.msg91.apiKey;
  if (!authKey) {
    throw new Error('MSG91_AUTH_KEY is required for widget token verification');
  }
  const token = accessToken.trim();
  if (!token) throw new Error('Missing MSG91 access token');

  const response = await fetch(
    'https://control.msg91.com/api/v5/widget/verifyAccessToken',
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        authkey: authKey,
        'access-token': token,
      }),
    },
  );

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const msg =
      (typeof data.message === 'string' && data.message) ||
      `MSG91 verifyAccessToken failed (${response.status})`;
    throw new Error(msg);
  }

  const type = String(data.type ?? '').toLowerCase();
  const identifier =
    (typeof data.message === 'string' && data.message.trim()) ||
    (typeof data.identifier === 'string' && data.identifier.trim()) ||
    '';

  if (type && type !== 'success' && !identifier) {
    throw new Error('MSG91 token verification failed');
  }
  if (!identifier) {
    throw new Error('MSG91 token did not return a verified identifier');
  }

  return { identifier, raw: data };
}
