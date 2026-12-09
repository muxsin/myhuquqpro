'use client';

import { AdminOrderedList } from '@/features/admin-edit-content';
import { VIDEOS_CONFIG } from '../model/config';

export function AdminVideosView() {
  return <AdminOrderedList config={VIDEOS_CONFIG} />;
}
