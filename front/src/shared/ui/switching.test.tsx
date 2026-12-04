import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from './popover';
import { SegmentedControl } from './segmented-control';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from './sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './tabs';

describe('Switching components', () => {
  it('switches Tabs panels on click', async () => {
    const user = userEvent.setup();

    render(
      <Tabs defaultValue="practice">
        <TabsList>
          <TabsTrigger value="practice">Mashq</TabsTrigger>
          <TabsTrigger value="exam">Imtihon</TabsTrigger>
        </TabsList>
        <TabsContent value="practice">Mashq rejimi</TabsContent>
        <TabsContent value="exam">Imtihon rejimi</TabsContent>
      </Tabs>,
    );

    expect(screen.getByText('Mashq rejimi')).toBeVisible();
    await user.click(screen.getByRole('tab', { name: 'Imtihon' }));
    expect(screen.getByText('Imtihon rejimi')).toBeVisible();
  });

  it('handles click and keyboard navigation in SegmentedControl', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();

    render(
      <SegmentedControl
        aria-label="Til"
        value="uz"
        onValueChange={onValueChange}
        options={[
          { value: 'uz', label: 'UZ' },
          { value: 'ru', label: 'RU' },
          { value: 'en', label: 'EN', disabled: true },
        ]}
      />,
    );

    const uzRadio = screen.getByRole('radio', { name: 'UZ' });
    const ruRadio = screen.getByRole('radio', { name: 'RU' });
    const enRadio = screen.getByRole('radio', { name: 'EN' });

    expect(uzRadio).toHaveAttribute('aria-checked', 'true');
    expect(enRadio).toHaveAttribute('aria-disabled', 'true');

    uzRadio.focus();
    await user.keyboard('{ArrowRight}');
    expect(onValueChange).toHaveBeenCalledWith('ru');

    await user.click(ruRadio);
    expect(onValueChange).toHaveBeenCalledTimes(2);
  });

  it('opens DropdownMenu and Popover from triggers', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();

    render(
      <div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button>Menyu</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLabel>Boʻlimlar</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onSelect}>Cheatsheet</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Popover>
          <PopoverTrigger asChild>
            <Button variant="secondary">Maʼlumot</Button>
          </PopoverTrigger>
          <PopoverContent>Qoʻshimcha izoh</PopoverContent>
        </Popover>
      </div>,
    );

    await user.click(screen.getByRole('button', { name: 'Menyu' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Cheatsheet' }));
    expect(onSelect).toHaveBeenCalledOnce();

    await user.click(screen.getByRole('button', { name: 'Maʼlumot' }));
    expect(await screen.findByText('Qoʻshimcha izoh')).toBeVisible();
  });

  it('opens and closes Sheet', async () => {
    const user = userEvent.setup();

    render(
      <Sheet>
        <SheetTrigger asChild>
          <Button>Navigatsiya</Button>
        </SheetTrigger>
        <SheetContent closeLabel="Yopish">
          <SheetHeader>
            <SheetTitle>Menyu</SheetTitle>
            <SheetDescription>Asosiy sahifalar</SheetDescription>
          </SheetHeader>
          <SheetFooter>
            <span>MyHuquqPro</span>
          </SheetFooter>
        </SheetContent>
      </Sheet>,
    );

    await user.click(screen.getByRole('button', { name: 'Navigatsiya' }));
    expect(await screen.findByRole('dialog')).toBeVisible();
    expect(screen.getByText('Asosiy sahifalar')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Yopish' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
