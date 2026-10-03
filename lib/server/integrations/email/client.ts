import { randomBytes } from 'crypto'
import nodemailer from 'nodemailer'
import { env } from '../../config/env'

type SendEmailInput = {
  to: string
  subject: string
  text: string
  html?: string
}

type SendResult = { emailed: boolean; provider?: string; error?: string }

const DEFAULT_FROM = 'Lo-ji <nidhikalpana555@gmail.com>'
const DEFAULT_GMAIL_USER = 'nidhikalpana555@gmail.com'

function brevoApiKey(): string {
  return (
    process.env.BREVO_API_KEY?.trim() ||
    process.env['BREVO-API']?.trim() ||
    ''
  )
}

function brevoSenderEmail(): string {
  return (
    process.env.BREVO_SENDER_EMAIL?.trim() ||
    // common typo seen in env files
    process.env.BREVO_SENDER_EMAIl?.trim() ||
    process.env.EMAIL_FROM?.match(/<([^>]+)>/)?.[1]?.trim() ||
    process.env.GMAIL_USER?.trim() ||
    DEFAULT_GMAIL_USER
  )
}

function brevoSenderName(): string {
  return process.env.BREVO_SENDER_NAME?.trim() || 'Lo-ji'
}

function resolveFrom(): string {
  if (brevoApiKey()) {
    return `${brevoSenderName()} <${brevoSenderEmail()}>`
  }
  return (
    process.env.EMAIL_FROM?.trim() ||
    process.env.RESEND_FROM?.trim() ||
    DEFAULT_FROM
  )
}

function gmailUser(): string {
  return (
    process.env.GMAIL_USER?.trim() ||
    process.env.SMTP_USER?.trim() ||
    DEFAULT_GMAIL_USER
  )
}

function gmailAppPassword(): string {
  return (
    process.env.GMAIL_APP_PASSWORD?.trim() ||
    process.env.SMTP_PASS?.trim() ||
    ''
  )
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

async function sendViaBrevo(input: SendEmailInput): Promise<SendResult> {
  const apiKey = brevoApiKey()
  if (!apiKey) {
    return { emailed: false, provider: 'brevo', error: 'BREVO_API_KEY missing' }
  }

  const senderEmail = brevoSenderEmail()
  const senderName = brevoSenderName()

  try {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'api-key': apiKey,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: input.to }],
        subject: input.subject,
        textContent: input.text,
        htmlContent:
          input.html ??
          `<pre style="font-family:sans-serif;white-space:pre-wrap">${escapeHtml(input.text)}</pre>`,
      }),
    })

    if (!res.ok) {
      const body = await res.text()
      console.error('[brevo] send failed', res.status, body.slice(0, 300), {
        sender: senderEmail,
        to: input.to,
      })
      return {
        emailed: false,
        provider: 'brevo',
        error: body.slice(0, 400) || `Brevo HTTP ${res.status}`,
      }
    }

    console.info('[brevo] sent', { to: input.to, sender: senderEmail })
    return { emailed: true, provider: 'brevo' }
  } catch (e) {
    return {
      emailed: false,
      provider: 'brevo',
      error: e instanceof Error ? e.message : 'Brevo send failed',
    }
  }
}

async function sendViaGmailSmtp(
  input: SendEmailInput,
  from: string,
): Promise<SendResult> {
  const user = gmailUser()
  const pass = gmailAppPassword()
  if (!pass) {
    return {
      emailed: false,
      provider: 'gmail-smtp',
      error: 'GMAIL_APP_PASSWORD missing',
    }
  }

  try {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST?.trim() || 'smtp.gmail.com',
      port: Number(process.env.SMTP_PORT || 465),
      secure: true,
      auth: { user, pass },
    })

    await transporter.sendMail({
      from,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html:
        input.html ??
        `<pre style="font-family:sans-serif;white-space:pre-wrap">${escapeHtml(input.text)}</pre>`,
    })
    return { emailed: true, provider: 'gmail-smtp' }
  } catch (e) {
    return {
      emailed: false,
      provider: 'gmail-smtp',
      error: e instanceof Error ? e.message : 'Gmail SMTP send failed',
    }
  }
}

