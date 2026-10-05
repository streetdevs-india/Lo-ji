/** Customer verified if mobile OTP or email signup/login succeeded. */
export function isCustomerAccountVerified(user: {
  isMobileVerified?: boolean
  isEmailVerified?: boolean
}): boolean {
  return Boolean(user.isMobileVerified || user.isEmailVerified)
}
