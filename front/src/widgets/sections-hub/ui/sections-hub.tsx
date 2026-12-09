import {
  BookmarkCheck,
  BookOpen,
  FileText,
  Headphones,
  Languages,
  Newspaper,
  PlayCircle,
  Scale,
  ShoppingBag,
  Swords,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { cn } from '@/shared/lib';

type HubSectionItem = Readonly<{
  href: string;
  titleKey:
    | 'course'
    | 'duel'
    | 'legalEnglish'
    | 'shop'
    | 'consulting'
    | 'articles'
    | 'cheatsheet'
    | 'videos'
    | 'audio'
    | 'mistakes';
  descriptionKey:
    | 'course'
    | 'duel'
    | 'legalEnglish'
    | 'shop'
    | 'consulting'
    | 'articles'
    | 'cheatsheet'
    | 'videos'
    | 'audio'
    | 'mistakes';
  icon: LucideIcon;
}>;

const HUB_ITEMS: readonly HubSectionItem[] = [
  { href: ROUTES.course, titleKey: 'course', descriptionKey: 'course', icon: BookOpen },
  { href: ROUTES.duel, titleKey: 'duel', descriptionKey: 'duel', icon: Swords },
  {
    href: ROUTES.legalEnglish,
    titleKey: 'legalEnglish',
    descriptionKey: 'legalEnglish',
    icon: Languages,
  },
  { href: ROUTES.shop, titleKey: 'shop', descriptionKey: 'shop', icon: ShoppingBag },
  { href: ROUTES.consulting, titleKey: 'consulting', descriptionKey: 'consulting', icon: Scale },
  { href: ROUTES.articles, titleKey: 'articles', descriptionKey: 'articles', icon: Newspaper },
  { href: ROUTES.cheatsheet, titleKey: 'cheatsheet', descriptionKey: 'cheatsheet', icon: FileText },
  { href: ROUTES.videos, titleKey: 'videos', descriptionKey: 'videos', icon: PlayCircle },
  { href: ROUTES.audio, titleKey: 'audio', descriptionKey: 'audio', icon: Headphones },
  {
    href: ROUTES.profileMistakes,
    titleKey: 'mistakes',
    descriptionKey: 'mistakes',
    icon: BookmarkCheck,
  },
];

export type SectionsHubProps = Readonly<{
  className?: string | undefined;
}>;

export function SectionsHub({ className }: SectionsHubProps) {
  const t = useTranslations('sectionsHub');
  const tNav = useTranslations('nav');

  return (
    <section className={cn('space-y-4', className)}>
      <h2 className="text-h2 text-foreground">{t('title')}</h2>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {HUB_ITEMS.map((item) => {
          const Icon = item.icon;
          const title =
            item.titleKey === 'mistakes' ? t('items.mistakesTitle') : tNav(item.titleKey);

          return (
            <Link
              key={item.href}
              href={item.href}
              className="group flex flex-col gap-3 rounded-card border border-border bg-card p-4 transition-colors duration-200 hover:border-primary/40 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
            >
              <span className="inline-flex size-10 items-center justify-center rounded-xl bg-primary-soft text-primary-soft-foreground">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <h3 className="text-body-l text-foreground group-hover:text-primary">{title}</h3>
                <p className="text-body2-s text-muted-foreground">
                  {t(`items.${item.descriptionKey}`)}
                </p>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
