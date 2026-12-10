import { ROUTES } from '@/shared/config';

export type NavItem = {
  key:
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
  { key: 'tests', href: ROUTES.tests },
  { key: 'course', href: ROUTES.course },
  { key: 'duel', href: ROUTES.duel },
  { key: 'articles', href: ROUTES.articles },
];

export const MEDIA_NAV_ITEMS: readonly NavItem[] = [
  { key: 'videos', href: ROUTES.videos },
  { key: 'audio', href: ROUTES.audio },
];

export const MORE_NAV_ITEMS: readonly NavItem[] = [
  { key: 'cheatsheet', href: ROUTES.cheatsheet },
  { key: 'legalEnglish', href: ROUTES.legalEnglish },
  { key: 'consulting', href: ROUTES.consulting },
  { key: 'shop', href: ROUTES.shop },
];

export function isRouteActive(pathname: string, href: string): boolean {
  if (href === '/') {
    return pathname === '/';
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}
