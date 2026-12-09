'use client';

import { AdminOrderedList } from '@/features/admin-edit-content';
import { LAWS_CONFIG } from '../model/config';

export function AdminLawsView() {
  return <AdminOrderedList config={LAWS_CONFIG} />;
}
