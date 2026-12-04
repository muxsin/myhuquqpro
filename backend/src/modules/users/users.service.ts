import type { AuthUser } from '../../core/auth/active-user.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import { updateActiveUserProfile } from './users.repository.js';
import { toSessionUser } from './users.schema.js';
import type { SessionUser, UpdateMeBody } from './users.schema.js';

export type UsersServiceDeps = {
  db: RootDatabase;
};

export type UsersService = {
  getMe(user: AuthUser): SessionUser;
  updateMe(user: AuthUser, input: UpdateMeBody): Promise<SessionUser>;
};

export function assertNotOwnerTarget(user: { isOwner: boolean }): void {
  if (user.isOwner) {
    throw new AppError('FORBIDDEN', 'Owner account cannot be modified');
  }
}

export function createUsersService({ db }: UsersServiceDeps): UsersService {
  return {
    getMe: (user) => toSessionUser(user),

    updateMe: async (user, input) => {
      if (input.name === undefined && input.locale === undefined) {
        return toSessionUser(user);
      }

      const updated = await updateActiveUserProfile(db, user.id, {
        name: input.name,
        locale: input.locale,
      });
      if (!updated) {
        throw new AppError('UNAUTHORIZED', 'Authentication required');
      }
      return toSessionUser(updated);
    },
  };
}
