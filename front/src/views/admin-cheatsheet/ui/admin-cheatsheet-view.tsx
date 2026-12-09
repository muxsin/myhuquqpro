'use client';

import { AdminOrderedList } from '@/features/admin-edit-content';
import { CHEATSHEET_CONFIG } from '../model/config';

export function AdminCheatsheetView() {
  return <AdminOrderedList config={CHEATSHEET_CONFIG} />;
}
