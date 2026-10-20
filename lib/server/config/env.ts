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

/** Public site origin for emails / redirects (never leave prod on localhost). */
function resolveFrontendUrl(): string {
  const candidates = [
    process.env.FRONTEND_URL,
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.RENDER_EXTERNAL_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : '',
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
  ]
  for (const raw of candidates) {
    const v = (raw || '').trim()
    if (!v) continue
    const withProtocol = /^https?:\/\//i.test(v) ? v : `https://${v}`
    const origin = withProtocol.replace(/\/$/, '')
    // Skip localhost when another host candidate might exist later only if
    // we already found a non-local — prefer first non-empty; if first is
    // localhost in production, keep looking.
    const isLocal = /localhost|127\.0\.0\.1/i.test(origin)
    if (isLocal && optional('NODE_ENV', 'development') === 'production') {
      continue
    }
    return origin
  }
  return 'http://localhost:3000'
}

export const env = {
  nodeEnv: optional('NODE_ENV', 'development'),
  isProd: optional('NODE_ENV', 'development') === 'production',
  /** Lazy — avoid crashing module import during Next build collect */
  get databaseUrl() {
    // MongoDB Atlas (Prisma). Falls back to legacy Neon DATABASE_URL only if set.
    return required('MONGODB_URI', process.env.DATABASE_URL)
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
  get frontendUrl() {
    return resolveFrontendUrl()
  },
  /** Outlet partner login page — used in approval / reset emails */
  get outletLoginUrl() {
    return `${resolveFrontendUrl()}/outlet/login`
  },
  /** Leave empty in production for host-only cookies (recommended on Render) */
  cookieDomain: optional('COOKIE_DOMAIN', ''),
  cookieName: optional('COOKIE_NAME', 'redeem_session'),
  adminCookieName: optional('ADMIN_COOKIE_NAME', 'redeem_admin_session'),
  outletCookieName: optional('OUTLET_COOKIE_NAME', 'redeem_outlet_session'),

  /** Security / integrations — always from env, never hardcode secrets in code */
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
  /** Dev-only OTP fallbacks — must stay false/unset in production */
  get otpDevFallback() {
    return (
      bool('OTP_DEV_FALLBACK', false) || bool('ALLOW_DEV_OTP', false)
    )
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
