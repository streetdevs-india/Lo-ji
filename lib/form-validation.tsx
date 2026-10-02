/** Shared client-side form validation for Lo-ji */

export function digitsOnly(value: string) {
  return value.replace(/\D/g, '')
}

export function indianMobile(value: string): string | null {
  const d = digitsOnly(value).slice(-10)
  if (d.length !== 10) return 'Enter a valid 10-digit mobile number'
  if (!/^[6-9]/.test(d)) return 'Mobile number must start with 6–9'
  return null
}

export function requiredName(value: string, label = 'Name'): string | null {
  const v = value.trim()
  if (v.length < 2) return `Enter ${label.toLowerCase()} (min 2 characters)`
  if (v.length > 120) return `${label} is too long`
  return null
}

export function optionalEmail(value: string): string | null {
  const v = value.trim()
  if (!v) return null
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return 'Enter a valid email address'
  return null
}

export function requiredEmail(value: string): string | null {
  const v = value.trim()
  if (!v) return 'Email is required'
  return optionalEmail(v)
}

export function otpCode(value: string): string | null {
  const d = digitsOnly(value)
  if (d.length !== 6) return 'Enter the 6-digit OTP'
  return null
}

/** MSG91 widget OTP (4 / 6 / 8 per widget settings) */
export function otpCodeWidget(value: string): string | null {
  const d = digitsOnly(value)
  if (d.length < 4 || d.length > 8) return 'Enter the OTP sent to your phone'
  return null
}

export function passwordRules(value: string): string | null {
  if (value.length < 8) return 'Password must be at least 8 characters'
  if (value.length > 72) return 'Password is too long'
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) {
    return 'Password must include letters and numbers'
  }
  return null
}

export function passwordsMatch(a: string, b: string): string | null {
  if (a !== b) return 'Passwords do not match'
  return null
}

export function requiredText(
  value: string,
  label: string,
  min = 2,
  max = 400,
): string | null {
  const v = value.trim()
  if (v.length < min) return `${label} is required`
  if (v.length > max) return `${label} is too long`
  return null
}

export function positiveNumber(
  value: string | number,
  label: string,
  opts?: { min?: number; max?: number; integer?: boolean },
): string | null {
  const n = typeof value === 'number' ? value : Number(String(value).trim())
  if (!Number.isFinite(n)) return `Enter a valid ${label.toLowerCase()}`
  if (opts?.integer && !Number.isInteger(n)) return `${label} must be a whole number`
  if (opts?.min != null && n < opts.min) return `${label} must be at least ${opts.min}`
  if (opts?.max != null && n > opts.max) return `${label} must be at most ${opts.max}`
  return null
}

export function pincode(value: string, required = false): string | null {
  const v = digitsOnly(value)
  if (!v) return required ? 'Pincode is required' : null
  if (v.length !== 6) return 'Enter a valid 6-digit pincode'
  return null
}

export function couponCode(value: string): string | null {
  const v = value.trim()
  if (v.length < 4) return 'Enter a valid coupon code'
  return null
}

export function firstError(...msgs: Array<string | null | undefined>): string | null {
  for (const m of msgs) {
    if (m) return m
  }
  return null
}

export function FieldHint({ message }: { message?: string | null }) {
  if (!message) return null
  return (
    <p className="mt-1.5 text-xs font-medium text-red-500" role="alert">
      {message}
    </p>
  )
}
