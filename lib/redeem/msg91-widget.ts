/** MSG91 OTP Widget (client-side) — custom UI via exposeMethods */

const SCRIPT_URLS = [
  'https://verify.msg91.com/otp-provider.js',
  'https://verify.phone91.com/otp-provider.js',
]

export type Msg91WidgetConfig = {
  widgetId: string
  tokenAuth: string
}

type Msg91SuccessPayload = {
  token?: string
  access_token?: string
  'access-token'?: string
  message?: string
}

declare global {
  interface Window {
    initSendOTP?: (configuration: Record<string, unknown>) => void
    sendOtp?: (
      identifier: string,
      success?: (data: unknown) => void,
      failure?: (error: unknown) => void,
    ) => void
    verifyOtp?: (
      otp: string | number,
      success?: (data: Msg91SuccessPayload) => void,
      failure?: (error: unknown) => void,
      reqId?: string,
    ) => void
    retryOtp?: (
      channel: string | null,
      success?: (data: unknown) => void,
      failure?: (error: unknown) => void,
      reqId?: string,
    ) => void
  }
}

let scriptPromise: Promise<void> | null = null
let initPromise: Promise<void> | null = null
let activeConfigKey = ''

function ensureCaptchaMount(): HTMLElement {
  let el = document.getElementById('msg91-captcha')
  if (el) return el
  el = document.createElement('div')
  el.id = 'msg91-captcha'
  el.setAttribute('aria-hidden', 'true')
  el.style.cssText = 'min-height:0;width:100%;max-width:360px;margin:0 auto;'
  // Fallback only if modal mount not painted yet
  document.body.appendChild(el)
  return el
}

function loadScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'))
  if (scriptPromise) return scriptPromise

  scriptPromise = new Promise((resolve, reject) => {
    let i = 0
    const attempt = () => {
      const url = SCRIPT_URLS[i]
      if (!url) {
        reject(new Error('Failed to load MSG91 OTP script'))
        return
      }
      const existing = document.querySelector(`script[src="${url}"]`)
      if (existing) {
        resolve()
        return
      }
      const s = document.createElement('script')
      s.src = url
      s.async = true
      s.onload = () => resolve()
      s.onerror = () => {
        i++
        attempt()
      }
      document.head.appendChild(s)
    }
    attempt()
  })

  return scriptPromise
}

export function extractMsg91AccessToken(data: Msg91SuccessPayload | unknown): string | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Msg91SuccessPayload
  const raw =
    d.token ||
    d.access_token ||
    d['access-token'] ||
    (typeof d.message === 'string' && d.message.includes('.') ? d.message : null)
  return typeof raw === 'string' && raw.trim().length > 20 ? raw.trim() : null
}

export async function ensureMsg91Widget(config: Msg91WidgetConfig): Promise<void> {
  const key = `${config.widgetId}:${config.tokenAuth}`
  if (initPromise && activeConfigKey === key) return initPromise

  activeConfigKey = key
  initPromise = (async () => {
    ensureCaptchaMount()
    await loadScript()
    if (typeof window.initSendOTP !== 'function') {
      throw new Error('MSG91 widget script did not load')
    }

    await new Promise<void>((resolve, reject) => {
      try {
        // Captcha container must exist before init (MSG91 appendChild)
        ensureCaptchaMount()
        window.initSendOTP!({
          widgetId: config.widgetId,
          tokenAuth: config.tokenAuth,
          exposeMethods: true,
          captchaRenderId: 'msg91-captcha',
          success: () => {},
          failure: (err: unknown) => {
            console.warn('[msg91] widget failure', err)
          },
        })
        // Methods attach shortly after init
        const start = Date.now()
        const tick = () => {
          if (typeof window.sendOtp === 'function' && typeof window.verifyOtp === 'function') {
            resolve()
            return
          }
          if (Date.now() - start > 8000) {
            reject(new Error('MSG91 widget methods not ready'))
            return
          }
          window.setTimeout(tick, 50)
        }
        tick()
      } catch (e) {
        reject(e instanceof Error ? e : new Error('MSG91 init failed'))
      }
    })
  })().catch((err) => {
    // Allow retry after failed init (e.g. missing captcha mount)
    initPromise = null
    activeConfigKey = ''
    throw err
  })

  return initPromise
}

export function msg91SendOtp(mobileWithCountryCode: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window.sendOtp !== 'function') {
      reject(new Error('MSG91 sendOtp not available'))
      return
    }
    ensureCaptchaMount()
    window.sendOtp(
      mobileWithCountryCode,
      () => resolve(),
      (err) => {
        const msg =
          err instanceof Error
            ? err.message
            : typeof err === 'string'
              ? err
              : err &&
                  typeof err === 'object' &&
                  'message' in err &&
                  typeof (err as { message: unknown }).message === 'string'
                ? (err as { message: string }).message
                : 'Send OTP failed'
        reject(new Error(msg))
      },
    )
  })
}

function msg91ErrorMessage(err: unknown, fallback: string) {
  if (err instanceof Error && err.message) return err.message
  if (typeof err === 'string' && err) return err
  if (err && typeof err === 'object') {
    const o = err as { message?: unknown; msg?: unknown }
    if (typeof o.message === 'string' && o.message) return o.message
    if (typeof o.msg === 'string' && o.msg) return o.msg
  }
  return fallback
}

export function msg91VerifyOtp(otp: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof window.verifyOtp !== 'function') {
      reject(new Error('MSG91 verifyOtp not available'))
      return
    }
    window.verifyOtp(
      otp.replace(/\D/g, ''),
      (data) => {
        const token = extractMsg91AccessToken(data)
        if (!token) {
          reject(new Error('MSG91 did not return an access token'))
          return
        }
        resolve(token)
      },
      (err) => reject(new Error(msg91ErrorMessage(err, 'Invalid OTP'))),
    )
  })
}

export function msg91RetryOtp(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window.retryOtp !== 'function') {
      reject(new Error('MSG91 retryOtp not available'))
      return
    }
    window.retryOtp(
      null,
      () => resolve(),
      (err) => reject(err instanceof Error ? err : new Error(String(err ?? 'Resend failed'))),
    )
  })
}
