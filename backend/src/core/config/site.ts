export const LANDING_SLUGS = [
  'huquq-milliy-sertifikat',
  'aliment-undirish-tartibi',
  'mehnat-tatili-va-mehnat-huquqi',
  'advokat-va-yuridik-maslahat',
  'qonun-va-konstitutsiya-testlari',
  'huquqiy-maqolalar-va-tahlil',
] as const;

export type LandingSlug = (typeof LANDING_SLUGS)[number];

export type TickerLineConfig = {
  text: { uz: string };
  url: string | null;
};

export const DEFAULT_TICKER_LINES: readonly TickerLineConfig[] = [
  {
    text: {
      uz: "Huquqshunoslik bo'yicha kunlik onlayn darslar va tahlillar Telegram kanalimizda!",
    },
    url: 'https://t.me/Nodirbek_Jalilov',
  },
  {
    text: {
      uz: "Yangi 40 ta rasmiy qonunchilik hujjati ro'yxati Shpargalka bo'limiga qo'shildi",
    },
    url: 'https://lex.uz',
  },
  {
    text: {
      uz: "O'quv kursida 15 talik oraliq va 20 talik yakuniy test (90%+) orqali rasmiy O'quv Sertifikatini oling!",
    },
    url: null,
  },
  {
    text: {
      uz: "Maqolangizni MyHuquqPro.uz da chop etish va Google'da indekslash xizmati ishga tushdi",
    },
    url: 'https://t.me/Nodirbek_Jalilov',
  },
];
