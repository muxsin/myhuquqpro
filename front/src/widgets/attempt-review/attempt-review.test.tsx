import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import type { AttemptItemView } from '@/entities/attempt';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { AttemptReview } from './index';

const reviewItems: AttemptItemView[] = [
  {
    position: 0,
    questionId: 'q-1',
    topicId: 'constitution',
    topicName: { uz: 'Konstitutsiya' },
    type: 'mcq',
    section: null,
    scenarioText: null,
    text: { uz: 'Toʻgʻri ishlangan savol' },
    options: [{ uz: 'Bir' }, { uz: 'Ikki' }, { uz: 'Uch' }, { uz: 'Toʻrt' }],
    answer: { selectedIndex: 0 },
    flagged: false,
    answeredAt: '2026-12-04T12:00:00.000Z',
    isCorrect: true,
    correctIndex: 0,
    explanation: { uz: 'Izoh 1' },
  },
  {
    position: 1,
    questionId: 'q-2',
    topicId: 'civil',
    topicName: { uz: 'Fuqarolik' },
    type: 'mcq',
    section: null,
    scenarioText: null,
    text: { uz: 'Xato qilingan savol' },
    options: [{ uz: 'Alpha' }, { uz: 'Beta' }, { uz: 'Gamma' }, { uz: 'Delta' }],
    answer: { selectedIndex: 0 },
    flagged: false,
    answeredAt: '2026-12-04T12:01:00.000Z',
    isCorrect: false,
    correctIndex: 1,
    explanation: { uz: 'Beta toʻgʻri' },
  },
];

describe('widgets/attempt-review', () => {
  it('filters between all and only wrong answers', async () => {
    const user = userEvent.setup();

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <AttemptReview items={reviewItems} />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('Toʻgʻri ishlangan savol')).toBeInTheDocument();
    expect(screen.getByText('Xato qilingan savol')).toBeInTheDocument();
    expect(screen.getByText('B. Beta')).toBeInTheDocument();
    expect(screen.getByText('Beta toʻgʻri')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: uzMessages.practice.filterWrong }));

    expect(screen.queryByText('Toʻgʻri ishlangan savol')).not.toBeInTheDocument();
    expect(screen.getByText('Xato qilingan savol')).toBeInTheDocument();
  });

  it('shows empty state when filtering only wrong and all answers are correct', async () => {
    const user = userEvent.setup();

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <AttemptReview items={[reviewItems[0]!]} />
      </NextIntlClientProvider>,
    );

    await user.click(screen.getByRole('radio', { name: uzMessages.practice.filterWrong }));
    expect(screen.getByText(uzMessages.practice.noWrongAnswers)).toBeInTheDocument();
  });

  it('renders localized exam section badges and Y-2 scenario text on review rows', () => {
    const examItems: AttemptItemView[] = [
      { ...reviewItems[0]!, position: 0, questionId: 'e-1', section: 'y1' },
      {
        ...reviewItems[1]!,
        position: 32,
        questionId: 'e-2',
        section: 'y2',
        scenarioText: { uz: 'Vaziyat matni' },
      },
      {
        position: 35,
        questionId: 'e-3',
        topicId: null,
        topicName: null,
        type: 'open',
        section: 'open',
        scenarioText: null,
        text: { uz: 'Ochiq savol matni' },
        options: null,
        answer: { text: 'Sudya' },
        flagged: false,
        answeredAt: '2026-12-04T12:02:00.000Z',
        isCorrect: true,
        displayAnswer: { uz: 'Sudya' },
      },
    ];

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <AttemptReview items={examItems} />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(uzMessages.practice.examSections.y1)).toBeInTheDocument();
    expect(screen.getByText(uzMessages.practice.examSections.y2)).toBeInTheDocument();
    expect(screen.getByText(uzMessages.practice.examSections.open)).toBeInTheDocument();
    expect(screen.getByText('Vaziyat matni')).toBeInTheDocument();
  });
});
