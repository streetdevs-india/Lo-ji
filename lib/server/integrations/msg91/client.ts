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
    !authKey ||
    !templateId ||
    process.env.OTP_DEV_FALLBACK === 'true' ||
    process.env.ALLOW_DEV_OTP === 'true';

  if (!authKey || !templateId) {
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
    if (allowDevFallback || process.env.OTP_DEV_FALLBACK === 'true') {
      console.warn('[msg91] falling back to DEV OTP after provider error');
      return { provider: 'DEV', debugOtp: otp };
    }
    throw new Error(`MSG91 send failed: ${response.status}`);
  }

  const data = (await response.json().catch(() => ({}))) as { request_id?: string };
  return { provider: 'MSG91', requestId: data.request_id };
}
