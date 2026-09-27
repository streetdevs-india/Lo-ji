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
  jwtSecret: required('JWT_SECRET', 'dev-only-change-me-redeem-jwt-secret-32chars'),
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
  },

  whatsapp: {
    apiKey: optional('AISENSY_API_KEY'),
    campaignUrl: optional('AISENSY_CAMPAIGN_URL'),
    businessNumber: optional('WHATSAPP_BUSINESS_NUMBER', '919599741960'),
    enabled: bool('WHATSAPP_ENABLED', false),
  },

  razorpay: {
    keyId: optional('RAZORPAY_KEY_ID'),
    keySecret: optional('RAZORPAY_KEY_SECRET'),
    webhookSecret: optional('RAZORPAY_WEBHOOK_SECRET'),
  },

  admin: {
    email: optional('ADMIN_EMAIL', 'admin@redeem.app'),
    password: optional('ADMIN_PASSWORD', 'Admin@12345'),
  },

  outletDemo: {
    email: optional('OUTLET_EMAIL', 'outlet@redeem.app'),
    password: optional('OUTLET_PASSWORD', 'Outlet@12345'),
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
