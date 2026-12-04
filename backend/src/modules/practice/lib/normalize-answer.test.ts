import { describe, expect, it } from 'vitest';
import { isOpenAnswerMatch, normalizeOpenAnswer } from './normalize-answer.js';

describe('normalizeOpenAnswer', () => {
  it('trims, collapses internal whitespace, lowercases, and strips trailing punctuation', () => {
    expect(normalizeOpenAnswer('  Oliy   Majlis .  ')).toBe('oliy majlis');
    expect(normalizeOpenAnswer('Konstitutsiya!,;.')).toBe('konstitutsiya');
    expect(normalizeOpenAnswer('3.5.')).toBe('3.5');
    expect(normalizeOpenAnswer('   ...   ')).toBe('');
  });

  it('normalizes all apostrophe variants to ASCII apostrophe', () => {
    const variants = [
      "O'zbekiston",
      'Oʻzbekiston',
      'Oʼzbekiston',
      'O‘zbekiston',
      'O’zbekiston',
      'O`zbekiston',
    ];
    for (const variant of variants) {
      expect(normalizeOpenAnswer(variant)).toBe("o'zbekiston");
    }
  });

  it('transliterates Uzbek Cyrillic to Latin accurately', () => {
    expect(normalizeOpenAnswer('Ўзбекистон')).toBe("o'zbekiston");
    expect(normalizeOpenAnswer('Ғалаба')).toBe("g'alaba");
    expect(normalizeOpenAnswer('Қонун')).toBe('qonun');
    expect(normalizeOpenAnswer('Ҳуқуқ')).toBe('huquq');
    expect(normalizeOpenAnswer('Шартнома')).toBe('shartnoma');
    expect(normalizeOpenAnswer('Чора')).toBe('chora');
    expect(normalizeOpenAnswer('Ёшлар')).toBe('yoshlar');
    expect(normalizeOpenAnswer('Юридик')).toBe('yuridik');
    expect(normalizeOpenAnswer('Ягона')).toBe('yagona');
    expect(normalizeOpenAnswer('Ер')).toBe('yer');
    expect(normalizeOpenAnswer('Президент')).toBe('prezident');
    expect(normalizeOpenAnswer('Эркинлик')).toBe('erkinlik');
  });

  it('handles ц (ts vs s) and ъ/ь cleanly', () => {
    expect(normalizeOpenAnswer('Конституция')).toBe('konstitutsiya');
    expect(normalizeOpenAnswer('Акция')).toBe('aksiya');
    expect(normalizeOpenAnswer('Санкция')).toBe('sanksiya');
    expect(normalizeOpenAnswer('Цирк')).toBe('sirk');
    expect(normalizeOpenAnswer('Маъмурий')).toBe("ma'muriy");
    expect(normalizeOpenAnswer('Меъёр')).toBe("me'yor");
    expect(normalizeOpenAnswer('Субъект')).toBe('subyekt');
    expect(normalizeOpenAnswer('Судья')).toBe('sudya');
  });

  it('normalizes decomposed NFD Cyrillic characters', () => {
    const nfd = 'У\u0306збекистон';
    expect(normalizeOpenAnswer(nfd)).toBe("o'zbekiston");
  });
});

describe('isOpenAnswerMatch', () => {
  it('matches all Uzbek apostrophe, case, whitespace, Cyrillic, and punctuation variants', () => {
    const accepted = ["O'zbekiston"];
    expect(isOpenAnswerMatch('Oʻzbekiston ', accepted)).toBe(true);
    expect(isOpenAnswerMatch("o'zbekiston", accepted)).toBe(true);
    expect(isOpenAnswerMatch('ўзбекистон.', accepted)).toBe(true);
    expect(isOpenAnswerMatch('ЎЗБЕКИСТОН!', accepted)).toBe(true);
    expect(isOpenAnswerMatch('Qozogʻiston', accepted)).toBe(false);
  });

  it('rejects empty or punctuation-only input', () => {
    expect(isOpenAnswerMatch('', [''])).toBe(false);
    expect(isOpenAnswerMatch('   ', ['   '])).toBe(false);
    expect(isOpenAnswerMatch('...', ['a'])).toBe(false);
  });
});