async function sendViaResend(
  input: SendEmailInput,
  from: string,
): Promise<SendResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim()
  if (!apiKey) {
    return { emailed: false, provider: 'resend', error: 'RESEND_API_KEY missing' }
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: input.subject,
        text: input.text,
        html:
          input.html ??
          `<pre style="font-family:sans-serif;white-space:pre-wrap">${escapeHtml(input.text)}</pre>`,
      }),
    })
    if (!res.ok) {
      const body = await res.text()
      return { emailed: false, provider: 'resend', error: body.slice(0, 300) }
    }
    return { emailed: true, provider: 'resend' }
  } catch (e) {
    return {
      emailed: false,
      provider: 'resend',
      error: e instanceof Error ? e.message : 'send failed',
    }
  }
}

/**
 * Send email priority:
 * 1) Brevo (BREVO_API_KEY)
 * 2) Gmail SMTP
 * 3) Resend
 * 4) Console log in non-prod
 */
export async function sendEmail(input: SendEmailInput): Promise<SendResult> {
  const from = resolveFrom()
  const errors: string[] = []

  if (brevoApiKey()) {
    const brevo = await sendViaBrevo(input)
    if (brevo.emailed) return brevo
    errors.push(brevo.error || 'brevo failed')
  }

  if (gmailAppPassword() || process.env.SMTP_PASS?.trim()) {
    const gmail = await sendViaGmailSmtp(input, from)
    if (gmail.emailed) return gmail
    errors.push(gmail.error || 'gmail failed')
  }

  if (process.env.RESEND_API_KEY?.trim()) {
    const resend = await sendViaResend(input, from)
    if (resend.emailed) return resend
    errors.push(resend.error || 'resend failed')
  }

  if (errors.length) {
    return {
      emailed: false,
      provider: 'all-failed',
      error: errors.join('; '),
    }
  }

  if (!env.isProd) {
    console.info('[email:dev — NOT SENT, set BREVO_API_KEY]', {
      from,
      to: input.to,
      subject: input.subject,
      text: input.text,
    })
    return {
      emailed: false,
      provider: 'console',
      error: 'No mail service configured. Set BREVO_API_KEY in .env.',
    }
  }

  return {
    emailed: false,
    provider: 'none',
    error: 'No email provider configured (BREVO_API_KEY)',
  }
}

export async function sendOtpEmail(input: {
  to: string
  otp: string
  purpose?: string
  fullName?: string | null
}): Promise<SendResult> {
  const name = input.fullName?.trim() || 'there'
  const subject = `Your Lo-ji OTP: ${input.otp}`
  const text = [
    `Namaste ${name},`,
    '',
    `Your Lo-ji verification code is: ${input.otp}`,
    '',
    'This code expires in a few minutes. Do not share it with anyone.',
    '',
    'If you did not request this, you can ignore this email.',
    '',
    '— Team Lo-ji',
  ].join('\n')

  const html = `
    <div style="font-family:Manrope,Segoe UI,sans-serif;max-width:560px;margin:0 auto;padding:28px;background:#0c1014;color:#f4f0e8;border-radius:18px">
      <p style="color:#ff2d6f;font-size:12px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;margin:0">Lo-ji</p>
      <h1 style="margin:14px 0 10px;font-size:24px;color:#fff;line-height:1.25">Your verification code</h1>
      <p style="margin:0 0 18px;color:#cbd5e1;font-size:15px;line-height:1.6">
        Namaste <strong style="color:#fff">${escapeHtml(name)}</strong>, use this OTP to continue on Lo-ji.
      </p>
      <div style="background:#151820;border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:22px;text-align:center">
        <p style="margin:0 0 8px;color:#94a3b8;font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase">One-time password</p>
        <p style="margin:0;font-family:ui-monospace,monospace;font-size:32px;font-weight:800;letter-spacing:.35em;color:#fff">${escapeHtml(input.otp)}</p>
      </div>
      <p style="margin:18px 0 0;color:#94a3b8;font-size:13px;line-height:1.55">
        Expires shortly. Never share this code with anyone.
      </p>
      <p style="margin:20px 0 0;color:#64748b;font-size:12px;line-height:1.5">— Team Lo-ji</p>
    </div>
  `

  return sendEmail({ to: input.to, subject, text, html })
}

