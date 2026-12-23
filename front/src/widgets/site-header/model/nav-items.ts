import { ROUTES } from '@/shared/config';

export type NavItem = {
  key:
    | 'exam'
    | 'tests'
    | 'course'
    | 'duel'
    | 'articles'
    | 'videos'
    | 'audio'
    | 'cheatsheet'
    | 'legalEnglish'
    | 'consulting'
    | 'shop';
  href: string;
};

export const PRIMARY_NAV_ITEMS: readonly NavItem[] = [
  { key: 'exam', href: ROUTES.exam },
  { key: 'tests', href: ROUTES.tests },
  { key: 'course', href: ROUTES.course },
  { key: 'articles', href: ROUTES.articles },
  { key: 'shop', href: ROUTES.shop },
];

export const MORE_NAV_ITEMS: readonly NavItem[] = [
  { key: 'duel', href: ROUTES.duel },
  { key: 'videos', href: ROUTES.videos },
  { key: 'audio', href: ROUTES.audio },
  { key: 'cheatsheet', href: ROUTES.cheatsheet },
  { key: 'legalEnglish', href: ROUTES.legalEnglish },
  { key: 'consulting', href: ROUTES.consulting },
];

export function isRouteActive(pathname: string, href: string): boolean {
  if (href === '/') {
    return pathname === '/';
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}
