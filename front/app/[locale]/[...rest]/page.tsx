import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SITE_DOMAIN_TITLE } from '@/shared/config';

export const metadata: Metadata = {
  title: SITE_DOMAIN_TITLE,
  robots: { index: false, follow: false },
};

export default function LocaleCatchAllPage(): never {
  notFound();
}
