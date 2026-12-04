import { cva, type VariantProps } from 'class-variance-authority';
import { Link } from '@/shared/i18n';
import { cn } from '@/shared/lib';

const logoTextVariants = cva('font-semibold tracking-tight text-foreground select-none', {
  variants: {
    size: {
      sm: 'text-body-l',
      default: 'text-subtitle-m',
      lg: 'text-subtitle-l',
    },
  },
  defaultVariants: {
    size: 'default',
  },
});

const logoMarkVariants = cva('shrink-0', {
  variants: {
    size: {
      sm: 'size-6',
      default: 'size-7',
      lg: 'size-8',
    },
  },
  defaultVariants: {
    size: 'default',
  },
});

export type LogoProps = VariantProps<typeof logoTextVariants> & {
  href?: string | undefined;
  showWordmark?: boolean | undefined;
  label?: string | undefined;
  className?: string | undefined;
};

export function Logo({
  href,
  showWordmark = true,
  size,
  label = 'MyHuquqPro',
  className,
}: LogoProps) {
  const content = (
    <>
      <svg
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={logoMarkVariants({ size })}
        aria-hidden="true"
      >
        <rect width="32" height="32" rx="8" className="fill-primary" />
        <path
          d="M16 7.5V23.5M10.5 11.5H21.5M10.5 11.5L8.25 16.5C8.25 17.74 9.26 18.75 10.5 18.75C11.74 18.75 12.75 17.74 12.75 16.5L10.5 11.5ZM21.5 11.5L19.25 16.5C19.25 17.74 20.26 18.75 21.5 18.75C22.74 18.75 23.75 17.74 23.75 16.5L21.5 11.5ZM12 23.5H20"
          className="stroke-primary-foreground"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="25" cy="7" r="2.5" className="fill-accent" />
      </svg>
      {showWordmark ? (
        <span className={logoTextVariants({ size })}>
          MyHuquq<span className="text-accent">Pro</span>
        </span>
      ) : null}
    </>
  );

  const wrapperClass = cn(
    'inline-flex items-center gap-2 rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring',
    className,
  );

  if (href !== undefined) {
    return (
      <Link href={href} aria-label={label} className={wrapperClass}>
        {content}
      </Link>
    );
  }

  return (
    <span aria-label={showWordmark ? undefined : label} className={wrapperClass}>
      {content}
    </span>
  );
}
