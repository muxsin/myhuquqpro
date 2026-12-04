import { useTranslations } from 'next-intl';
import { CONTACTS, ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { Logo, Separator } from '@/shared/ui';

export function SiteFooter() {
  const tNav = useTranslations('nav');
  const tFooter = useTranslations('footer');
  const tCommon = useTranslations('common');

  return (
    <footer className="mt-12 border-t border-border bg-card pb-24 md:pb-10">
      <div className="mx-auto w-full max-w-content px-4 py-10 md:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
          <div className="flex flex-col gap-3">
            <Logo href={ROUTES.home} />
            <p className="text-body2-s text-muted-foreground">{tFooter('copyright')}</p>
          </div>

          <div className="flex flex-col gap-2.5">
            <h2 className="text-label-m text-foreground">{tFooter('sectionsTitle')}</h2>
            <ul className="flex flex-col gap-2 text-body2-s text-muted-foreground">
              <li>
                <Link href={ROUTES.tests} className="hover:text-foreground">
                  {tNav('tests')}
                </Link>
              </li>
              <li>
                <Link href={ROUTES.course} className="hover:text-foreground">
                  {tNav('course')}
                </Link>
              </li>
              <li>
                <Link href={ROUTES.articles} className="hover:text-foreground">
                  {tNav('articles')}
                </Link>
              </li>
              <li>
                <Link href={ROUTES.consulting} className="hover:text-foreground">
                  {tNav('consulting')}
                </Link>
              </li>
              <li>
                <Link href={ROUTES.pro} className="hover:text-foreground">
                  {tFooter('pro')}
                </Link>
              </li>
            </ul>
          </div>

          <div className="flex flex-col gap-2.5">
            <h2 className="text-label-m text-foreground">{tFooter('supportTitle')}</h2>
            <ul className="flex flex-col gap-2 text-body2-s text-muted-foreground">
              <li>
                <a
                  href={CONTACTS.telegramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-foreground"
                >
                  {tFooter('telegram')}
                </a>
              </li>
              <li>
                <a href={CONTACTS.phoneHref} className="tabular-nums hover:text-foreground">
                  {CONTACTS.phoneDisplay}
                </a>
              </li>
              <li>
                <a href={CONTACTS.emailHref} className="hover:text-foreground">
                  {CONTACTS.email}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <Separator className="my-6" />

        <div className="flex flex-col gap-2 text-label-s text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>
            © {new Date().getFullYear()} {tFooter('copyright')}
          </span>
          <Link href={ROUTES.dev} className="hover:text-foreground">
            {tCommon('developedBy')}
          </Link>
        </div>
      </div>
    </footer>
  );
}
