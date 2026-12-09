import { ROUTES } from '@/shared/config';

export type AdminSectionKey =
  | 'users'
  | 'proCodes'
  | 'questions'
  | 'topics'
  | 'lectures'
  | 'articles'
  | 'videos'
  | 'cheatsheet'
  | 'laws'
  | 'legalEnglish'
  | 'consulting'
  | 'landingPages'
  | 'shop'
  | 'ticker'
  | 'auditLog';

export type AdminSection = {
  key: AdminSectionKey;
  href: string;
};

export const ADMIN_SECTIONS: readonly AdminSection[] = [
  { key: 'users', href: ROUTES.adminUsers },
  { key: 'proCodes', href: ROUTES.adminSection('pro-codes') },
  { key: 'questions', href: ROUTES.adminSection('questions') },
  { key: 'topics', href: ROUTES.adminSection('topics') },
  { key: 'lectures', href: ROUTES.adminSection('lectures') },
  { key: 'articles', href: ROUTES.adminSection('articles') },
  { key: 'videos', href: ROUTES.adminSection('videos') },
  { key: 'cheatsheet', href: ROUTES.adminSection('cheatsheet') },
  { key: 'laws', href: ROUTES.adminSection('laws') },
  { key: 'legalEnglish', href: ROUTES.adminSection('legal-english') },
  { key: 'consulting', href: ROUTES.adminSection('consulting') },
  { key: 'landingPages', href: ROUTES.adminSection('landing-pages') },
  { key: 'shop', href: ROUTES.adminSection('shop') },
  { key: 'ticker', href: ROUTES.adminSection('ticker') },
  { key: 'auditLog', href: ROUTES.adminSection('audit-log') },
];

export function isAdminSectionActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
