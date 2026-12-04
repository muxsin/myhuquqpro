const CYRILLIC_VOWELS = new Set(['а', 'е', 'ё', 'и', 'о', 'у', 'ў', 'э', 'ю', 'я']);
const WORD_BREAK_BEFORE_E_RE = /[\s\-'"(\u02BB\u02BC\u2018\u2019`ъь]/;
const APOSTROPHE_VARIANTS_RE = /['\u02BB\u02BC\u2018\u2019`]/g;
const TRAILING_PUNCTUATION_RE = /[.,;!]+$/;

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
  ч: 'ch',
  ш: 'sh',
  щ: 'sh',
  ы: 'i',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
  ў: "o'",
  қ: 'q',
  ғ: "g'",
  ҳ: 'h',
};

function transliterateUzbekCyrillic(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i] ?? '';
    const prev = i > 0 ? input[i - 1] : undefined;
    const next = i + 1 < input.length ? input[i + 1] : undefined;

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

    if (ch === 'ъ') {
      out += next === 'е' ? '' : "'";
      continue;
    }

    out += CYRILLIC_MAP[ch] ?? ch;
  }
  return out;
}

export function normalizeOpenAnswer(input: string): string {
  const collapsed = input.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
  const latin = transliterateUzbekCyrillic(collapsed);
  return latin
    .replace(APOSTROPHE_VARIANTS_RE, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .replace(TRAILING_PUNCTUATION_RE, '')
    .trim();
}

export function isOpenAnswerMatch(input: string, acceptedAnswers: readonly string[]): boolean {
  const normalizedInput = normalizeOpenAnswer(input);
  if (normalizedInput.length === 0) return false;
  return acceptedAnswers.some((accepted) => normalizeOpenAnswer(accepted) === normalizedInput);
}
