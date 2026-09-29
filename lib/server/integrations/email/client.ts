import { randomBytes } from 'crypto'
import nodemailer from 'nodemailer'
import { env } from '../../config/env'

type SendEmailInput = {
  to: string
  subject: string
  text: string
  html?: string
}

const DEFAULT_FROM = 'Lo-ji <nidhikalpana555@gmail.com>'
const DEFAULT_GMAIL_USER = 'nidhikalpana555@gmail.com'

function resolveFrom(): string {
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

async function sendViaGmailSmtp(
  input: SendEmailInput,
  from: string,
): Promise<{ emailed: boolean; provider?: string; error?: string }> {
  const user = gmailUser()
  const pass = gmailAppPassword()
  if (!pass) {
    return {
      emailed: false,
      provider: 'gmail-smtp',
      error:
        'GMAIL_APP_PASSWORD missing — create a Google App Password and set it in .env',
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
        `<pre style="font-family:sans-serif;white-space:pre-wrap">${input.text
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')}</pre>`,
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
): Promise<{ emailed: boolean; provider?: string; error?: string }> {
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
          `<pre style="font-family:sans-serif;white-space:pre-wrap">${input.text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')}</pre>`,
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
 * Send email:
 * 1) Gmail SMTP (GMAIL_USER + GMAIL_APP_PASSWORD) — preferred for Lo-ji sender
 * 2) Resend API if RESEND_API_KEY is set
 * 3) Console log in non-prod when nothing configured
 */
export async function sendEmail(
  input: SendEmailInput,
): Promise<{ emailed: boolean; provider?: string; error?: string }> {
  const from = resolveFrom()

  // Prefer Gmail SMTP so From can be nidhikalpana555@gmail.com
  if (gmailAppPassword() || process.env.SMTP_PASS?.trim()) {
    const gmail = await sendViaGmailSmtp(input, from)
    if (gmail.emailed) return gmail
    // fall through to Resend if Gmail failed and Resend is configured
    if (process.env.RESEND_API_KEY?.trim()) {
      const resend = await sendViaResend(input, from)
      if (resend.emailed) return resend
      return {
        emailed: false,
        provider: 'gmail+resend',
        error: `${gmail.error || 'gmail failed'}; ${resend.error || 'resend failed'}`,
      }
    }
    return gmail
  }

  if (process.env.RESEND_API_KEY?.trim()) {
    return sendViaResend(input, from)
  }

  if (!env.isProd) {
    console.info('[email:dev — NOT SENT, configure GMAIL_APP_PASSWORD]', {
      from,
      to: input.to,
      subject: input.subject,
      text: input.text,
    })
    return {
      emailed: false,
      provider: 'console',
      error:
        'No mail service configured. Set GMAIL_APP_PASSWORD in .env (Google App Password for nidhikalpana555@gmail.com).',
    }
  }

  return {
    emailed: false,
    provider: 'none',
    error: 'No email provider configured (GMAIL_APP_PASSWORD or RESEND_API_KEY)',
  }
}

export async function sendOutletLoginCredentials(input: {
  to: string
  businessName: string
  email: string
  password: string
  loginUrl: string
  outletId?: string
}) {
  const subject = `Your request is approved — login credentials inside`
  const text = [
    `Namaste ${input.businessName},`,
    '',
    'Your request is approved.',
    '',
    'Your login credentials are here — please save your Outlet ID and password safely.',
    '',
    input.outletId ? `Outlet ID: ${input.outletId}` : null,
    `Login Email / ID: ${input.email}`,
    `Password: ${input.password}`,
    '',
    `Log in here: ${input.loginUrl}`,
    '',
    'Use the Outlet ID (or email) with the password above to open your outlet dashboard and start managing redemptions on Lo-ji.',
    '',
    'If you did not apply for Lo-ji partnership, please ignore this email.',
    '',
    'Welcome to the Lo-ji family!',
    '— Team Lo-ji',
  ]
    .filter((line) => line !== null)
    .join('\n')

  const html = `
    <div style="font-family:Manrope,Segoe UI,sans-serif;max-width:560px;margin:0 auto;padding:28px;background:#0c1014;color:#f4f0e8;border-radius:18px">
      <p style="color:#ff2d6f;font-size:12px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;margin:0">Lo-ji partner</p>
      <h1 style="margin:14px 0 10px;font-size:24px;color:#fff;line-height:1.25">Your request is approved</h1>
      <p style="margin:0 0 18px;color:#cbd5e1;font-size:15px;line-height:1.6">
        Namaste <strong style="color:#fff">${input.businessName}</strong>,<br/><br/>
        Your outlet join request on Lo-ji has been approved.<br/>
        <strong style="color:#fff">Your login credentials are here</strong> — Outlet ID and password are listed below. Keep them safe and do not share them.
      </p>
      <div style="background:#151820;border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:18px;font-size:14px">
        <p style="margin:0 0 6px;color:#94a3b8;font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase">Your login credentials</p>
        ${
          input.outletId
            ? `<p style="margin:12px 0 0"><span style="color:#94a3b8">Outlet ID</span><br/><span style="font-family:ui-monospace,monospace;font-size:17px;font-weight:700;color:#fff">${input.outletId}</span></p>`
            : ''
        }
        <p style="margin:14px 0 0"><span style="color:#94a3b8">Login Email / ID</span><br/><span style="color:#fff;font-weight:600">${input.email}</span></p>
        <p style="margin:14px 0 0"><span style="color:#94a3b8">Password</span><br/><span style="font-family:ui-monospace,monospace;font-size:17px;font-weight:700;color:#fff">${input.password}</span></p>
      </div>
      <p style="margin:18px 0 0;color:#94a3b8;font-size:13px;line-height:1.55">
        Log in with your Outlet ID (or email) and the password above. After login you can manage your outlet and redemptions on Lo-ji.
      </p>
      <p style="margin:22px 0 0">
        <a href="${input.loginUrl}" style="display:inline-block;background:#ff2d6f;color:#fff;text-decoration:none;font-weight:700;padding:13px 20px;border-radius:12px">
          Login to outlet dashboard
        </a>
      </p>
      <p style="margin:20px 0 0;color:#64748b;font-size:12px;line-height:1.5">
        Welcome to the Lo-ji family.<br/>— Team Lo-ji
      </p>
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
