import { CONTACTS } from '@/shared/config';

export type BuildOrderTextParams = Readonly<{
  title: string;
  price: string;
  greeting?: string | undefined;
}>;

export function buildOrderText({
  title,
  price,
  greeting = 'Buyurtma',
}: BuildOrderTextParams): string {
  return `${greeting}: ${title} (${price})`;
}

export function buildTelegramOrderUrl(orderText: string): string {
  const url = new URL(CONTACTS.telegramUrl);
  url.searchParams.set('text', orderText);
  return url.toString();
}
