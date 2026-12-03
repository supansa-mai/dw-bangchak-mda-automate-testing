/**
 * Azure accounts the User Management specs change and then put back (users come from the Azure sync, so tests can't
 * create them). Emails live in .env. The specs run one at a time (the user-management project in
 * playwright.config.ts), so they all share these users; helpers/test-users.ts puts them back after each test.
 */
function emailsFrom(key: string, count = 1) {
  const emails = (process.env[key] ?? '')
    .split(',')
    .map((email) => email.trim())
    .filter(Boolean);
  if (emails.length < count) throw new Error(`${key} in .env needs ${count} email(s) (see .env.example)`);
  return emails;
}

export const testUsers = {
  /** 2 users kept Unassigned: tests assign them (Pending), then a Super user of BCP rejects them back */
  get unassigned() {
    return emailsFrom('USER_UNASSIGNED_EMAILS', 2).slice(0, 2) as [string, string];
  },
  /** Approved + Active End User of BCP: tests change Role, Company and Account Status, then put them back */
  get approved() {
    return emailsFrom('USER_APPROVED_EMAIL')[0];
  },
  /**
   * Unassigned users that @uses-up-users tests approve or make System Admin, which can't be undone: 4 per run.
   * UserManagementPage.takeUnassigned picks the ones still Unassigned and fails with a clear message when too few are left
   */
  get pool() {
    return emailsFrom('USER_POOL_EMAILS');
  },
};
