import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

const E2E_API_ORIGIN = 'http://127.0.0.1:4000';
const TELEGRAM_URL = 'https://t.me/Nodirbek_Jalilov';
const PHONE_HREF = 'tel:+998995147148';
const LEX_UZ_URL = 'https://lex.uz';
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

type LocaleCase = {
  locale: 'uz' | 'ru' | 'en';
  prefix: string;
  videoTitle: string;
  audioTitle: string;
  cheatsheetTitle: string;
  legalEnglishTitle: string;
  consultingTitle: string;
};

const LOCALE_CASES: readonly LocaleCase[] = [
  {
    locale: 'uz',
    prefix: '',
    videoTitle: 'Video darslar',
    audioTitle: 'Audio maʼruzalar',
    cheatsheetTitle: 'Shpargalka',
    legalEnglishTitle: 'Legal English',
    consultingTitle: 'Huquqiy maslahat',
  },
  {
    locale: 'ru',
    prefix: '/ru',
    videoTitle: 'Видеоуроки',
    audioTitle: 'Аудиолекции',
    cheatsheetTitle: 'Шпаргалка',
    legalEnglishTitle: 'Legal English',
    consultingTitle: 'Юридическая консультация',
  },
  {
    locale: 'en',
    prefix: '/en',
    videoTitle: 'Video lessons',
    audioTitle: 'Audio lectures',
    cheatsheetTitle: 'Cheatsheet',
    legalEnglishTitle: 'Legal English',
    consultingTitle: 'Legal consulting',
  },
];

type ApiTopic = {
  id: string;
  sort: number;
  name: { uz: string; ru?: string; en?: string };
};

type ApiLegalEnglishResponse = {
  terms: Array<{
    id: string;
    en: string;
    translation: { uz: string; ru?: string; en?: string };
    category: string;
    position: number;
  }>;
  collocations: Array<{
    id: string;
    phrase: string;
    position: number;
  }>;
};

type E2eAttemptAnswers = {
  attemptId: string;
  items: Array<{
    position: number;
    type: 'mcq' | 'open';
    correctIndex: number | null;
    acceptedAnswer: string | null;
  }>;
};

function isExpectedGuestAuthPath(rawUrl: string): boolean {
  try {
    const pathname = new URL(rawUrl).pathname;
    return pathname === '/api/auth/me' || pathname === '/api/auth/refresh';
  } catch {
    return false;
  }
}

function isExpectedGuestSession401(message: ConsoleMessage): boolean {
  return message.text().includes('401') && isExpectedGuestAuthPath(message.location().url);
}

function getViewportWidth(page: Page): number {
  const size = page.viewportSize();
  if (!size) {
    throw new Error('Viewport size is not set');
  }
  return size.width;
}

async function auditLayout(page: Page) {
  const audit = await page.evaluate(async () => {
    await document.fonts.ready;
    const bodyStyle = getComputedStyle(document.body);
    const loadedFamilies = [...document.fonts]
      .filter((font) => font.status === 'loaded')
      .map((font) => font.family);

    return {
      bodyBg: bodyStyle.backgroundColor,
      bodyColor: bodyStyle.color,
      hasDarkClass:
        document.documentElement.classList.contains('dark') ||
        document.body.classList.contains('dark'),
      hasGeologica: loadedFamilies.some((family) => family.includes('Geologica')),
      hasOverflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  });

  expect(audit.hasDarkClass).toBe(false);
  expect(audit.bodyBg).toBe('rgb(247, 251, 248)');
  expect(audit.bodyColor).toBe('rgb(16, 32, 63)');
  expect(audit.hasGeologica).toBe(true);
  expect(audit.hasOverflow).toBe(false);
}

async function installMockSpeechSynthesis(page: Page) {
  await page.addInitScript(() => {
    type MockUtterance = {
      text: string;
      lang: string;
      rate: number;
      voice: unknown;
      onend: ((this: unknown, ev: unknown) => void) | null;
      onerror: ((this: unknown, ev: unknown) => void) | null;
    };

    const log: {
      spoken: Array<{ text: string; lang: string; rate: number }>;
      paused: number;
      resumed: number;
      canceled: number;
    } = {
      spoken: [],
      paused: 0,
      resumed: 0,
      canceled: 0,
    };

    class MockSpeechSynthesisUtterance {
      text: string;
      lang = '';
      rate = 1;
      voice: unknown = null;
      onend: ((this: unknown, ev: unknown) => void) | null = null;
      onerror: ((this: unknown, ev: unknown) => void) | null = null;

      constructor(text = '') {
        this.text = String(text);
      }
    }

    const mockVoices = [
      {
        lang: 'en-US',
        name: 'Mock English Voice',
        default: true,
        localService: true,
        voiceURI: 'mock-en-us',
      },
    ];

    const mockSynth = {
      getVoices: () => mockVoices,
      speak: (utterance: MockUtterance) => {
        log.spoken.push({
          text: utterance.text,
          lang: utterance.lang,
          rate: utterance.rate,
        });
      },
      pause: () => {
        log.paused += 1;
      },
      resume: () => {
        log.resumed += 1;
      },
      cancel: () => {
        log.canceled += 1;
      },
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    };

    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      configurable: true,
      writable: true,
      value: MockSpeechSynthesisUtterance,
    });
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      writable: true,
      value: mockSynth,
    });
    Object.defineProperty(window, '__mockSpeech', {
      configurable: true,
      writable: true,
      value: log,
    });
  });
}

