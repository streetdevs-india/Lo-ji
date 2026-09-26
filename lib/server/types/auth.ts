import { UserRole } from '@prisma/client';

export type AuthUser = {
  id: string;
  role: UserRole;
  outletId?: string;
  outletAdminId?: string;
};
