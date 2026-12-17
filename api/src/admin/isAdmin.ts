import type { AuthedUser } from '../auth.js';
import { ADMIN_GROUP } from '../limits/plans.js';

export function isAdmin(user: AuthedUser): boolean {
  return user.groups.includes(ADMIN_GROUP);
}
