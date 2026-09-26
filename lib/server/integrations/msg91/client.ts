import { env } from '../../config/env';

type SendOtpResult = {
  provider: 'MSG91' | 'DEV';
  requestId?: string;
  /** Only returned in non-production when MSG91 is not configured */
  debugOtp?: string;
};

/**
 * MSG91 SMS OTP integration.
 * Credentials never leave the server.
 */
export async function sendOtpSms(mobile: string, otp: string): Promise<SendOtpResult> {
  const authKey = env.msg91.authKey || env.msg91.apiKey;
  const templateId = env.msg91.templateId;

  if (!authKey || !templateId) {
    if (env.isProd) {
      throw new Error('MSG91 is not configured');
    }
    console.info(`[msg91:dev] OTP for ${mobile.slice(0, 4)}**** → (hidden)`);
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
    console.error('[msg91] send failed', response.status);
    throw new Error(`MSG91 send failed: ${response.status} ${text.slice(0, 200)}`);
  }

  const data = (await response.json().catch(() => ({}))) as { request_id?: string };
  return { provider: 'MSG91', requestId: data.request_id };
}