export async function sendOutletLoginCredentials(input: {
  to: string
  businessName: string
  email: string
  password: string
  loginUrl: string
  outletId?: string
}) {
  const subject = `Approved — your Lo-ji outlet login details`
  const safeLoginUrl = escapeHtml(input.loginUrl)
  const text = [
    `Namaste ${input.businessName},`,
    '',
    'Good news — your Lo-ji outlet request is approved.',
    '',
    'Save these login details safely:',
    '',
    input.outletId ? `Outlet ID: ${input.outletId}` : null,
    `Email: ${input.email}`,
    `Password: ${input.password}`,
    '',
    'You can sign in with either:',
    input.outletId
      ? `• Outlet ID + password  (e.g. ${input.outletId})`
      : null,
    '• Email + password',
    '',
    `Open outlet login: ${input.loginUrl}`,
    '',
    'After login you can manage offers and redeem member coupons.',
    '',
    'If you did not apply for Lo-ji partnership, please ignore this email.',
    '',
    'Welcome to Lo-ji!',
    '— Team Lo-ji',
  ]
    .filter((line) => line !== null)
    .join('\n')

  const html = `
    <div style="font-family:Manrope,Segoe UI,sans-serif;max-width:560px;margin:0 auto;padding:28px;background:#0c1014;color:#f4f0e8;border-radius:18px">
      <p style="color:#ff2d6f;font-size:12px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;margin:0">Lo-ji partner</p>
      <h1 style="margin:14px 0 10px;font-size:24px;color:#fff;line-height:1.25">Your outlet is approved</h1>
      <p style="margin:0 0 18px;color:#cbd5e1;font-size:15px;line-height:1.6">
        Namaste <strong style="color:#fff">${escapeHtml(input.businessName)}</strong>,<br/><br/>
        Your join request on Lo-ji is approved. Below are your login details — keep them safe and do not share them.
      </p>
      <div style="background:#151820;border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:18px;font-size:14px">
        <p style="margin:0 0 6px;color:#94a3b8;font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase">Login details</p>
        ${
          input.outletId
            ? `<p style="margin:12px 0 0"><span style="color:#94a3b8">Outlet ID</span><br/><span style="font-family:ui-monospace,monospace;font-size:17px;font-weight:700;color:#fff">${escapeHtml(input.outletId)}</span></p>`
            : ''
        }
        <p style="margin:14px 0 0"><span style="color:#94a3b8">Email</span><br/><span style="color:#fff;font-weight:600">${escapeHtml(input.email)}</span></p>
        <p style="margin:14px 0 0"><span style="color:#94a3b8">Password</span><br/><span style="font-family:ui-monospace,monospace;font-size:17px;font-weight:700;color:#fff">${escapeHtml(input.password)}</span></p>
      </div>
      <p style="margin:18px 0 0;color:#94a3b8;font-size:13px;line-height:1.55">
        Sign in with <strong style="color:#fff">Outlet ID + password</strong> or <strong style="color:#fff">Email + password</strong>. Both work on the same login page.
      </p>
      <p style="margin:22px 0 0">
        <a href="${safeLoginUrl}" style="display:inline-block;background:#ff2d6f;color:#fff;text-decoration:none;font-weight:700;padding:13px 20px;border-radius:12px">
          Open outlet login
        </a>
      </p>
      <p style="margin:14px 0 0;color:#64748b;font-size:12px;line-height:1.5;word-break:break-all">
        ${safeLoginUrl}
      </p>
      <p style="margin:20px 0 0;color:#64748b;font-size:12px;line-height:1.5">
        Welcome to Lo-ji.<br/>— Team Lo-ji
      </p>
    </div>
  `

  return sendEmail({ to: input.to, subject, text, html })
}

