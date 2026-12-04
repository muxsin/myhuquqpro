'use client';

import { usePathname } from 'next/navigation';
import Script from 'next/script';
import { useEffect } from 'react';

declare global {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- augmenting global Window requires interface
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

type Ga4TrackerProps = Readonly<{
  gaId: string;
}>;

function Ga4RouteTracker({ gaId }: Ga4TrackerProps) {
  const pathname = usePathname();

  useEffect(() => {
    window.dataLayer = window.dataLayer ?? [];
    if (typeof window.gtag !== 'function') {
      window.gtag = (...args: unknown[]) => {
        window.dataLayer?.push(args);
      };
      window.gtag('js', new Date());
    }
    window.gtag('config', gaId, {
      page_path: pathname,
      page_location: `${window.location.origin}${pathname}`,
    });
  }, [gaId, pathname]);

  return null;
}

export type Ga4AnalyticsProps = Readonly<{
  gaId?: string | undefined;
  nonce?: string | undefined;
}>;

export function Ga4Analytics({
  gaId = process.env['NEXT_PUBLIC_GA_ID'],
  nonce,
}: Ga4AnalyticsProps) {
  if (!gaId) {
    return null;
  }

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`}
        strategy="afterInteractive"
        {...(nonce ? { nonce } : {})}
      />
      <Ga4RouteTracker gaId={gaId} />
    </>
  );
}
