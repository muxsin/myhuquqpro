import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { geologica } from '@/app/fonts/geologica';
import '@/app/styles/globals.css';

export const metadata: Metadata = {
  title: 'MyHuquqPro',
};

type RootLayoutProps = Readonly<{
  children: ReactNode;
}>;

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="uz" className={geologica.variable}>
      <body className="bg-canvas font-sans text-body-s text-foreground antialiased">
        {children}
      </body>
    </html>
  );
}
