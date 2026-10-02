function required(key: string, fallback?: string): string {
  const value = process.env[key] ?? fallback;
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function optional(key: string, fallback = ''): string {
  return process.env[key] ?? fallback;
}

function bool(key: string, fallback = false): boolean {
  const raw = process.env[key];
  if (raw === undefined) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(raw.toLowerCase());
}

function int(key: string, fallback: number): number {
  const raw = process.env[key];
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : fallback;
}

export const env = {
  nodeEnv: optional('NODE_ENV', 'development'),
  isProd: optional('NODE_ENV', 'development') === 'production',
  /** Lazy — avoid crashing module import during Next build collect */
  get databaseUrl() {
    return required('DATABASE_URL')
  },
  jwtSecret: (() => {
    const value = process.env.JWT_SECRET;
    if (value) return value;
    if (optional('NODE_ENV', 'development') === 'production') {
      throw new Error('JWT_SECRET is required in production');
    }
    return 'dev-only-change-me-redeem-jwt-secret-32chars';
  })(),
  jwtExpiresIn: optional('JWT_EXPIRES_IN', '7d'),
  frontendUrl: optional('FRONTEND_URL', 'http://localhost:3000'),
  /** Leave empty in production for host-only cookies (recommended on Render) */
  cookieDomain: optional('COOKIE_DOMAIN', ''),
  cookieName: optional('COOKIE_NAME', 'redeem_session'),
  adminCookieName: optional('ADMIN_COOKIE_NAME', 'redeem_admin_session'),
  outletCookieName: optional('OUTLET_COOKIE_NAME', 'redeem_outlet_session'),

  msg91: {
    apiKey: optional('MSG91_API_KEY'),
    authKey: optional('MSG91_AUTH_KEY'),
    templateId: optional('MSG91_TEMPLATE_ID'),
    senderId: optional('MSG91_SENDER_ID', 'REDEEM'),
    /** OTP Widget (client init + server verifyAccessToken) */
    widgetId: optional('MSG91_WIDGET_ID'),
    widgetTokenAuth: optional('MSG91_WIDGET_TOKEN_AUTH'),
  },
  get msg91WidgetEnabled() {
    return Boolean(env.msg91.widgetId && env.msg91.widgetTokenAuth)
  },

  whatsapp: {
    apiKey: optional('AISENSY_API_KEY'),
    campaignUrl: optional('AISENSY_CAMPAIGN_URL'),
    businessNumber: optional('WHATSAPP_BUSINESS_NUMBER', '917082171035'),
    enabled: bool('WHATSAPP_ENABLED', false),
  },

  razorpay: {
    keyId: optional('RAZORPAY_KEY_ID'),
    keySecret: optional('RAZORPAY_KEY_SECRET'),
    webhookSecret: optional('RAZORPAY_WEBHOOK_SECRET'),
  },

  admin: {
    email: optional('ADMIN_EMAIL'),
    password: optional('ADMIN_PASSWORD'),
  },

  outletDemo: {
    email: optional('OUTLET_EMAIL'),
    password: optional('OUTLET_PASSWORD'),
  },

  otp: {
    expirySeconds: int('OTP_EXPIRY_SECONDS', 300),
    resendCooldownSeconds: int('OTP_RESEND_COOLDOWN_SECONDS', 60),
    maxAttempts: int('OTP_MAX_ATTEMPTS', 5),
    maxRequestsPerWindow: int('OTP_MAX_REQUESTS_PER_WINDOW', 3),
    requestWindowSeconds: int('OTP_REQUEST_WINDOW_SECONDS', 900),
  },
}

export type Env = typeof env;
