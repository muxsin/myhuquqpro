import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';
import { z } from 'zod';
import {
  articlesSeedFileSchema,
  cheatsheetItemsSeedFileSchema,
  collocationsSeedFileSchema,
  consultingCasesSeedFileSchema,
  landingPagesSeedFileSchema,
  lawsSeedFileSchema,
  lecturesSeedFileSchema,
  legalTermsSeedFileSchema,
  questionsSeedFileSchema,
  scenarioSetsSeedFileSchema,
  shopItemsSeedFileSchema,
  tickerSeedFileSchema,
  topicsSeedFileSchema,
  type ArticleSeed,
  type CheatsheetItemSeed,
  type CollocationSeed,
  type ConsultingCaseSeed,
  type LandingPageSeed,
  type LawSeed,
  type LectureSeed,
  type LegalTermSeed,
  type QuestionSeed,
  type ScenarioSetSeed,
  type ShopItemSeed,
  type TickerLineSeed,
  type TopicSeed,
} from '../seed/schemas.js';

const TOPIC_LUCIDE_ICONS: Record<string, string> = {
  konstitutsiya: 'scroll-text',
  nazariya: 'landmark',
  fuqarolik: 'file-text',
  oila: 'users',
  mehnat: 'briefcase',
  mamuriy: 'siren',
  jinoyat: 'scale',
  jinoyat_protsess: 'search',
  ekologiya: 'leaf',
  xalqaro: 'globe',
  istemolchi_im: 'shopping-bag',
  sud_huquq: 'gavel',
};

const LANDING_FILES = [
  'huquq-milliy-sertifikat.html',
  'aliment-undirish-tartibi.html',
  'mehnat-tatili-va-mehnat-huquqi.html',
  'advokat-va-yuridik-maslahat.html',
  'qonun-va-konstitutsiya-testlari.html',
  'huquqiy-maqolalar-va-tahlil.html',
] as const;

const rawTopicSchema = z.object({
  id: z.string(),
  name: z.string(),
  icon: z.string(),
  desc: z.string(),
});

const rawQuestionSchema = z.object({
  id: z.string(),
  topic: z.string(),
  type: z.enum(['y1', 'y2', 'open']).optional(),
  scenarioText: z.string().optional(),
  text: z.string(),
  options: z.array(z.string()).optional(),
  correct: z.number().int().optional(),
  acceptedAnswers: z.array(z.string()).optional(),
  displayAnswer: z.string().optional(),
  explanation: z.string(),
});

const rawArticleSchema = z.object({
  id: z.string(),
  category: z.string(),
  relatedTopic: z.string(),
  title: z.string(),
  summary: z.string(),
  date: z.string(),
  readTime: z.string(),
  paragraphs: z.array(z.string()),
});

const rawCheatsheetSchema = z.object({
  topic: z.string(),
  metric: z.string(),
  rule: z.string(),
});

const rawLegalTermSchema = z.object({
  en: z.string(),
  uz: z.string(),
  cat: z.string(),
  ex: z.string(),
});

const rawConsultingCaseSchema = z.object({
  badge: z.string(),
  title: z.string(),
  solution: z.string(),
});

const rawShopItemSchema = z.object({
  id: z.string(),
  category: z.string(),
  title: z.string(),
  price: z.string(),
  desc: z.string(),
});

const TARGET_CONSTS = new Set([
  'TOPICS',
  'DEFAULT_QUESTIONS',
  'CERT_Y1_EXTRA',
  'CERT_Y2_SETS',
  'CERT_OPEN_BANK',
  'LECTURES',
  'DEFAULT_ARTICLES',
  'CHEATSHEET_ITEMS',
  'OFFICIAL_40_LAWS',
  'LEGAL_EN_TERMS',
  'CONSULTING_CASES',
  'SHOP_ITEMS',
  'DEFAULT_TICKER_LINES',
]);

