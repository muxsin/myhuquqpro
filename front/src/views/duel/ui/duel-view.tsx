'use client';

import { AlertCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSession } from '@/entities/session';
import { DuelInvite, useCreateDuel } from '@/features/create-duel';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormError,
} from '@/shared/ui';
import { MyDuelsList } from '@/widgets/my-duels';

export type DuelViewProps = Readonly<{
  isLegacy?: boolean | undefined;
}>;

export function DuelView({ isLegacy = false }: DuelViewProps) {
  const t = useTranslations('duel');
  const tAuth = useTranslations('auth');
  const { user, isLoading } = useSession();
  const { create, isPending, errorMessage } = useCreateDuel();

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="space-y-1.5">
        <h1 className="text-h2 text-foreground">{t('title')}</h1>
        <p className="text-body-s text-muted-foreground">{t('subtitle')}</p>
      </div>

      {isLegacy ? (
        <Card className="border-warning/40 bg-warning-soft/40">
          <CardHeader className="space-y-1.5 pb-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="size-5 shrink-0 text-warning" aria-hidden="true" />
              <CardTitle>{t('legacyTitle')}</CardTitle>
            </div>
            <CardDescription className="text-foreground">{t('legacyDescription')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 pt-0">
            <FormError message={errorMessage} />
            {user ? (
              <Button type="button" loading={isPending} onClick={create}>
                {t('createNewDuel')}
              </Button>
            ) : !isLoading ? (
              <Button asChild>
                <Link href={`${ROUTES.login}?next=${encodeURIComponent(ROUTES.duel)}`}>
                  {tAuth('signIn')}
                </Link>
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <DuelInvite />

      {!isLoading && user ? <MyDuelsList hideCreateCta /> : null}
    </section>
  );
}