test.describe('Media and reference pages', () => {
  let consoleErrors: string[] = [];
  let pageErrors: string[] = [];
  let failedRequests: string[] = [];

  test.beforeEach(({ page }) => {
    consoleErrors = [];
    pageErrors = [];
    failedRequests = [];

    page.on('console', (message) => {
      if (message.type() === 'error' && !isExpectedGuestSession401(message)) {
        consoleErrors.push(`${message.text()} (${message.location().url})`);
      }
    });

    page.on('pageerror', (error) => {
      pageErrors.push(error.message);
    });

    page.on('response', (response) => {
      const status = response.status();
      if (status >= 400 && !(status === 401 && isExpectedGuestAuthPath(response.url()))) {
        failedRequests.push(`${status} ${response.url()}`);
      }
    });

    page.on('requestfailed', (request) => {
      const errorText = request.failure()?.errorText ?? '';
      if (
        errorText === 'net::ERR_ABORTED' &&
        (request.url().includes('_rsc=') || request.url().includes('/api/attempts/active'))
      ) {
        return;
      }
      failedRequests.push(`FAILED ${request.url()} (${errorText})`);
    });
  });

  test.afterEach(() => {
    expect(consoleErrors, 'Expected zero unexpected console errors').toEqual([]);
    expect(pageErrors, 'Expected zero page errors').toEqual([]);
    expect(failedRequests, 'Expected zero unexpected failed network requests').toEqual([]);
  });

  test('video page: empty state, seeded videos, chip filter, single embed player, and close', async ({
    page,
    request,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'desktop',
      'Video DB seeding mutates shared videos table: run on desktop',
    );

    await request.delete(`${E2E_API_ORIGIN}/__e2e/videos`);

    const topicsRes = await request.get(`${E2E_API_ORIGIN}/api/topics`);
    expect(topicsRes.status()).toBe(200);
    const { topics } = (await topicsRes.json()) as { topics: ApiTopic[] };
    expect(topics.length).toBeGreaterThanOrEqual(2);
    const sortedTopics = [...topics].sort((a, b) => a.sort - b.sort);
    const topic1 = sortedTopics[0]!;
    const topic2 = sortedTopics[1]!;

    await page.goto('/video', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { level: 1, name: 'Video darslar' })).toBeVisible();
    await auditLayout(page);

    await expect(page.getByText('Bu boʻlimda video darslar hozircha qoʻshilmagan')).toBeVisible();
    const goToTestsLink = page.locator('main').getByRole('link', { name: 'Testlarga oʻtish' });
    await expect(goToTestsLink).toHaveAttribute('href', '/testlar');

    const ytEmbedRequests: string[] = [];
    const externalYoutubeRequests: string[] = [];

    await page.route('**/_next/image*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: Buffer.from(TINY_PNG_BASE64, 'base64'),
      });
    });

    await page.route('https://www.youtube-nocookie.com/**', async (route) => {
      ytEmbedRequests.push(route.request().url());
      await route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<!doctype html><html><body>mock-embed</body></html>',
      });
    });

    page.on('request', (req) => {
      try {
        const host = new URL(req.url()).hostname;
        if (host.endsWith('youtube.com') || host.endsWith('ytimg.com')) {
          externalYoutubeRequests.push(req.url());
        }
      } catch {
        // ignore non-HTTP URLs
      }
    });

    try {
      const seed1 = await request.post(`${E2E_API_ORIGIN}/__e2e/seed-video`, {
        data: {
          title: { uz: 'E2E Video Bir', ru: 'E2E Видео Один', en: 'E2E Video One' },
          topicId: topic1.id,
          youtubeId: 'dQw4w9WgXcQ',
          position: 1,
        },
      });
      expect(seed1.status()).toBe(201);

      const seed2 = await request.post(`${E2E_API_ORIGIN}/__e2e/seed-video`, {
        data: {
          title: { uz: 'E2E Video Ikki', ru: 'E2E Видео Два', en: 'E2E Video Two' },
          topicId: topic2.id,
          youtubeId: 'M7lc1UVf-VE',
          position: 2,
        },
      });
      expect(seed2.status()).toBe(201);

      await page.reload({ waitUntil: 'networkidle' });

      await expect(page.getByRole('heading', { name: 'E2E Video Bir' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'E2E Video Ikki' })).toBeVisible();
      expect(ytEmbedRequests).toEqual([]);
      expect(externalYoutubeRequests).toEqual([]);

      const filterGroup = page.getByRole('group', { name: 'Mavzu boʻyicha saralash' });
      const topic1Chip = filterGroup.getByRole('button', { name: topic1.name.uz, exact: true });
      const allChip = filterGroup.getByRole('button', { name: 'Barchasi', exact: true });

      await topic1Chip.click();
      await expect(topic1Chip).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByRole('heading', { name: 'E2E Video Bir' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'E2E Video Ikki' })).toHaveCount(0);

      await allChip.click();
      await expect(page.getByRole('heading', { name: 'E2E Video Bir' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'E2E Video Ikki' })).toBeVisible();

      await page.getByRole('button', { name: 'Darsni koʻrish: E2E Video Bir' }).click();
      const iframes = page.locator('iframe');
      await expect(iframes).toHaveCount(1);
      await expect(iframes.first()).toHaveAttribute(
        'src',
        'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0',
      );
      expect(ytEmbedRequests).toContain(
        'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0',
      );

      await page.getByRole('button', { name: 'Darsni koʻrish: E2E Video Ikki' }).click();
      await expect(iframes).toHaveCount(1);
      await expect(iframes.first()).toHaveAttribute(
        'src',
        'https://www.youtube-nocookie.com/embed/M7lc1UVf-VE?autoplay=1&rel=0',
      );

      await page.getByRole('button', { name: 'Yopish' }).click();
      await expect(iframes).toHaveCount(0);
      expect(externalYoutubeRequests).toEqual([]);
    } finally {
      await request.delete(`${E2E_API_ORIGIN}/__e2e/videos`);
    }
  });

  test('audio page: 12 cards on first load, fallback uz notice, playback controls, and Matni link', async ({
    page,
    request,
  }) => {
    await installMockSpeechSynthesis(page);

    const apiRes = await request.get(`${E2E_API_ORIGIN}/api/lectures`);
    expect(apiRes.status()).toBe(200);
    const { items } = (await apiRes.json()) as {
      items: Array<{ topicId: string; topicName: { uz: string }; sort: number }>;
    };
    expect(items).toHaveLength(12);
    const firstLecture = [...items].sort((a, b) => a.sort - b.sort)[0]!;

    await page.goto('/audio', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { level: 1, name: 'Audio maʼruzalar' })).toBeVisible();
    await auditLayout(page);

    await expect(
      page.getByText('Brauzerda oʻzbekcha ovoz topilmadi. Standart ovoz ishlatiladi.'),
    ).toBeVisible();

    for (let i = 1; i <= 12; i += 1) {
      const code = String(i).padStart(2, '0');
      await expect(page.getByText(code, { exact: true })).toBeVisible();
    }
    await expect(page.getByText('Bepul namuna')).toHaveCount(12);
    await expect(page.getByText('Tayyor', { exact: true })).toBeVisible();

    const listenButtons = page.getByRole('button', { name: 'Tinglash' });
    await expect(listenButtons).toHaveCount(12);
    await listenButtons.first().click();

    await expect(page.getByText('Tinglanmoqda', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Pauza' }).click();
    await expect(page.getByText('Pauzaga qoʻyildi', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Davom etish' }).click();
    await expect(page.getByText('Tinglanmoqda', { exact: true })).toBeVisible();

    const speedGroup = page.getByRole('radiogroup', { name: 'Tezlik' });
    await speedGroup.getByRole('radio', { name: '1.2x' }).click();
    await expect(speedGroup.getByRole('radio', { name: '1.2x' })).toHaveAttribute(
      'aria-checked',
      'true',
    );

    const speechSnapshot = await page.evaluate(() => {
      const mock = (
        window as unknown as {
          __mockSpeech: {
            spoken: Array<{ text: string; lang: string; rate: number }>;
            paused: number;
            resumed: number;
            canceled: number;
          };
        }
      ).__mockSpeech;
      return mock;
    });
    expect(speechSnapshot.spoken.length).toBeGreaterThanOrEqual(2);
    expect(speechSnapshot.spoken[0]?.lang).toBe('uz-UZ');
    expect(speechSnapshot.spoken.at(-1)?.rate).toBe(1.2);
    expect(speechSnapshot.paused).toBe(1);
    expect(speechSnapshot.resumed).toBe(1);

    await page.locator('main').getByRole('button', { name: 'Toʻxtatish', exact: true }).click();
    await expect(page.getByText('Toʻxtatildi', { exact: true })).toBeVisible();

    const readTextLinks = page.locator('main').getByRole('link', { name: 'Matni' });
    await expect(readTextLinks).toHaveCount(12);
    await expect(readTextLinks.first()).toHaveAttribute('href', `/kurs/${firstLecture.topicId}`);
  });

  test('cheatsheet page: 12 anchored rows, responsive table/cards, and search filter', async ({
    page,
  }) => {
    const width = getViewportWidth(page);

    await page.goto('/shpargalka', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { level: 1, name: 'Shpargalka' })).toBeVisible();
    await auditLayout(page);

    for (let i = 1; i <= 12; i += 1) {
      await expect(page.locator(`#cs-${i}`)).toBeVisible();
    }

    const tableHead = page.locator('thead');
    if (width >= 768) {
      await expect(tableHead).toBeVisible();
    } else {
      await expect(tableHead).toBeHidden();
    }

    const firstTopicText = (await page.locator('#cs-1 td').first().textContent())?.trim() ?? '';
    const queryToken = firstTopicText.split(/\s+/).at(-1) ?? firstTopicText;

    const searchInput = page.getByRole('searchbox', { name: 'Shpargalkadan qidirish' });
    await searchInput.fill(queryToken);
    await expect(page.locator('#cs-1')).toBeVisible();
    const matchedRows = await page.locator('tbody tr[id^="cs-"]').count();
    expect(matchedRows).toBeGreaterThan(0);
    expect(matchedRows).toBeLessThanOrEqual(12);

    await searchInput.fill('__no_such_cheatsheet_item_xyz__');
    await expect(page.getByText('Mos natija topilmadi.')).toBeVisible();
    await expect(page.locator('tbody tr[id^="cs-"]')).toHaveCount(0);

    await page.getByRole('button', { name: 'Yopish' }).click();
    await expect(page.locator('tbody tr[id^="cs-"]')).toHaveCount(12);
  });

  test('legal english page: flashcards, collocations, glossary, speech, and full legal_en quiz flow', async ({
    page,
    request,
  }) => {
    await installMockSpeechSynthesis(page);

    const apiRes = await request.get(`${E2E_API_ORIGIN}/api/legal-english`);
    expect(apiRes.status()).toBe(200);
    const data = (await apiRes.json()) as ApiLegalEnglishResponse;
    expect(data.terms).toHaveLength(50);
    expect(data.collocations).toHaveLength(6);

    const sortedTerms = [...data.terms].sort((a, b) => a.position - b.position);
    const firstTerm = sortedTerms[0]!;
    const lastTerm = sortedTerms[49]!;

    await page.goto('/legal-english', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { level: 1, name: 'Legal English' })).toBeVisible();
    await auditLayout(page);

    await expect(page.getByText('1 / 50', { exact: true })).toBeVisible();

    const flashcardBtn = page.getByRole('button', { name: /Tarjimasini koʻrish uchun bosing/ });
    await expect(flashcardBtn).toHaveAttribute('aria-pressed', 'false');
    await flashcardBtn.click();
    await expect(flashcardBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(flashcardBtn).toContainText(firstTerm.translation.uz);

    await flashcardBtn.focus();
    await page.keyboard.press('Space');
    await expect(flashcardBtn).toHaveAttribute('aria-pressed', 'false');

    await page.keyboard.press('Enter');
    await expect(flashcardBtn).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('button', { name: 'Oldingi' }).click();
    await expect(page.getByText('50 / 50', { exact: true })).toBeVisible();
    await expect(flashcardBtn).toContainText(lastTerm.en);
    await expect(flashcardBtn).toHaveAttribute('aria-pressed', 'false');

    await page.getByRole('button', { name: 'Talaffuzni eshitish', exact: true }).click();
    const spokenAfterCard = await page.evaluate(() => {
      const mock = (
        window as unknown as {
          __mockSpeech: { spoken: Array<{ text: string; lang: string; rate: number }> };
        }
      ).__mockSpeech;
      return mock.spoken;
    });
    expect(spokenAfterCard.length).toBeGreaterThanOrEqual(1);
    expect(spokenAfterCard.at(-1)?.text).toBe(lastTerm.en);
    expect(spokenAfterCard.at(-1)?.lang).toBe('en-US');
    expect(spokenAfterCard.at(-1)?.rate).toBeCloseTo(0.92, 2);

    const collocationsSection = page.locator('section[aria-labelledby="collocations-heading"]');
    for (const col of data.collocations) {
      await expect(collocationsSection.getByText(col.phrase, { exact: true })).toBeVisible();
    }

    for (const term of sortedTerms) {
      await expect(page.locator(`#${term.id}`)).toBeAttached();
    }

    const glossarySearch = page.getByRole('searchbox', { name: 'Atamalardan qidirish' });
    await glossarySearch.fill(firstTerm.en);
    await expect(page.locator(`#${firstTerm.id}`)).toBeVisible();

    await page.getByRole('button', { name: `Talaffuzni eshitish: ${firstTerm.en}` }).click();
    const spokenAfterGlossary = await page.evaluate(() => {
      const mock = (
        window as unknown as {
          __mockSpeech: { spoken: Array<{ text: string; lang: string; rate: number }> };
        }
      ).__mockSpeech;
      return mock.spoken;
    });
    expect(spokenAfterGlossary.at(-1)?.text).toBe(firstTerm.en);

    await glossarySearch.fill('__no_such_legal_term_xyz__');
    await expect(page.getByText('Mos atama topilmadi.')).toBeVisible();

    await page.getByRole('button', { name: 'Legal English testi (15 savol)' }).click();
    await expect(page).toHaveURL(/\/test\/[^/]+$/);

    const attemptMatch = /\/test\/([^/?#]+)$/.exec(page.url());
    expect(attemptMatch?.[1]).toBeTruthy();
    const attemptId = attemptMatch![1]!;

    const robotsMeta = page.locator('meta[name="robots"]');
    await expect(robotsMeta).toHaveAttribute('content', /noindex/);

    const answersRes = await request.get(`${E2E_API_ORIGIN}/__e2e/attempt-answers/${attemptId}`);
    expect(answersRes.status()).toBe(200);
    const answerKey = (await answersRes.json()) as E2eAttemptAnswers;
    expect(answerKey.items).toHaveLength(15);

    for (let idx = 0; idx < answerKey.items.length; idx += 1) {
      const item = answerKey.items[idx]!;
      expect(item.correctIndex).not.toBeNull();
      const options = page.locator('button[data-state="idle"]');
      await options.nth(item.correctIndex!).click();
      await expect(page.getByText('Toʻgʻri', { exact: true })).toBeVisible();
      if (idx === 0) {
        await page.reload({ waitUntil: 'networkidle' });
        await expect(page).toHaveURL(new RegExp(`/test/${attemptId}$`));
        await expect(page.getByText('Toʻgʻri', { exact: true })).toBeVisible();
      }
      if (idx < answerKey.items.length - 1) {
        await page
          .getByRole('button', { name: /^(Keyingi|Keyingi savol)$/ })
          .first()
          .click();
      }
    }

    await page.getByRole('button', { name: 'Testni yakunlash', exact: true }).click();
    const confirmDialog = page.getByRole('alertdialog');
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Yakunlash' }).click();

    await expect(page).toHaveURL(new RegExp(`/natija/${attemptId}$`));
    await expect(
      page.getByRole('heading', { level: 1, name: 'Natija', exact: true }),
    ).toBeVisible();
    await expect(page.getByText('15 / 15', { exact: true })).toBeVisible();
    await expect(page.getByText('100%', { exact: true })).toBeVisible();
    await expect(page.getByText(/^Baho:/)).toBeVisible();
    await expect(page.getByLabel('Tangalar: 0')).toHaveText('0');
    await expect(page.getByText('+0 XP')).toBeVisible();

    const backLink = page.getByRole('link', { name: 'Legal English sahifasiga qaytish' });
    await expect(backLink).toHaveAttribute('href', '/legal-english');
  });

  test('consulting page: lawyer hero, contacts, 4 cases, 40 laws, single lex.uz link, and JSON-LD', async ({
    page,
  }) => {
    await page.goto('/maslahat', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { level: 1, name: 'Huquqiy maslahat' })).toBeVisible();
    await auditLayout(page);

    await expect(page.locator('main').getByText('Nodirbek Jalilov', { exact: true })).toBeVisible();

    const telegramLink = page.locator(`main a[href="${TELEGRAM_URL}"]`);
    await expect(telegramLink).toBeVisible();
    await expect(telegramLink).toHaveText('Telegramdan yozish');

    const phoneLink = page.locator(`main a[href="${PHONE_HREF}"]`);
    await expect(phoneLink).toBeVisible();

    const casesSection = page.locator('section[aria-labelledby="cases-heading"]');
    await expect(casesSection.locator('> div > div')).toHaveCount(4);

    for (let i = 1; i <= 40; i += 1) {
      await expect(page.locator(`#law-${i}`)).toBeAttached();
    }

    const lexLinks = page.locator(`main a[href="${LEX_UZ_URL}"]`);
    await expect(lexLinks).toHaveCount(1);

    const jsonLdScripts = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();
    expect(jsonLdScripts.length).toBeGreaterThanOrEqual(1);
    const parsedGraph = jsonLdScripts
      .map((raw) => JSON.parse(raw) as { '@graph'?: Array<{ '@type'?: string }> })
      .flatMap((doc) => doc['@graph'] ?? []);
    const types = parsedGraph.map((node) => node['@type']);
    expect(types).toContain('LegalService');
    expect(types).toContain('BreadcrumbList');
  });

  for (const item of LOCALE_CASES) {
    test(`renders all 5 media/reference pages cleanly in ${item.locale}`, async ({ page }) => {
      await installMockSpeechSynthesis(page);

      const routes: Array<{ path: string; heading: string }> = [
        { path: `${item.prefix}/video`, heading: item.videoTitle },
        { path: `${item.prefix}/audio`, heading: item.audioTitle },
        { path: `${item.prefix}/shpargalka`, heading: item.cheatsheetTitle },
        { path: `${item.prefix}/legal-english`, heading: item.legalEnglishTitle },
        { path: `${item.prefix}/maslahat`, heading: item.consultingTitle },
      ];

      for (const route of routes) {
        await page.goto(route.path, { waitUntil: 'networkidle' });
        await expect(page.locator('html')).toHaveAttribute('lang', item.locale);
        await expect(page.getByRole('heading', { level: 1, name: route.heading })).toBeVisible();
        await auditLayout(page);
      }

      if (getViewportWidth(page) >= 1024) {
        const moreBtn = page
          .locator('header nav')
          .getByRole('button', { name: /Koʻproq|Ещё|More/ });
        await moreBtn.click();
        const menu = page.getByRole('menu');
        await expect(menu).toBeVisible();
        await expect(menu.locator('a[href$="/video"]')).toBeVisible();
        await expect(menu.locator('a[href$="/audio"]')).toBeVisible();
        await page.keyboard.press('Escape');
      }
    });
  }
});
