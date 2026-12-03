import type { Page } from '@playwright/test';
import type { Role } from '@config/auth';
import { testUsers } from '@config/test-users';
import { UserManagementPage, type UserForm } from '@pages/user-management.page';

/** What testUsers.approved is between tests */
export const APPROVED_DEFAULT = { role: 'End User', companies: ['BCP'] } satisfies UserForm;

/**
 * Puts the shared test users back after a test: Unassigned users left Pending are moved back to BCP (so the Super
 * user of BCP sees them) and rejected; the Approved user gets End User + BCP and Active again
 */
export async function resetTestUsers(openAs: (role: Role) => Promise<Page>) {
  const admin = new UserManagementPage(await openAs('system-admin'));
  await admin.goto();
  for (const email of testUsers.unassigned) {
    if ((await admin.statusOf(email)) === 'Pending') await admin.ensureUser(email, APPROVED_DEFAULT);
  }
  await admin.ensureUser(testUsers.approved, APPROVED_DEFAULT);
  await admin.ensureActive(testUsers.approved);

  const superUser = new UserManagementPage(await openAs('super-user'));
  await superUser.goto();
  for (const email of testUsers.unassigned) await superUser.rejectIfPending(email);
}
