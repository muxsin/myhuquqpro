import MarkdownIt from 'markdown-it';
import sanitizeHtml from 'sanitize-html';
import { ARTICLE_WORDS_PER_MINUTE } from '../../core/config/articles.js';

export type ArticleTocItem = {
  id: string;
  text: string;
  level: 2 | 3 | 4;
};

export type RenderedArticle = {
  html: string;
  toc: ArticleTocItem[];
  readingMinutes: number;
};

const ALLOWED_TAGS = [
  'p',
  'h2',
  'h3',
  'h4',
  'ul',
  'ol',
  'li',
  'blockquote',
  'strong',
  'em',
  'a',
  'code',
  'pre',
  'hr',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'br',
];

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: ALLOWED_TAGS,
  allowedAttributes: {
    a: ['href', 'rel'],
    h2: ['id'],
    h3: ['id'],
    h4: ['id'],
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowProtocolRelative: false,
  disallowedTagsMode: 'discard',
  transformTags: {
    h1: 'h2',
    h5: 'h4',
    h6: 'h4',
    a: (tagName, attribs) => ({
      tagName,
      attribs: {
        ...attribs,
        rel: 'noopener noreferrer nofollow',
      },
    }),
  },
};

const CYRILLIC_VOWELS = new Set(['а', 'е', 'ё', 'и', 'о', 'у', 'ў', 'э', 'ю', 'я']);
const WORD_BREAK_BEFORE_E_RE = /[\s\-'"(\u02BB\u02BC\u2018\u2019`ъь]/;
const APOSTROPHE_RE = /['\u02BB\u02BC\u2018\u2019`]/g;

const CYRILLIC_MAP: Readonly<Record<string, string>> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  ё: 'yo',
  ж: 'j',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'x',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ъ: '',
  ы: 'i',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
  ў: 'o',
  қ: 'q',
  ғ: 'g',
  ҳ: 'h',
};

const RESERVED_HEADING_IDS = new Set([
  'constructor',
  'prototype',
  'proto',
  'tostring',
  'valueof',
  'hasownproperty',
  'location',
  'window',
  'document',
  'self',
  'top',
  'parent',
  'frames',
  'history',
  'navigator',
  'screen',
  'name',
  'length',
]);

const HEADING_LEVEL_MAP: Readonly<Record<string, 2 | 3 | 4>> = {
  h1: 2,
  h2: 2,
  h3: 3,
  h4: 4,
  h5: 4,
  h6: 4,
};

const MARKDOWN_LINK_RE = /!?\[([^[\]]*)\]\([^()]*\)/g;
const WORD_CHAR_RE = /[\p{L}\p{N}]/u;

function transliterateCyrillic(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i] ?? '';
    const prev = i > 0 ? input[i - 1] : undefined;

    if (ch === 'е') {
      const startsSyllable =
        prev === undefined || CYRILLIC_VOWELS.has(prev) || WORD_BREAK_BEFORE_E_RE.test(prev);
      out += startsSyllable ? 'ye' : 'e';
      continue;
    }

    if (ch === 'ц') {
      out += prev !== undefined && CYRILLIC_VOWELS.has(prev) ? 'ts' : 's';
      continue;
    }

    out += CYRILLIC_MAP[ch] ?? ch;
  }
  return out;
}

function slugifyHeading(text: string): string {
  const lowered = text.normalize('NFC').toLowerCase().replace(APOSTROPHE_RE, '');
  const latin = transliterateCyrillic(lowered);
  const slug = latin.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const base = slug.length > 0 ? slug : 'section';
  return RESERVED_HEADING_IDS.has(base) ? `section-${base}` : base;
}

function extractInlinePlainText(
  children: readonly { type: string; content: string }[] | null,
): string {
  if (!children) return '';
  let raw = '';
  for (const child of children) {
    if (child.type === 'text' || child.type === 'code_inline' || child.type === 'image') {
      raw += child.content;
    } else if (child.type === 'softbreak' || child.type === 'hardbreak') {
      raw += ' ';
    }
  }
  return raw.replace(/\s+/g, ' ').trim();
}

export function computeReadingMinutes(markdown: string): number {
  const plain = markdown.replace(MARKDOWN_LINK_RE, '$1');
  const words = plain.split(/\s+/).filter((token) => WORD_CHAR_RE.test(token)).length;
  return Math.max(1, Math.ceil(words / ARTICLE_WORDS_PER_MINUTE));
}

export function renderArticleMarkdown(markdown: string): RenderedArticle {
  const md = new MarkdownIt({
    html: false,
    linkify: false,
    typographer: false,
    breaks: false,
  });

  const tokens = md.parse(markdown, {});
  const toc: ArticleTocItem[] = [];
  const usedIds = new Set<string>();

  for (let i = 0; i < tokens.length; i += 1) {
    const open = tokens[i];
    if (open?.type !== 'heading_open') continue;

    const level = HEADING_LEVEL_MAP[open.tag] ?? 2;
    const tag = `h${level}`;
    open.tag = tag;

    const inline = tokens[i + 1];
    const close = tokens[i + 2];
    if (close?.type === 'heading_close') {
      close.tag = tag;
    }

    const plainText = inline?.type === 'inline' ? extractInlinePlainText(inline.children) : '';
    const baseId = slugifyHeading(plainText);
    let id = baseId;
    let suffix = 2;
    while (usedIds.has(id)) {
      id = `${baseId}-${suffix}`;
      suffix += 1;
    }
    usedIds.add(id);
    open.attrSet('id', id);

    if (plainText.length > 0) {
      toc.push({ id, text: plainText, level });
    }
  }

  const rawHtml = md.renderer.render(tokens, md.options, {});
  const html = sanitizeHtml(rawHtml, SANITIZE_OPTIONS).trim();
  const readingMinutes = computeReadingMinutes(markdown);

  return { html, toc, readingMinutes };
}
