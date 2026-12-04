import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

const TYPE_SCALE_CLASSES = [
  'h1',
  'h2',
  'h3',
  'subtitle-l',
  'subtitle-m',
  'body-l',
  'body-m',
  'body-s',
  'body2-m',
  'body2-s',
  'label-m',
  'label-s',
  'caption',
  'reading',
] as const;

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [{ text: [...TYPE_SCALE_CLASSES] }],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