function evalAstNode(node: acorn.AnyNode): unknown {
  switch (node.type) {
    case 'Literal':
      return node.value;
    case 'TemplateLiteral':
      if (node.expressions.length > 0) {
        throw new Error('TemplateLiteral with expressions is not supported');
      }
      return node.quasis.map((q) => q.value.cooked ?? '').join('');
    case 'ArrayExpression':
      return node.elements.map((el) => {
        if (el === null) {
          throw new Error('Sparse array is not supported');
        }
        return evalAstNode(el);
      });
    case 'ObjectExpression': {
      const obj: Record<string, unknown> = {};
      for (const prop of node.properties) {
        if (prop.type !== 'Property' || prop.computed) {
          throw new Error(`Unsupported object property: ${prop.type}`);
        }
        let key: string;
        if (prop.key.type === 'Identifier') {
          key = prop.key.name;
        } else if (
          prop.key.type === 'Literal' &&
          (typeof prop.key.value === 'string' || typeof prop.key.value === 'number')
        ) {
          key = String(prop.key.value);
        } else {
          throw new Error(`Unsupported property key type: ${prop.key.type}`);
        }
        obj[key] = evalAstNode(prop.value);
      }
      return obj;
    }
    case 'UnaryExpression':
      if (
        node.operator === '-' &&
        node.argument.type === 'Literal' &&
        typeof node.argument.value === 'number'
      ) {
        return -node.argument.value;
      }
      throw new Error(`Unsupported UnaryExpression: ${node.operator}`);
    default:
      throw new Error(`Unsupported AST node type: ${node.type}`);
  }
}

function walkAst(node: acorn.AnyNode, visitor: (n: acorn.AnyNode) => void): void {
  visitor(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item !== null && typeof item === 'object' && 'type' in item) {
          walkAst(item as acorn.AnyNode, visitor);
        }
      }
    } else if (value !== null && typeof value === 'object' && 'type' in value) {
      walkAst(value as acorn.AnyNode, visitor);
    }
  }
}

function extractLegacyConstants(html: string): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  const scriptRegex = /<script([^>]*)>([\s\S]*?)<\/script>/gi;

  for (const match of html.matchAll(scriptRegex)) {
    const attrs = match[1] ?? '';
    const code = match[2] ?? '';
    if (/ld\+json/i.test(attrs) || code.trim().length === 0) {
      continue;
    }
    const ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script' });
    walkAst(ast, (node) => {
      if (
        node.type === 'VariableDeclarator' &&
        node.id.type === 'Identifier' &&
        TARGET_CONSTS.has(node.id.name) &&
        node.init !== null &&
        node.init !== undefined
      ) {
        result[node.id.name] = evalAstNode(node.init);
      }
    });
  }

  for (const name of TARGET_CONSTS) {
    if (!(name in result)) {
      throw new Error(`Missing constant ${name} in legacy/index.html`);
    }
  }

  return result;
}

function stripInlineHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractCollocations(html: string): CollocationSeed[] {
  const sectionMatch = /<!-- Legal English Collocations[\s\S]*?<\/div>\s*<\/div>/i.exec(html);
  if (!sectionMatch) {
    throw new Error('Could not locate collocations block in legacy/index.html');
  }
  const blockHtml = sectionMatch[0];
  const cardRegex =
    /<div class="bg-white p-3 rounded-xl border border-amber-200\/70">([\s\S]*?)<\/div>/gi;
  const items: CollocationSeed[] = [];
  let position = 1;

  for (const match of blockHtml.matchAll(cardRegex)) {
    const inner = match[1] ?? '';
    const strongMatch = /<strong>([\s\S]*?)<\/strong>([\s\S]*)/i.exec(inner);
    if (!strongMatch) {
      throw new Error(`Malformed collocation card: ${inner}`);
    }
    const rawPhrase = stripInlineHtml(strongMatch[1] ?? '')
      .replace(/:\s*$/, '')
      .trim();
    const meaningUz = stripInlineHtml(strongMatch[2] ?? '');
    items.push({
      position,
      phrase: rawPhrase,
      meaning: { uz: meaningUz },
    });
    position += 1;
  }

  return collocationsSeedFileSchema.parse(items);
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/['ʻʼ‘’`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function requireMatch(pattern: RegExp, input: string, label: string): string {
  const match = pattern.exec(input);
  const captured = match?.[1]?.trim();
  if (!captured) {
    throw new Error(`Missing ${label}`);
  }
  return captured;
}

function extractLandingPages(legacyDir: string): LandingPageSeed[] {
  const pages: LandingPageSeed[] = LANDING_FILES.map((fileName) => {
    const html = fs.readFileSync(path.join(legacyDir, fileName), 'utf8');
    const slug = fileName.replace(/\.html$/, '');
    const title = requireMatch(/<title>([\s\S]*?)<\/title>/i, html, `${fileName} title`);
    const description = requireMatch(
      /<meta\s+name="description"\s+content="([^"]*)"/i,
      html,
      `${fileName} description`,
    );
    const keywords = requireMatch(
      /<meta\s+name="keywords"\s+content="([^"]*)"/i,
      html,
      `${fileName} keywords`,
    );
    const articleHtml = requireMatch(
      /<article[^>]*>([\s\S]*?)<\/article>/i,
      html,
      `${fileName} article`,
    );
    const pill = requireMatch(/<span[^>]*>([\s\S]*?)<\/span>/i, articleHtml, `${fileName} pill`);
    const h1 = requireMatch(/<h1[^>]*>([\s\S]*?)<\/h1>/i, articleHtml, `${fileName} h1`);
    const lead = requireMatch(/<\/h1>\s*<p[^>]*>([\s\S]*?)<\/p>/i, articleHtml, `${fileName} lead`);

    const blocks: LandingPageSeed['blocks'] = [];
    const blockRegex = /<h2[^>]*>([\s\S]*?)<\/h2>\s*<p[^>]*>([\s\S]*?)<\/p>/gi;
    for (const match of articleHtml.matchAll(blockRegex)) {
      blocks.push({
        heading: { uz: (match[1] ?? '').trim() },
        body: { uz: (match[2] ?? '').trim() },
      });
    }

    return {
      slug,
      title: { uz: title },
      description: { uz: description },
      keywords: { uz: keywords },
      pill: { uz: pill },
      h1: { uz: h1 },
      lead: { uz: lead },
      blocks,
    };
  });

  return landingPagesSeedFileSchema.parse(pages);
}

function transformQuestion(
  raw: z.infer<typeof rawQuestionSchema>,
  bank: QuestionSeed['bank'],
  scenarioSetId: string | null,
): QuestionSeed {
  const isOpen = raw.type === 'open' || bank === 'cert_open';
  if (isOpen) {
    if (!raw.acceptedAnswers || raw.acceptedAnswers.length === 0) {
      throw new Error(`Open question ${raw.id} missing acceptedAnswers`);
    }
    return {
      id: raw.id,
      topicId: raw.topic,
      type: 'open',
      bank,
      scenarioSetId,
      scenarioText: raw.scenarioText ? { uz: raw.scenarioText } : null,
      text: { uz: raw.text },
      options: null,
      correctIndex: null,
      acceptedAnswers: raw.acceptedAnswers,
      displayAnswer: raw.displayAnswer ? { uz: raw.displayAnswer } : null,
      explanation: { uz: raw.explanation },
      isActive: true,
    };
  }

  if (raw.options?.length !== 4 || raw.correct === undefined) {
    throw new Error(`MCQ question ${raw.id} missing 4 options or correct index`);
  }

  const opts: [{ uz: string }, { uz: string }, { uz: string }, { uz: string }] = [
    { uz: raw.options[0] ?? '' },
    { uz: raw.options[1] ?? '' },
    { uz: raw.options[2] ?? '' },
    { uz: raw.options[3] ?? '' },
  ];

  return {
    id: raw.id,
    topicId: raw.topic,
    type: 'mcq',
    bank,
    scenarioSetId,
    scenarioText: raw.scenarioText ? { uz: raw.scenarioText } : null,
    text: { uz: raw.text },
    options: opts,
    correctIndex: raw.correct,
    acceptedAnswers: null,
    displayAnswer: null,
    explanation: { uz: raw.explanation },
    isActive: true,
  };
}

