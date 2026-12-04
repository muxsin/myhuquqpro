'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import Script from 'next/script';
import { Suspense, useEffect } from 'react';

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
  const searchParams = useSearchParams();

  useEffect(() => {
    window.dataLayer = window.dataLayer ?? [];
    if (typeof window.gtag !== 'function') {
      window.gtag = (...args: unknown[]) => {
        window.dataLayer?.push(args);
      };
      window.gtag('js', new Date());
    }
    const query = searchParams.toString();
    const pagePath = query ? `${pathname}?${query}` : pathname;
    window.gtag('config', gaId, { page_path: pagePath });
  }, [gaId, pathname, searchParams]);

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
      <Suspense fallback={null}>
        <Ga4RouteTracker gaId={gaId} />
      </Suspense>
    </>
  );
}
