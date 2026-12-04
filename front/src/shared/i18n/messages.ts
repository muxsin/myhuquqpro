import type enMessages from './messages/en.json';
import type ruMessages from './messages/ru.json';
import type uzMessages from './messages/uz.json';
import type { AppLocale } from './routing';

export type Messages = typeof uzMessages;

type ExactMessages<Expected, Actual> = [Expected] extends [Actual]
  ? [Actual] extends [Expected]
    ? true
    : false
  : false;

type AssertTrue<T extends true> = T;

export type RuMessageCheck = AssertTrue<ExactMessages<Messages, typeof ruMessages>>;
export type EnMessageCheck = AssertTrue<ExactMessages<Messages, typeof enMessages>>;

declare module 'next-intl' {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- next-intl AppConfig requires interface merging
  interface AppConfig {
    Locale: AppLocale;
    Messages: Messages;
  }
}
