'use client';

import { useTranslations } from 'next-intl';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { cn } from '@/shared/lib';
import { Button, type ButtonProps } from '@/shared/ui';
import { useStartCourseStage, type CourseStageKind } from '../model/use-start-course-stage';

export type StartCourseStageButtonProps = Readonly<{
  kind: CourseStageKind;
  topicId: string;
  label: string;
  disabled?: boolean | undefined;
  disabledReason?: string | undefined;
  variant?: ButtonProps['variant'];
  className?: string | undefined;
}>;

export function StartCourseStageButton({
  kind,
  topicId,
  label,
  disabled = false,
  disabledReason,
  variant = 'default',
  className,
}: StartCourseStageButtonProps) {
  const t = useTranslations('course');
  const { start, isPending, profileNameRequired } = useStartCourseStage({ kind, topicId });

  return (
    <div className={cn('space-y-2', className)}>
      <Button
        type="button"
        variant={variant}
        loading={isPending}
        disabled={disabled}
        disabledReason={disabledReason}
        onClick={start}
        className="w-full sm:w-auto"
      >
        {label}
      </Button>

      {profileNameRequired ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-warning/30 bg-warning-soft px-3 py-2 text-body2-s text-warning-soft-foreground"
        >
          <span>{t('errors.profileNameRequired')}</span>
          <Link href={ROUTES.profile} className="font-semibold underline underline-offset-4">
            {t('goToProfile')}
          </Link>
        </div>
      ) : null}
    </div>
  );
}
