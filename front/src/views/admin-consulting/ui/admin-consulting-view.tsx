'use client';

import { AdminOrderedList } from '@/features/admin-edit-content';
import { CONSULTING_CONFIG } from '../model/config';

export function AdminConsultingView() {
  return <AdminOrderedList config={CONSULTING_CONFIG} />;
}
