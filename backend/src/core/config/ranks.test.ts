import { describe, expect, it } from 'vitest';
import { RANKS, RANK_KEYS, getRankForXp } from './ranks.js';

describe('RANKS', () => {
  it('defines all 12 ranks in strictly ascending minXp order with unique keys and icons', () => {
    expect(RANKS).toHaveLength(12);
    expect(RANK_KEYS).toEqual(RANKS.map((rank) => rank.key));
    expect(new Set(RANK_KEYS).size).toBe(12);
    expect(new Set(RANKS.map((rank) => rank.icon)).size).toBe(12);
    expect(RANKS[0].minXp).toBe(0);
    for (let i = 1; i < RANKS.length; i += 1) {
      expect(RANKS[i]!.minXp).toBeGreaterThan(RANKS[i - 1]!.minXp);
    }
  });
});

describe('getRankForXp', () => {
  it('returns Talaba at 0 and 199 XP with Stajyor as next rank', () => {
    const expected = {
      key: 'talaba',
      label: 'Talaba',
      icon: 'graduation-cap',
      minXp: 0,
      nextMinXp: 200,
      nextLabel: 'Stajyor',
    };
    expect(getRankForXp(0)).toEqual(expected);
    expect(getRankForXp(199)).toEqual(expected);
  });

  it('promotes to Stajyor at exactly 200 XP', () => {
    expect(getRankForXp(200)).toEqual({
      key: 'stajyor',
      label: 'Stajyor',
      icon: 'notebook-pen',
      minXp: 200,
      nextMinXp: 500,
      nextLabel: 'Huquqshunos',
    });
  });

  it('returns Huquq akademigi at 8000 and above with null nextMinXp and nextLabel', () => {
    const expected = {
      key: 'huquq_akademigi',
      label: 'Huquq akademigi',
      icon: 'award',
      minXp: 8000,
      nextMinXp: null,
      nextLabel: null,
    };
    expect(getRankForXp(8000)).toEqual(expected);
    expect(getRankForXp(15000)).toEqual(expected);
  });

  it('resolves exact boundaries for every rank', () => {
    for (let i = 0; i < RANKS.length; i += 1) {
      const rank = RANKS[i]!;
      const next = RANKS[i + 1];
      if (i > 0) {
        const prev = RANKS[i - 1]!;
        expect(getRankForXp(rank.minXp - 1)).toEqual({
          key: prev.key,
          label: prev.label,
          icon: prev.icon,
          minXp: prev.minXp,
          nextMinXp: rank.minXp,
          nextLabel: rank.label,
        });
      }
      expect(getRankForXp(rank.minXp)).toEqual({
        key: rank.key,
        label: rank.label,
        icon: rank.icon,
        minXp: rank.minXp,
        nextMinXp: next ? next.minXp : null,
        nextLabel: next ? next.label : null,
      });
    }
  });

  it('clamps negative and non-finite XP to Talaba', () => {
    const talaba = getRankForXp(0);
    expect(getRankForXp(-100)).toEqual(talaba);
    expect(getRankForXp(Number.NaN)).toEqual(talaba);
    expect(getRankForXp(Number.POSITIVE_INFINITY)).toEqual(talaba);
  });
});
