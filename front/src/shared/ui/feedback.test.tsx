import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './button';
import { ConfirmDialog } from './confirm-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './dialog';
import { EmptyState } from './empty-state';
import { ErrorState } from './error-state';
import { FormError } from './form-error';
import { Skeleton } from './skeleton';
import { Toaster } from './toaster';

describe('Feedback components', () => {
  it('renders FormError only when message is provided', () => {
    const { rerender } = render(<FormError message={null} />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    rerender(<FormError message="Kod notoʻgʻri. Qayta tekshiring." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Kod notoʻgʻri. Qayta tekshiring.');
  });

  it('renders state titles as h3 unless titleAs is set', () => {
    render(
      <div>
        <EmptyState title="Boʻsh" />
        <EmptyState titleAs="h1" title="Topilmadi" />
        <ErrorState titleAs="h2" title="Xatolik" />
      </div>,
    );

    expect(screen.getByRole('heading', { level: 3, name: 'Boʻsh' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Topilmadi' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Xatolik' })).toBeInTheDocument();
  });

  it('renders EmptyState and ErrorState with retry action', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    render(
      <div>
        <EmptyState
          title="Hali test yechilmagan"
          description="Birinchi testingizni yeching"
          action={<Button>Testni boshlash</Button>}
        />
        <ErrorState
          title="Yuklab boʻlmadi"
          description="Internet aloqasini tekshiring"
          retryLabel="Qayta urinish"
          onRetry={onRetry}
        />
        <Skeleton className="h-6 w-24" />
        <Toaster />
      </div>,
    );

    expect(screen.getByRole('heading', { name: 'Hali test yechilmagan' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Testni boshlash' })).toBeInTheDocument();

    expect(screen.getByRole('alert')).toHaveTextContent('Yuklab boʻlmadi');
    await user.click(screen.getByRole('button', { name: 'Qayta urinish' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('opens and closes Dialog', async () => {
    const user = userEvent.setup();

    render(
      <Dialog>
        <DialogTrigger asChild>
          <Button>Oyna</Button>
        </DialogTrigger>
        <DialogContent closeLabel="Yopish">
          <DialogHeader>
            <DialogTitle>PRO faollashtirish</DialogTitle>
            <DialogDescription>Kodni kiriting</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button>Tayyor</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>,
    );

    await user.click(screen.getByRole('button', { name: 'Oyna' }));
    expect(await screen.findByRole('dialog')).toBeVisible();
    expect(screen.getByText('PRO faollashtirish')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Yopish' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('confirms and closes ConfirmDialog', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn().mockResolvedValue(undefined);

    render(
      <ConfirmDialog
        trigger={<Button variant="destructive">Oʻchirish</Button>}
        title="Testni yakunlaysizmi?"
        description="Javob berilmagan 3 ta savol bor"
        confirmLabel="Yakunlash"
        cancelLabel="Bekor qilish"
        onConfirm={onConfirm}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Oʻchirish' }));
    expect(await screen.findByRole('alertdialog')).toBeVisible();
    expect(screen.getByText('Javob berilmagan 3 ta savol bor')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Yakunlash' }));
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('catches rejected onConfirm and keeps ConfirmDialog open', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn().mockRejectedValueOnce(new Error('Network error'));

    render(
      <ConfirmDialog
        trigger={<Button variant="destructive">Oʻchirish</Button>}
        title="Testni yakunlaysizmi?"
        confirmLabel="Yakunlash"
        cancelLabel="Bekor qilish"
        onConfirm={onConfirm}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Oʻchirish' }));
    expect(await screen.findByRole('alertdialog')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Yakunlash' }));
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(screen.getByRole('alertdialog')).toBeVisible();
  });
});
