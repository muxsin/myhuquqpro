'use client';

import { createContext, useContext, type ReactNode } from 'react';

const AuthCookieHintContext = createContext<boolean | undefined>(undefined);

export type AuthCookieHintProviderProps = Readonly<{
  hasAuthCookie?: boolean | undefined;
  children: ReactNode;
}>;

export function AuthCookieHintProvider({ hasAuthCookie, children }: AuthCookieHintProviderProps) {
  return (
    <AuthCookieHintContext.Provider value={hasAuthCookie}>
      {children}
    </AuthCookieHintContext.Provider>
  );
}

export function useAuthCookieHint(): boolean | undefined {
  return useContext(AuthCookieHintContext);
}
