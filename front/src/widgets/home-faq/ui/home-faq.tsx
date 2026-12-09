import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { CONTACTS } from '@/shared/config';
import { cn, JsonLd } from '@/shared/lib';
import { buildFaqJsonLd, type FaqItem } from '../lib/build-faq-json-ld';

export type HomeFaqProps = Readonly<{
  className?: string | undefined;
}>;

export function HomeFaq({ className }: HomeFaqProps) {
  const t = useTranslations('homeFaq');

  const items: readonly FaqItem[] = [
    { question: t('q1'), answer: t('a1') },
    { question: t('q2'), answer: t('a2') },
    { question: t('q3'), answer: t('a3') },
    {
      question: t('q4'),
      answer: t('a4', { handle: CONTACTS.telegramHandle }),
    },
  ];

  const jsonLd = buildFaqJsonLd(items);

  return (
    <section className={cn('space-y-4', className)}>
      <JsonLd data={jsonLd} />
      <h2 className="text-h2 text-foreground">{t('title')}</h2>

      <div className="space-y-3">
        {items.map((item) => (
          <details
            key={item.question}
            className="group rounded-card border border-border bg-card px-5 py-4"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-sm text-body-l text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
              <span>{item.question}</span>
              <ChevronDown
                className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <p className="mt-3 text-body2-s text-muted-foreground">{item.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
