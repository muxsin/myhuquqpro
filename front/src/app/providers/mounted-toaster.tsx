'use client';

import { useEffect } from 'react';
import { setToasterMounted } from '@/shared/lib';
import { Toaster } from '@/shared/ui/toaster';

export function MountedToaster() {
  useEffect(() => {
    setToasterMounted(true);
    return () => {
      setToasterMounted(false);
    };
  }, []);

  return <Toaster />;
}