function normalizeForDupCheck(text: string): string {
  return text
    .toLowerCase()
    .replace(/['ʻʼ‘’`]/g, "'")
    .replace(/[.,?!:;()–—"-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function toWordSet(normalized: string): Set<string> {
  return new Set(normalized.split(' ').filter((word) => word.length > 2));
}

type DuplicateReport = {
  exactGroups: { text: string; ids: string[] }[];
  nearPairs: { similarity: number; ids: [string, string]; texts: [string, string] }[];
};

function findQuestionDuplicates(questions: QuestionSeed[]): DuplicateReport {
  const exactByNorm = new Map<string, { text: string; ids: string[] }>();
  const items = questions.map((q) => {
    const norm = normalizeForDupCheck(q.text.uz);
    const group = exactByNorm.get(norm);
    if (group) {
      group.ids.push(q.id);
    } else {
      exactByNorm.set(norm, { text: q.text.uz, ids: [q.id] });
    }
    return { id: q.id, raw: q.text.uz, norm, words: toWordSet(norm) };
  });

  const exactGroups = [...exactByNorm.values()].filter((g) => g.ids.length > 1);
  const nearPairs: DuplicateReport['nearPairs'] = [];

  for (let i = 0; i < items.length; i += 1) {
    const a = items[i];
    if (!a) continue;
    for (let j = i + 1; j < items.length; j += 1) {
      const b = items[j];
      if (!b || a.norm === b.norm) continue;
      let intersection = 0;
      for (const word of a.words) {
        if (b.words.has(word)) intersection += 1;
      }
      const union = a.words.size + b.words.size - intersection;
      const similarity = union > 0 ? intersection / union : 0;
      if (similarity >= 0.85) {
        nearPairs.push({
          similarity: Number(similarity.toFixed(2)),
          ids: [a.id, b.id],
          texts: [a.raw, b.raw],
        });
      }
    }
  }

  return { exactGroups, nearPairs };
}

function writeSeedJson(outputDir: string, fileName: string, data: unknown): void {
  const filePath = path.join(outputDir, fileName);
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function main(): void {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const backendDir = path.resolve(__dirname, '..');
  const repoRoot = path.resolve(backendDir, '..');
  const legacyDir = path.join(repoRoot, 'legacy');
  const outputDir = path.join(backendDir, 'seed', 'content');

  const indexHtml = fs.readFileSync(path.join(legacyDir, 'index.html'), 'utf8');
  const raw = extractLegacyConstants(indexHtml);

  const rawTopics = z.array(rawTopicSchema).parse(raw['TOPICS']);
  const topics: TopicSeed[] = topicsSeedFileSchema.parse(
    rawTopics.map((t, index) => {
      const icon = TOPIC_LUCIDE_ICONS[t.id];
      if (!icon) {
        throw new Error(`No Lucide icon mapping for topic ${t.id}`);
      }
      return {
        id: t.id,
        sort: index + 1,
        icon,
        name: { uz: t.name },
        description: { uz: t.desc },
      };
    }),
  );
  const topicIds = new Set(topics.map((t) => t.id));

  const rawY2Sets = z.array(z.array(rawQuestionSchema)).parse(raw['CERT_Y2_SETS']);
  const scenarioSets: ScenarioSetSeed[] = scenarioSetsSeedFileSchema.parse(
    rawY2Sets.map((setQuestions, index) => {
      const firstTopic = setQuestions[0]?.topic;
      if (!firstTopic || !topicIds.has(firstTopic)) {
        throw new Error(`Invalid topic in CERT_Y2_SETS[${index}]`);
      }
      return {
        id: `c_y2_${index + 1}`,
        topicId: firstTopic,
      };
    }),
  );

  const rawPractice = z.array(rawQuestionSchema).parse(raw['DEFAULT_QUESTIONS']);
  const rawY1 = z.array(rawQuestionSchema).parse(raw['CERT_Y1_EXTRA']);
  const rawOpen = z.array(rawQuestionSchema).parse(raw['CERT_OPEN_BANK']);

  const allQuestions: QuestionSeed[] = [
    ...rawPractice.map((q) => transformQuestion(q, 'practice', null)),
    ...rawY1.map((q) => transformQuestion(q, 'cert_y1', null)),
    ...rawY2Sets.flatMap((setQuestions, index) => {
      const setId = `c_y2_${index + 1}`;
      return setQuestions.map((q) => transformQuestion(q, 'cert_y2', setId));
    }),
    ...rawOpen.map((q) => transformQuestion(q, 'cert_open', null)),
  ];

  const questions = questionsSeedFileSchema.parse(allQuestions);
  const seenQuestionIds = new Set<string>();
  for (const q of questions) {
    if (!topicIds.has(q.topicId)) {
      throw new Error(`Question ${q.id} references unknown topic ${q.topicId}`);
    }
    if (seenQuestionIds.has(q.id)) {
      throw new Error(`Duplicate question id: ${q.id}`);
    }
    seenQuestionIds.add(q.id);
  }

  const rawLectures = z.record(z.string(), z.array(z.string())).parse(raw['LECTURES']);
  const lecturesList: LectureSeed[] = [];
  for (const [topicId, paragraphs] of Object.entries(rawLectures)) {
    if (!topicIds.has(topicId)) {
      throw new Error(`Lecture references unknown topic ${topicId}`);
    }
    paragraphs.forEach((paragraph, index) => {
      const match = /^(\d+)\.\s*([^:]+):\s*([\s\S]+)$/.exec(paragraph);
      if (!match) {
        throw new Error(`Lecture ${topicId}[${index}] does not match "N. Heading: body"`);
      }
      const parsedPosition = Number.parseInt(match[1] ?? '', 10);
      if (parsedPosition !== index + 1) {
        throw new Error(`Lecture ${topicId}[${index}] position mismatch: ${parsedPosition}`);
      }
      lecturesList.push({
        topicId,
        position: parsedPosition,
        heading: { uz: (match[2] ?? '').trim() },
        body: { uz: (match[3] ?? '').trim() },
      });
    });
  }
  const lectures = lecturesSeedFileSchema.parse(lecturesList);

  const rawArticles = z.array(rawArticleSchema).parse(raw['DEFAULT_ARTICLES']);
  const articles: ArticleSeed[] = articlesSeedFileSchema.parse(
    rawArticles.map((article) => {
      if (!topicIds.has(article.relatedTopic)) {
        throw new Error(`Article ${article.id} references unknown topic ${article.relatedTopic}`);
      }
      const minutes = Number.parseInt(article.readTime, 10);
      if (!Number.isFinite(minutes) || minutes <= 0) {
        throw new Error(`Invalid readTime for article ${article.id}: ${article.readTime}`);
      }
      return {
        legacyId: article.id,
        slug: slugify(article.title),
        category: article.category,
        relatedTopicId: article.relatedTopic,
        title: { uz: article.title },
        summary: { uz: article.summary },
        body: { uz: article.paragraphs.join('\n\n') },
        authorName: 'Nodirbek Jalilov',
        status: 'published',
        publishedAt: `${article.date}T00:00:00.000Z`,
        readingMinutes: minutes,
      };
    }),
  );

  const rawCheatsheets = z.array(rawCheatsheetSchema).parse(raw['CHEATSHEET_ITEMS']);
  const cheatsheetItems: CheatsheetItemSeed[] = cheatsheetItemsSeedFileSchema.parse(
    rawCheatsheets.map((item, index) => ({
      position: index + 1,
      topic: { uz: item.topic },
      metric: { uz: item.metric },
      rule: { uz: item.rule },
    })),
  );

  const rawLaws = z.array(z.string()).parse(raw['OFFICIAL_40_LAWS']);
  const laws: LawSeed[] = lawsSeedFileSchema.parse(
    rawLaws.map((entry, index) => {
      const match = /^(\d+)\.\s*([\s\S]+)$/.exec(entry);
      if (!match) {
        throw new Error(`Law at index ${index} does not match "N. Title": ${entry}`);
      }
      return {
        position: index + 1,
        number: match[1] ?? '',
        title: { uz: (match[2] ?? '').trim() },
        url: 'https://lex.uz',
      };
    }),
  );

  const rawLegalTerms = z.array(rawLegalTermSchema).parse(raw['LEGAL_EN_TERMS']);
  const seenTermSlugs = new Set<string>();
  const legalTerms: LegalTermSeed[] = legalTermsSeedFileSchema.parse(
    rawLegalTerms.map((term, index) => {
      const id = slugify(term.en);
      if (seenTermSlugs.has(id)) {
        throw new Error(`Duplicate legal term slug: ${id}`);
      }
      seenTermSlugs.add(id);
      return {
        id,
        en: term.en,
        translation: { uz: term.uz },
        category: term.cat,
        example: term.ex.trim().length > 0 ? term.ex : null,
        position: index + 1,
      };
    }),
  );

  const collocations = extractCollocations(indexHtml);

  const rawCases = z.array(rawConsultingCaseSchema).parse(raw['CONSULTING_CASES']);
  const consultingCases: ConsultingCaseSeed[] = consultingCasesSeedFileSchema.parse(
    rawCases.map((item, index) => ({
      position: index + 1,
      badge: { uz: item.badge },
      title: { uz: item.title },
      solution: { uz: item.solution },
    })),
  );

  const rawShopItems = z.array(rawShopItemSchema).parse(raw['SHOP_ITEMS']);
  const shopItems: ShopItemSeed[] = shopItemsSeedFileSchema.parse(
    rawShopItems.map((item, index) => {
      const digits = item.price.replace(/\D/g, '');
      const priceUzs = Number.parseInt(digits, 10);
      if (!Number.isFinite(priceUzs) || priceUzs <= 0) {
        throw new Error(`Invalid shop price for ${item.id}: ${item.price}`);
      }
      return {
        id: item.id,
        category: item.category,
        title: { uz: item.title },
        description: { uz: item.desc },
        priceUzs,
        position: index + 1,
        isActive: true,
      };
    }),
  );

  const rawTicker = z.array(z.string()).parse(raw['DEFAULT_TICKER_LINES']);
  const ticker: TickerLineSeed[] = tickerSeedFileSchema.parse(
    rawTicker.map((line) => {
      const parts = line.split('|').map((part) => part.trim());
      const cleanedText = (parts[0] ?? '')
        .replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u, '')
        .trim();
      const url = parts[1] && parts[1].length > 0 ? parts[1] : null;
      return {
        text: { uz: cleanedText },
        url,
      };
    }),
  );

  const landingPages = extractLandingPages(legacyDir);

  fs.mkdirSync(outputDir, { recursive: true });
  writeSeedJson(outputDir, 'topics.json', topics);
  writeSeedJson(outputDir, 'scenario-sets.json', scenarioSets);
  writeSeedJson(outputDir, 'questions.json', questions);
  writeSeedJson(outputDir, 'lectures.json', lectures);
  writeSeedJson(outputDir, 'articles.json', articles);
  writeSeedJson(outputDir, 'cheatsheet-items.json', cheatsheetItems);
  writeSeedJson(outputDir, 'laws.json', laws);
  writeSeedJson(outputDir, 'legal-terms.json', legalTerms);
  writeSeedJson(outputDir, 'collocations.json', collocations);
  writeSeedJson(outputDir, 'consulting-cases.json', consultingCases);
  writeSeedJson(outputDir, 'shop-items.json', shopItems);
  writeSeedJson(outputDir, 'ticker.json', ticker);
  writeSeedJson(outputDir, 'landing-pages.json', landingPages);

  const dups = findQuestionDuplicates(questions);
  const summary = {
    counts: {
      topics: topics.length,
      scenarioSets: scenarioSets.length,
      questions: {
        total: questions.length,
        practice: rawPractice.length,
        cert_y1: rawY1.length,
        cert_y2: rawY2Sets.flat().length,
        cert_open: rawOpen.length,
      },
      lectures: lectures.length,
      articles: articles.length,
      cheatsheetItems: cheatsheetItems.length,
      laws: laws.length,
      legalTerms: legalTerms.length,
      collocations: collocations.length,
      consultingCases: consultingCases.length,
      shopItems: shopItems.length,
      ticker: ticker.length,
      landingPages: landingPages.length,
    },
    duplicates: {
      exactGroupsCount: dups.exactGroups.length,
      exactGroups: dups.exactGroups.map((g) => g.ids),
      nearPairsCount: dups.nearPairs.length,
      nearPairs: dups.nearPairs.map((p) => ({ similarity: p.similarity, ids: p.ids })),
    },
  };

  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
}

main();
