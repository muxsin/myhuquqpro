'use client';

import { AdminOrderedList } from '@/features/admin-edit-content';
import { SHOP_CONFIG } from '../model/config';

export function AdminShopView() {
  return <AdminOrderedList config={SHOP_CONFIG} />;
}
