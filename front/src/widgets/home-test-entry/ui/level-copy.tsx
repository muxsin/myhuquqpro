export type LevelCopyProps = Readonly<{
  title: string;
  text: string;
  as?: 'h1' | 'p' | undefined;
}>;

export function LevelCopy({ title, text, as: Title = 'h1' }: LevelCopyProps) {
  return (
    <div className="space-y-4">
      <Title className="text-h1 text-balance text-foreground max-xs:text-h2">{title}</Title>
      <p className="max-w-xl text-body-s text-pretty text-muted-foreground">{text}</p>
    </div>
  );
}
