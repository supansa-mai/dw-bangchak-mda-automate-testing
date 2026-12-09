import { ENV_NAME } from './environments';

export const ROLES = ['system-admin', 'super-user', 'end-user', 'uploader'] as const;
export type Role = (typeof ROLES)[number];

/** Saved session of a role (git-ignored), written by tests/auth.setup.ts */
export const authFile = (role: Role) => `.auth/${ENV_NAME}-${role}.json`;

/** MANUAL_LOGIN=1: the tester finishes Microsoft sign-in (MFA) in a headed browser */
export const manualLogin = process.env.MANUAL_LOGIN === '1';

const envPrefix = (role: Role) => role.toUpperCase().replace('-', '_');

/** A role has an account when its email is in .env; tests of a role without one are skipped, not failed */
export const hasAccount = (role: Role) => !!process.env[`${envPrefix(role)}_EMAIL`];

/** Credentials from .env, e.g. SUPER_USER_EMAIL / SUPER_USER_PASSWORD; the password isn't needed with MANUAL_LOGIN=1 */
export function credentialsFor(role: Role) {
  const prefix = envPrefix(role);
  const email = process.env[`${prefix}_EMAIL`];
  const password = process.env[`${prefix}_PASSWORD`] ?? '';
  if (!email) throw new Error(`Missing ${prefix}_EMAIL in .env`);
  if (!password && !manualLogin)
    throw new Error(`Missing ${prefix}_PASSWORD in .env (or sign in with MANUAL_LOGIN=1)`);
  return { email, password };
}

/** Where each role lands after sign-in (and where Access denied sends it back); Workspace has no heading yet */
export const HOME_URL: Record<Role, RegExp> = {
  'system-admin': /\/dashboard\/users$/,
  'super-user': /\/dashboard\/workspace$/,
  'end-user': /\/dashboard\/workspace$/,
  uploader: /\/dashboard\/datasource-management$/,
};

/** Companies of the shared UAT Super user account (dw.test2): only BCP, so BCPG and BBGI are other companies */
export const SUPER_USER_COMPANIES = ['BCP'];
