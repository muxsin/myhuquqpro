'use client';

import { RequireAuth } from '@/entities/session';
import { ProfileContent } from './profile-content';

export function ProfileView() {
  return (
    <RequireAuth>
      <ProfileContent />
    </RequireAuth>
  );
}