/** Admin reset — tell partner their password was reset and include the new one. */
export async function sendOutletPasswordReset(input: {
  to: string
  businessName: string
  email: string
  password: string
  loginUrl: string
  outletId?: string
}) {
  const subject = `Your Lo-ji outlet password has been reset`
  const safeLoginUrl = escapeHtml(input.loginUrl)
  const text = [
    `Namaste ${input.businessName},`,
    '',
    'Your outlet login password has been reset by Lo-ji admin.',
    '',
    'Your new login details:',
    input.outletId ? `Outlet ID: ${input.outletId}` : null,
    `Email: ${input.email}`,
    `New password: ${input.password}`,
    '',
    'Sign in with Outlet ID + password, or Email + password.',
    '',
    `Open outlet login: ${input.loginUrl}`,
    '',
    'Save this password safely. If you did not expect this change, contact Lo-ji support immediately.',
    '',
    '— Team Lo-ji',
  ]
    .filter((line) => line !== null)
    .join('\n')

  const html = `
    <div style="font-family:Manrope,Segoe UI,sans-serif;max-width:560px;margin:0 auto;padding:28px;background:#0c1014;color:#f4f0e8;border-radius:18px">
      <p style="color:#ff2d6f;font-size:12px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;margin:0">Lo-ji partner</p>
      <h1 style="margin:14px 0 10px;font-size:24px;color:#fff;line-height:1.25">Your password has been reset</h1>
      <p style="margin:0 0 18px;color:#cbd5e1;font-size:15px;line-height:1.6">
        Namaste <strong style="color:#fff">${escapeHtml(input.businessName)}</strong>,<br/><br/>
        Your outlet login password on Lo-ji has been reset by admin.<br/>
        Use the <strong style="color:#fff">new password</strong> below to sign in.
      </p>
      <div style="background:#151820;border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:18px;font-size:14px">
        <p style="margin:0 0 6px;color:#94a3b8;font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase">New login details</p>
        ${
          input.outletId
            ? `<p style="margin:12px 0 0"><span style="color:#94a3b8">Outlet ID</span><br/><span style="font-family:ui-monospace,monospace;font-size:17px;font-weight:700;color:#fff">${escapeHtml(input.outletId)}</span></p>`
            : ''
        }
        <p style="margin:14px 0 0"><span style="color:#94a3b8">Email</span><br/><span style="color:#fff;font-weight:600">${escapeHtml(input.email)}</span></p>
        <p style="margin:14px 0 0"><span style="color:#94a3b8">New password</span><br/><span style="font-family:ui-monospace,monospace;font-size:17px;font-weight:700;color:#fff">${escapeHtml(input.password)}</span></p>
      </div>
      <p style="margin:18px 0 0;color:#94a3b8;font-size:13px;line-height:1.55">
        Sign in with <strong style="color:#fff">Outlet ID + password</strong> or <strong style="color:#fff">Email + password</strong>.
      </p>
      <p style="margin:22px 0 0">
        <a href="${safeLoginUrl}" style="display:inline-block;background:#ff2d6f;color:#fff;text-decoration:none;font-weight:700;padding:13px 20px;border-radius:12px">
          Open outlet login
        </a>
      </p>
      <p style="margin:14px 0 0;color:#64748b;font-size:12px;line-height:1.5;word-break:break-all">
        ${safeLoginUrl}
      </p>
      <p style="margin:20px 0 0;color:#64748b;font-size:12px;line-height:1.5">— Team Lo-ji</p>
    </div>
  `

  return sendEmail({ to: input.to, subject, text, html })
}

export function generateOutletPassword(length = 10): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
  const bytes = randomBytes(length)
  let out = ''
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i]! % alphabet.length]!
  }
  return `Lj@${out}`
}
