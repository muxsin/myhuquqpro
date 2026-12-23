import { LevelCopy, type LevelCopyProps } from './level-copy';

export type HeroSizerProps = Pick<LevelCopyProps, 'title' | 'text'>;

export function HeroSizer({ title, text }: HeroSizerProps) {
  return (
    <div aria-hidden="true" className="invisible col-start-1 row-start-1 space-y-6">
      <LevelCopy as="p" title={title} text={text} />
      <div className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="h-11.5" />
          <div className="h-11.5" />
        </div>
        <p className="text-body2-s">{'\u00a0'}</p>
      </div>
    </div>
  );
}
