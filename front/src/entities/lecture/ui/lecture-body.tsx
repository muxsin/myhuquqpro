'use client';

import { useLocale } from 'next-intl';
import { cn, pickI18nText } from '@/shared/lib';
import type { LectureItem } from '../model/schemas';

export type LectureBodyProps = Readonly<{
  lectures: readonly LectureItem[];
  className?: string | undefined;
}>;

function splitParagraphs(text: string): string[] {
  const parts = text
    .split(/\n+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  return parts.length > 0 ? parts : [text];
}

export function LectureBody({ lectures, className }: LectureBodyProps) {
  const locale = useLocale();
  const sorted = [...lectures].sort((a, b) => a.position - b.position);

  return (
    <article className={cn('max-w-reading space-y-6', className)}>
      {sorted.map((lecture) => {
        const heading = pickI18nText(lecture.heading, locale);
        const body = pickI18nText(lecture.body, locale);
        const paragraphs = splitParagraphs(body);

        return (
          <section key={lecture.id} className="space-y-2.5">
            <h2 className="text-subtitle-l text-foreground">{heading}</h2>
            {paragraphs.map((paragraph, index) => (
              <p key={`${lecture.id}-p-${index}`} className="text-reading text-foreground">
                {paragraph}
              </p>
            ))}
          </section>
        );
      })}
    </article>
  );
}
