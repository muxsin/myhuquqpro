'use client';

import { useEffect } from 'react';
import { resolveLegacyHashTarget } from '@/shared/config';
import { useRouter } from '@/shared/i18n';

export function LegacyHashRedirect() {
  const router = useRouter();

  useEffect(() => {
    const redirectIfLegacyHash = () => {
      const target = resolveLegacyHashTarget(window.location.hash);
      if (target) {
        router.replace(target);
      }
    };

    redirectIfLegacyHash();
    window.addEventListener('hashchange', redirectIfLegacyHash);
    return () => {
      window.removeEventListener('hashchange', redirectIfLegacyHash);
    };
  }, [router]);

  return null;
}
