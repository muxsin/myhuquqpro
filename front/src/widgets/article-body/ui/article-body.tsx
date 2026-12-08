import { cn } from '@/shared/lib';

export type ArticleBodyProps = Readonly<{
  html: string;
  className?: string | undefined;
}>;

export function ArticleBody({ html, className }: ArticleBodyProps) {
  return (
    <div
      className={cn('article-prose max-w-reading', className)}
      // Backend renders Markdown with html:false and sanitizes HTML against a strict allowlist.
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
