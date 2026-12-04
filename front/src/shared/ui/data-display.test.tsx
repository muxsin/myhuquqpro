import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Avatar, AvatarFallback } from './avatar';
import { Badge } from './badge';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from './card';
import { DataTable } from './data-table';
import { DataTablePagination } from './data-table-pagination';
import { DetailList } from './detail-list';
import { Progress } from './progress';
import { Separator } from './separator';
import { TruncatedText } from './truncated-text';

describe('Data display components', () => {
  it('renders Card subparts and Badge variants', () => {
    render(
      <Card>
        <CardHeader>
          <CardTitle>Konstitutsiya</CardTitle>
          <CardDescription>30 ta savol</CardDescription>
          <CardAction>
            <Badge variant="accent">PRO</Badge>
          </CardAction>
        </CardHeader>
        <CardContent>
          <Badge variant="success" size="sm">
            Toʻgʻri
          </Badge>
          <Badge variant="destructive">Xato</Badge>
          <Badge variant="warning">Diqqat</Badge>
          <Badge variant="info">Yangi</Badge>
          <Badge variant="solid">Asosiy</Badge>
        </CardContent>
        <CardFooter>Boshlash</CardFooter>
      </Card>,
    );

    expect(screen.getByRole('heading', { name: 'Konstitutsiya' })).toBeInTheDocument();
    expect(screen.getByText('PRO')).toBeInTheDocument();
    expect(screen.getByText('Toʻgʻri')).toBeInTheDocument();
    expect(screen.getByText('Boshlash')).toBeInTheDocument();
  });

  it('renders Progress clamped between 0 and 100', () => {
    const { rerender } = render(<Progress value={60} aria-label="Jarayon" />);
    expect(screen.getByRole('progressbar', { name: 'Jarayon' })).toHaveAttribute(
      'aria-valuenow',
      '60',
    );

    rerender(<Progress value={140} tone="primary" aria-label="Jarayon" />);
    expect(screen.getByRole('progressbar', { name: 'Jarayon' })).toHaveAttribute(
      'aria-valuenow',
      '100',
    );
  });

  it('renders DataTable states and DataTablePagination controls', async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    const onPageChange = vi.fn();

    type Row = { id: string; title: string; count: number };
    const columns = [
      { id: 'title', header: 'Mavzu', cell: (row: Row) => row.title },
      { id: 'count', header: 'Savollar', cell: (row: Row) => row.count, align: 'right' as const },
    ];

    const { rerender } = render(
      <DataTable
        caption="Mavzular"
        columns={columns}
        data={[{ id: '1', title: 'Mehnat huquqi', count: 25 }]}
        getRowKey={(row) => row.id}
        onRowClick={onRowClick}
      />,
    );

    await user.click(screen.getByText('Mehnat huquqi'));
    expect(onRowClick).toHaveBeenCalledWith({ id: '1', title: 'Mehnat huquqi', count: 25 });

    rerender(
      <DataTable
        columns={columns}
        data={[]}
        getRowKey={(row) => row.id}
        emptyState={<p>Mavzular topilmadi</p>}
      />,
    );
    expect(screen.getByText('Mavzular topilmadi')).toBeInTheDocument();

    rerender(<DataTable columns={columns} data={[]} getRowKey={(row) => row.id} loading />);
    expect(screen.getByRole('table')).toBeInTheDocument();

    render(
      <DataTablePagination
        page={2}
        pageSize={10}
        total={30}
        previousLabel="Oldingi"
        nextLabel="Keyingi"
        onPageChange={onPageChange}
      />,
    );

    expect(screen.getByText('2 / 3')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Oldingi' }));
    await user.click(screen.getByRole('button', { name: 'Keyingi' }));
    expect(onPageChange).toHaveBeenNthCalledWith(1, 1);
    expect(onPageChange).toHaveBeenNthCalledWith(2, 3);
  });

  it('renders TruncatedText, DetailList, Avatar, and Separator', async () => {
    const user = userEvent.setup();

    render(
      <div>
        <TruncatedText text="Juda uzun huquqiy atama" lines={2} />
        <TruncatedText text="Qisqa matn" showTooltip={false} />
        <Separator />
        <DetailList
          columns={2}
          items={[
            { id: 'score', label: 'Ball', value: '23 / 30' },
            { id: 'time', label: 'Vaqt', value: '12:40' },
          ]}
        />
        <Avatar size="lg">
          <AvatarFallback>MJ</AvatarFallback>
        </Avatar>
      </div>,
    );

    await user.hover(screen.getByText('Juda uzun huquqiy atama'));
    expect((await screen.findAllByText('Juda uzun huquqiy atama')).length).toBeGreaterThan(0);
    expect(screen.getByText('23 / 30')).toBeInTheDocument();
    expect(screen.getByText('MJ')).toBeInTheDocument();
    expect(screen.getByText('Qisqa matn')).toBeInTheDocument();
  });
});
