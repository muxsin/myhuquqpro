import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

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

async function answerCurrentQuestion(
  page: Page,
  mcqOptionIndex: number,
): Promise<'correct' | 'wrong'> {
  const openInput = page.getByRole('textbox', { name: 'Javobingizni yozing' });
  if (await openInput.isVisible()) {
    await openInput.fill('__e2e_wrong_answer__');
    await page.getByRole('button', { name: 'Javobni yuborish' }).click();
  } else {
    const idleOptions = page.locator('button[data-state="idle"]');
    const count = await idleOptions.count();
    const targetIndex = Math.min(mcqOptionIndex, Math.max(0, count - 1));
    await idleOptions.nth(targetIndex).click();
  }

  const feedbackBadge = page.getByText(/^(Toʻgʻri|Notoʻgʻri)$/);
  await expect(feedbackBadge).toBeVisible();
  const text = (await feedbackBadge.textContent())?.trim();
  return text === 'Toʻgʻri' ? 'correct' : 'wrong';
}

async function finishAttemptViaDialog(page: Page): Promise<string> {
  await page.getByRole('button', { name: 'Testni yakunlash' }).click();
  const confirmDialog = page.getByRole('alertdialog');
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.getByRole('button', { name: 'Yakunlash' }).click();
  await expect(page).toHaveURL(/\/natija\/[^/]+$/);
  const match = /\/natija\/([^/?#]+)$/.exec(page.url());
  if (!match?.[1]) {
    throw new Error(`Expected result URL with attempt id, got ${page.url()}`);
  }
  return match[1];
}

test.describe('Practice and notebook flows', () => {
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
        (request.url().includes('_rsc=') ||
          request.url().includes('/api/attempts/active') ||
          isExpectedGuestAuthPath(request.url()))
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

  test('guest runs demo quiz, resumes after reload, finishes, and receives 0 coins and 0 XP', async ({
    page,
  }) => {
    await page.goto('/testlar');
    await expect(page.getByRole('heading', { level: 1, name: 'Testlar' })).toBeVisible();

    const topicLinks = page.locator('a[href^="/testlar/"]');
    await expect(topicLinks.first()).toBeVisible();
    expect(await topicLinks.count()).toBeGreaterThan(0);

    await expect(
      page.getByText(/^(Respublika reytingi|Reytingda hali natijalar yoʻq\.)$/),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Bepul demo test' }).click();
    await expect(page).toHaveURL(/\/test\/[^/]+$/);
    const attemptUrl = page.url();

    await expect(page.getByText('1 / 25')).toBeVisible();
    const firstResult = await answerCurrentQuestion(page, 0);
    const hasFirstExplanation = await page.getByText('Izoh', { exact: true }).isVisible();
    if (firstResult === 'wrong') {
      await expect(
        page.locator('button[data-state="correct"]').or(page.getByText(/Toʻgʻri javob:/)),
      ).toBeVisible();
    }

    await page
      .getByRole('button', { name: /^(Keyingi|Keyingi savol)$/ })
      .first()
      .click();
    await expect(page.getByText('2 / 25')).toBeVisible();
    const secondResult = await answerCurrentQuestion(page, 1);
    const hasSecondExplanation = await page.getByText('Izoh', { exact: true }).isVisible();
    expect(hasFirstExplanation || hasSecondExplanation).toBe(true);

    await page.reload();
    await expect(page).toHaveURL(attemptUrl);
    await expect(page.getByLabel('2 / 25 javob berildi')).toHaveText('2 / 25');
    await expect(page.getByText('2 / 25').nth(1)).toBeVisible();
    await expect(
      page.getByText(secondResult === 'correct' ? 'Toʻgʻri' : 'Notoʻgʻri', { exact: true }),
    ).toBeVisible();

    await page
      .getByRole('button', { name: /^(Oldingi|Oldingi savol)$/ })
      .first()
      .click();
    await expect(page.getByText('1 / 25')).toBeVisible();
    await expect(
      page.getByText(firstResult === 'correct' ? 'Toʻgʻri' : 'Notoʻgʻri', { exact: true }),
    ).toBeVisible();

    await page.goto('/testlar');
    await expect(page.getByText('Tugallanmagan test mavjud')).toBeVisible();
    await page.getByRole('link', { name: 'Davom ettirish' }).click();
    await expect(page).toHaveURL(attemptUrl);

    await finishAttemptViaDialog(page);

    await expect(
      page.getByRole('heading', { level: 1, name: 'Natija', exact: true }),
    ).toBeVisible();
    await expect(page.getByText('/ 25')).toBeVisible();
    await expect(page.getByText(/^Taxminiy daraja:/)).toBeVisible();
    await expect(page.getByLabel('Tangalar: 0')).toHaveText('0');
    await expect(page.getByText('+0 XP')).toBeVisible();
  });

  test('guest goes from home to a level check, weak topics and a material order', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Darajamni aniqlash' }).click();
    await expect(page).toHaveURL(/\/test\/[^/]+$/);
    await expect(page.getByRole('button', { name: 'Testni yakunlash' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Huquqiy yordam' })).toHaveCount(0);

    await finishAttemptViaDialog(page);
    await expect(page.getByText(/^Taxminiy daraja:/)).toBeVisible();

    await expect(page.getByRole('heading', { level: 2, name: 'Keyingi qadam' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mavzu testi' })).toHaveCount(3);

    const materials = page.getByRole('region', { name: 'Tayyorlov materiallari' });
    await expect(materials.getByRole('button', { name: 'Buyurtma berish' })).toHaveCount(3);
    await materials.getByRole('button', { name: 'Buyurtma berish' }).first().click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Buyurtma');
    await dialog.getByRole('button', { name: 'Yopish' }).first().click();
    await expect(dialog).toBeHidden();
    await expect(materials.getByRole('button', { name: 'Buyurtma berish' }).first()).toBeFocused();

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );

    await page.getByRole('button', { name: 'Mavzu testi' }).first().click();
    await expect(page).toHaveURL(/\/test\/[^/]+$/);
  });

  test('signed-in user completes topic practice, checks review filters, history, and notebook', async ({
    page,
  }, testInfo) => {
    const suffix = `${testInfo.project.name}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const userEmail = `e2e-practice-${suffix}@example.com`;

    await page.goto('/royxatdan-otish');
    await page.getByLabel('Ism').fill('Practice Tester');
    await page.getByLabel('Email').fill(userEmail);
    await page.getByRole('textbox', { name: 'Parol', exact: true }).fill('PracticePass123!');
    await page.getByRole('button', { name: 'Roʼyxatdan oʻtish' }).click();
    await expect(page).toHaveURL(/\/profil$/);

    await page.goto('/testlar');
    const firstTopic = page.locator('a[href^="/testlar/"]').first();
    await expect(firstTopic).toBeVisible();
    await firstTopic.click();

    await expect(page).toHaveURL(/\/testlar\/[^/]+$/);
    await page.getByRole('button', { name: 'Testni boshlash' }).click();
    await expect(page).toHaveURL(/\/test\/[^/]+$/);

    const starredQuestionText = (await page.locator('h2').first().textContent())?.trim() ?? '';
    expect(starredQuestionText.length).toBeGreaterThan(0);

    const saveButton = page.getByRole('button', { name: 'Saqlash' });
    await saveButton.click();
    await expect(page.getByRole('button', { name: 'Saqlashdan olish' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    let answeredCount = 0;
    let wrongCount = 0;

    for (let step = 0; step < 6; step += 1) {
      if (step === 1) {
        const flagButton = page.getByRole('button', { name: 'Belgilash' });
        await flagButton.click();
        await expect(page.getByRole('button', { name: 'Belgini olish' })).toHaveAttribute(
          'aria-pressed',
          'true',
        );
      }

      const outcome = await answerCurrentQuestion(page, step % 4);
      answeredCount += 1;
      if (outcome === 'wrong') {
        wrongCount += 1;
      }

      if (answeredCount >= 3 && wrongCount >= 1) {
        break;
      }

      const nextButton = page.getByRole('button', { name: /^(Keyingi|Keyingi savol)$/ }).first();
      if (await nextButton.isDisabled()) {
        break;
      }
      await nextButton.click();
    }

    expect(wrongCount).toBeGreaterThanOrEqual(1);

    const attemptId = await finishAttemptViaDialog(page);

    await expect(
      page.getByRole('heading', { level: 1, name: 'Natija', exact: true }),
    ).toBeVisible();
    await expect(page.getByText(/^Baho:/)).toBeVisible();

    const reviewRadioGroup = page.getByRole('radiogroup', { name: 'Savollar tahlili' });
    await expect(reviewRadioGroup.getByRole('radio', { name: 'Barchasi' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    const allCardsCount = await page
      .locator('section')
      .filter({ hasText: 'Savollar tahlili' })
      .locator('h3')
      .count();
    expect(allCardsCount).toBeGreaterThanOrEqual(answeredCount);

    await reviewRadioGroup.getByRole('radio', { name: 'Faqat xatolar' }).click();
    await expect(reviewRadioGroup.getByRole('radio', { name: 'Faqat xatolar' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    const wrongReviewSection = page.locator('section').filter({ hasText: 'Savollar tahlili' });
    await expect(wrongReviewSection.getByText('Notoʻgʻri', { exact: true }).first()).toBeVisible();
    await expect(wrongReviewSection.getByText('Toʻgʻri', { exact: true })).toHaveCount(0);

    await page.goto('/profil/natijalar');
    await expect(page.getByRole('heading', { level: 1, name: 'Natijalar tarixi' })).toBeVisible();
    await expect(page.locator(`a[href="/natija/${attemptId}"]`)).toBeVisible();

    await page.goto('/profil/xatolar');
    await expect(page.getByRole('heading', { level: 1, name: 'Xatolar daftari' })).toBeVisible();

    const wrongTab = page.getByRole('tab', { name: /Xato qilinganlar/ });
    const savedTab = page.getByRole('tab', { name: /Saqlanganlar/ });
    await expect(wrongTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('button', { name: 'Tozalash' })).toBeVisible();

    await savedTab.click();
    await expect(savedTab).toHaveAttribute('aria-selected', 'true');
    await expect(savedTab).toContainText('(1)');
    await expect(page.getByText(starredQuestionText)).toBeVisible();

    await page.getByRole('button', { name: 'Tozalash' }).click();
    const clearSavedDialog = page.getByRole('alertdialog');
    await expect(clearSavedDialog).toBeVisible();
    await clearSavedDialog.getByRole('button', { name: 'Tozalash' }).click();
    await expect(page.getByText('Saqlangan savollar yoʻq.')).toBeVisible();
    await expect(savedTab).toContainText('(0)');

    await wrongTab.click();
    await expect(wrongTab).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('button', { name: 'Tozalash' }).click();
    const clearWrongDialog = page.getByRole('alertdialog');
    await expect(clearWrongDialog).toBeVisible();
    await clearWrongDialog.getByRole('button', { name: 'Tozalash' }).click();
    await expect(page.getByText('Xato qilingan savollar yoʻq.')).toBeVisible();
    await expect(wrongTab).toContainText('(0)');
  });

  test('signed-in user uses unlimited timer, keyboard shortcuts, retry, profile stats, and notebook practice', async ({
    page,
  }, testInfo) => {
    const suffix = `extra-${testInfo.project.name}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const userEmail = `e2e-extra-${suffix}@example.com`;

    await page.goto('/royxatdan-otish');
    await page.getByLabel('Ism').fill('Extra Tester');
    await page.getByLabel('Email').fill(userEmail);
    await page.getByRole('textbox', { name: 'Parol', exact: true }).fill('PracticePass123!');
    await page.getByRole('button', { name: 'Roʼyxatdan oʻtish' }).click();
    await expect(page).toHaveURL(/\/profil$/);

    await page.goto('/testlar/konstitutsiya');
    await page.getByRole('combobox').click();
    await page.getByRole('option', { name: 'Vaqtsiz' }).click();
    await page.getByRole('button', { name: 'Testni boshlash' }).click();
    await expect(page).toHaveURL(/\/test\/[^/]+$/);

    await expect(page.locator('[aria-label^="Qolgan vaqt:"]')).toHaveCount(0);

    const openInput = page.getByRole('textbox', { name: 'Javobingizni yozing' });
    if (await openInput.isVisible()) {
      await openInput.fill('__e2e_wrong_answer__');
      await page.getByRole('button', { name: 'Javobni yuborish' }).click();
      await expect(page.getByText(/^(Toʻgʻri|Notoʻgʻri)$/)).toBeVisible();
    } else {
      await page.keyboard.press('1');
      await expect(page.getByText(/^(Toʻgʻri|Notoʻgʻri)$/)).toBeVisible();
      await page.keyboard.press('Enter');
      await expect(page.getByText('2 / 25')).toBeVisible();
    }

    const firstAttemptId = await finishAttemptViaDialog(page);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Natija', exact: true }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Qayta ishlash' }).click();
    await expect(page).toHaveURL(/\/test\/[^/]+$/);
    expect(page.url().split('/').pop()).not.toBe(firstAttemptId);
    await finishAttemptViaDialog(page);

    await page.goto('/profil');
    await expect(page.getByText('Urinishlar')).toBeVisible();
    await expect(page.getByText('2', { exact: true }).first()).toBeVisible();
    await expect(page.locator('main').getByText('Talaba')).toBeVisible();

    await page.goto('/profil/xatolar');
    await expect(page.getByRole('button', { name: 'Qayta ishlash' })).toBeVisible();
    await page.getByRole('button', { name: 'Qayta ishlash' }).click();
    await expect(page).toHaveURL(/\/test\/[^/]+$/);
  });
});
