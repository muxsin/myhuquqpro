import { useTranslations } from 'next-intl';
import { CONTACTS, OFFICIAL_SOURCES, ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { Logo, Separator } from '@/shared/ui';
import { CopyCardButton } from './copy-card-button';

const FOOTER_LINK_CLASS =
  'rounded-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring';

export function SiteFooter() {
  const tNav = useTranslations('nav');
  const tFooter = useTranslations('footer');
  const tCommon = useTranslations('common');

  return (
    <footer className="mt-12 border-t border-border bg-card pb-24 md:pb-10">
      <div className="mx-auto w-full max-w-content px-4 py-10 md:px-6 lg:px-8">
        <div className="flex flex-col gap-3">
          <h2 className="text-label-m text-foreground">{tFooter('sourcesTitle')}</h2>
          <ul className="flex flex-wrap items-center gap-2">
            {OFFICIAL_SOURCES.map((source) => (
              <li key={source.url}>
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center rounded-pill border border-border bg-canvas px-3 py-1.5 text-label-m text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
                >
                  {source.label}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <Separator className="my-6" />

        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-3">
            <Logo href={ROUTES.home} />
            <p className="text-body2-s text-muted-foreground">
              {tFooter('lawyerRole', { name: CONTACTS.lawyerName })}
            </p>
          </div>

          <div className="flex flex-col gap-2.5">
            <h2 className="text-label-m text-foreground">{tFooter('sectionsTitle')}</h2>
            <ul className="flex flex-col gap-2 text-body2-s text-muted-foreground">
              <li>
                <Link href={ROUTES.exam} className={FOOTER_LINK_CLASS}>
                  {tNav('exam')}
                </Link>
              </li>
              <li>
                <Link href={ROUTES.tests} className={FOOTER_LINK_CLASS}>
                  {tNav('tests')}
                </Link>
              </li>
              <li>
                <Link href={ROUTES.course} className={FOOTER_LINK_CLASS}>
                  {tNav('course')}
                </Link>
              </li>
              <li>
                <Link href={ROUTES.articles} className={FOOTER_LINK_CLASS}>
                  {tNav('articles')}
                </Link>
              </li>
              <li>
                <Link href={ROUTES.shop} className={FOOTER_LINK_CLASS}>
                  {tNav('shop')}
                </Link>
              </li>
              <li>
                <Link href={ROUTES.consulting} className={FOOTER_LINK_CLASS}>
                  {tNav('consulting')}
                </Link>
              </li>
              <li>
                <Link href={ROUTES.pro} className={FOOTER_LINK_CLASS}>
                  {tFooter('pro')}
                </Link>
              </li>
            </ul>
          </div>

          <div className="flex flex-col gap-2.5">
            <h2 className="text-label-m text-foreground">{tFooter('supportTitle')}</h2>
            <ul className="flex flex-col gap-2 text-body2-s text-muted-foreground">
              <li>
                <a href={CONTACTS.phoneHref} className={`${FOOTER_LINK_CLASS} tabular-nums`}>
                  {CONTACTS.phoneDisplay}
                </a>
              </li>
              <li>
                <a href={CONTACTS.emailHref} className={FOOTER_LINK_CLASS}>
                  {CONTACTS.email}
                </a>
              </li>
              <li>
                <a
                  href={CONTACTS.telegramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={FOOTER_LINK_CLASS}
                >
                  {tFooter('telegram', { handle: CONTACTS.telegramHandle })}
                </a>
              </li>
              <li>
                <a
                  href={CONTACTS.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={FOOTER_LINK_CLASS}
                >
                  {tFooter('instagram', { handle: CONTACTS.instagramHandle })}
                </a>
              </li>
            </ul>
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-border bg-canvas p-4">
            <h2 className="text-label-m text-foreground">{tFooter('donateTitle')}</h2>
            <div className="flex flex-col gap-1">
              <p className="text-body-l text-foreground tabular-nums">{CONTACTS.cardNumber}</p>
              <p className="text-body2-s text-muted-foreground">
                {tFooter('cardOwner', { owner: CONTACTS.cardOwner })}
              </p>
            </div>
            <CopyCardButton cardNumber={CONTACTS.cardNumber} className="w-full" />
          </div>
        </div>

        <Separator className="my-6" />

        <div className="flex flex-col gap-2 text-label-s text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>
            © {new Date().getFullYear()} {tFooter('copyright')}
          </span>
          <Link href={ROUTES.dev} className={FOOTER_LINK_CLASS}>
            {tCommon('developedBy')}
          </Link>
        </div>
      </div>
    </footer>
  );
}
