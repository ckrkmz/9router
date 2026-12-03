import bcrypt from "bcryptjs";

const DEFAULT_PASSWORDS = ["123456", "change-me"];
export const PASSWORD_SETUP_PAGE = "/dashboard/profile/password";
export const PASSWORD_SETUP_API = "/api/auth/change-password";

export function getInitialPassword() {
  return process.env.INITIAL_PASSWORD || DEFAULT_PASSWORDS[0];
}

async function matchesDefaultPassword(hash) {
  for (const password of DEFAULT_PASSWORDS) {
    if (await bcrypt.compare(password, hash)) return true;
  }
  return false;
}

// Cache one result so existing hashes do not need a bcrypt comparison per request.
let defaultCheck;
export async function usesDefaultPassword(settings) {
  const hash = settings?.password;
  if (!hash) return DEFAULT_PASSWORDS.includes(getInitialPassword());
  if (defaultCheck?.hash !== hash) {
    defaultCheck = { hash, matches: matchesDefaultPassword(hash) };
  }
  return defaultCheck.matches;
}

export async function matchesDashboardPassword(password, settings) {
  if (typeof password !== "string" || !password) return false;
  return settings?.password ? bcrypt.compare(password, settings.password) : password === getInitialPassword();
}

export function validateNewPassword(password) {
  if (typeof password !== "string" || !password.trim() || bcrypt.truncates(password)) {
    return "Enter a new password of at most 72 bytes.";
  }
  if (DEFAULT_PASSWORDS.includes(password)) return "Choose a password other than the default.";
  return null;
}
