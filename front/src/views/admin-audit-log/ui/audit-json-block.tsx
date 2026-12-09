type AuditJsonBlockProps = {
  label: string;
  value: unknown;
  emptyLabel: string;
};

export function AuditJsonBlock({ label, value, emptyLabel }: AuditJsonBlockProps) {
  const text = value === null || value === undefined ? null : JSON.stringify(value, null, 2);

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-label-m text-foreground">{label}</h3>
      {text === null ? (
        <p className="text-body2-s text-muted-foreground">{emptyLabel}</p>
      ) : (
        <pre
          tabIndex={0}
          className="max-h-80 overflow-auto rounded-control border border-border bg-canvas p-3 text-caption whitespace-pre-wrap break-all text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          {text}
        </pre>
      )}
    </section>
  );
}
