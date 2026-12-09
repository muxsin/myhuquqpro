'use client';

import { useState } from 'react';
import {
  ADMIN_QUESTIONS_PAGE_SIZE,
  type AdminQuestionsQuery,
  type QuestionBank,
  type QuestionType,
} from '@/entities/admin-question';

export const ALL = 'all';
export type ActiveFilter = typeof ALL | 'active' | 'inactive';

export function useQuestionFilters() {
  const [topic, setTopic] = useState<string>(ALL);
  const [bank, setBank] = useState<string>(ALL);
  const [type, setType] = useState<string>(ALL);
  const [active, setActive] = useState<ActiveFilter>(ALL);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const reset =
    <T>(setter: (value: T) => void) =>
    (value: T) => {
      setter(value);
      setPage(1);
    };

  const query: AdminQuestionsQuery = {
    topic: topic === ALL ? undefined : topic,
    bank: bank === ALL ? undefined : (bank as QuestionBank),
    type: type === ALL ? undefined : (type as QuestionType),
    active: active === ALL ? undefined : active === 'active',
    q: search,
    page,
    size: ADMIN_QUESTIONS_PAGE_SIZE,
  };

  return {
    topic,
    bank,
    type,
    active,
    page,
    query,
    setTopic: reset(setTopic),
    setBank: reset(setBank),
    setType: reset(setType),
    setActive: reset(setActive),
    setSearch: reset(setSearch),
    setPage,
  };
}
