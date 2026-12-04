export const RANKS = [
  { key: 'talaba', label: 'Talaba', icon: 'graduation-cap', minXp: 0 },
  { key: 'stajyor', label: 'Stajyor', icon: 'notebook-pen', minXp: 200 },
  { key: 'huquqshunos', label: 'Huquqshunos', icon: 'scale', minXp: 500 },
  { key: 'yuriskonsult', label: 'Yuriskonsult', icon: 'briefcase', minXp: 800 },
  { key: 'notarius', label: 'Notarius', icon: 'stamp', minXp: 1200 },
  { key: 'advokat', label: 'Advokat', icon: 'shield', minXp: 1700 },
  { key: 'tergovchi', label: 'Tergovchi', icon: 'search', minXp: 2300 },
  { key: 'prokuror', label: 'Prokuror', icon: 'shield-check', minXp: 3000 },
  { key: 'sudya', label: 'Sudya', icon: 'gavel', minXp: 4000 },
  { key: 'oliy_sud_sudyasi', label: 'Oliy sud sudyasi', icon: 'landmark', minXp: 5000 },
  {
    key: 'konstitutsiyaviy_sud_sudyasi',
    label: 'Konstitutsiyaviy sud sudyasi',
    icon: 'scroll-text',
    minXp: 6500,
  },
  { key: 'huquq_akademigi', label: 'Huquq akademigi', icon: 'award', minXp: 8000 },
] as const;

export type RankDefinition = (typeof RANKS)[number];
export type RankKey = RankDefinition['key'];
export type RankIcon = RankDefinition['icon'];

export const RANK_KEYS = [
  'talaba',
  'stajyor',
  'huquqshunos',
  'yuriskonsult',
  'notarius',
  'advokat',
  'tergovchi',
  'prokuror',
  'sudya',
  'oliy_sud_sudyasi',
  'konstitutsiyaviy_sud_sudyasi',
  'huquq_akademigi',
] as const satisfies readonly RankKey[];

export type RankInfo = {
  key: RankKey;
  label: string;
  icon: RankIcon;
  minXp: number;
  nextMinXp: number | null;
  nextLabel: string | null;
};

export function getRankForXp(xp: number): RankInfo {
  const safeXp = Number.isFinite(xp) ? Math.max(0, xp) : 0;
  let currentIndex = 0;
  for (let i = 1; i < RANKS.length; i += 1) {
    const candidate = RANKS[i];
    if (candidate && safeXp >= candidate.minXp) {
      currentIndex = i;
    }
  }
  const current = RANKS[currentIndex] ?? RANKS[0];
  const next = RANKS[currentIndex + 1];
  return {
    key: current.key,
    label: current.label,
    icon: current.icon,
    minXp: current.minXp,
    nextMinXp: next ? next.minXp : null,
    nextLabel: next ? next.label : null,
  };
}
