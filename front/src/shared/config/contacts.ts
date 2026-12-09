export const CONTACTS = {
  telegramHandle: '@Nodirbek_Jalilov',
  telegramUrl: 'https://t.me/Nodirbek_Jalilov',
  instagramHandle: '@lex_line24',
  instagramUrl: 'https://instagram.com/lex_line24',
  phoneDisplay: '+998 99 514 71 48',
  phoneHref: 'tel:+998995147148',
  email: 'jnbek93@gmail.com',
  emailHref: 'mailto:jnbek93@gmail.com',
  cardNumber: '8600 3329 8588 3945',
  cardOwner: 'Jalilov N.',
  lawyerName: 'Nodirbek Jalilov',
  developerName: 'Muxsinjon',
  developerUrl: 'https://www.muxsinjon.uz/dev',
} as const;

export const OFFICIAL_SOURCES = [
  { label: 'Lex.uz', url: 'https://lex.uz' },
  { label: 'Huquqiyportal.uz', url: 'https://huquqiyportal.uz' },
  { label: 'Regulation.gov.uz', url: 'https://regulation.gov.uz' },
  { label: 'My.gov.uz', url: 'https://my.gov.uz' },
  { label: 'Telegram', url: CONTACTS.telegramUrl },
  { label: 'Instagram', url: CONTACTS.instagramUrl },
] as const;

export type OfficialSource = (typeof OFFICIAL_SOURCES)[number];
