'use client';

import { useState, type FormEvent } from 'react';
import { ApiError } from '@/shared/api';
import {
  buildPayload,
  draftFromSource,
  emptyDraft,
  serverFieldErrors,
  type Draft,
  type DraftErrors,
} from './draft';
import {
  LANDING_BLOCKS_MAX,
  LANDING_BLOCK_FIELDS,
  LANDING_FIELDS,
  type LandingPage,
} from './landing-fields';
import { useContentErrorMessage } from './use-content-error-message';

export type BlockDraft = { key: number; draft: Draft };

const BLOCK_PATH_RE = /^blocks\.(\d+)\.(.+)$/;

function omitKey(errors: DraftErrors, key: string): DraftErrors {
  return Object.fromEntries(Object.entries(errors).filter(([name]) => name !== key));
}

export type UseLandingFormOptions = {
  page: LandingPage;
  save: (payload: Record<string, unknown>) => Promise<unknown>;
  onSaved: () => void;
};

export function useLandingForm({ page, save, onSaved }: UseLandingFormOptions) {
  const errorMessage = useContentErrorMessage();
  const [draft, setDraft] = useState<Draft>(() => draftFromSource(LANDING_FIELDS, page));
  const [blocks, setBlocks] = useState<BlockDraft[]>(() =>
    page.blocks.map((block, key) => ({ key, draft: draftFromSource(LANDING_BLOCK_FIELDS, block) })),
  );
  const [nextKey, setNextKey] = useState(page.blocks.length);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [blockErrors, setBlockErrors] = useState<Record<number, DraftErrors>>({});
  const [formError, setFormError] = useState<string | undefined>(undefined);
  const [isPending, setIsPending] = useState(false);

  const setValue = (key: string, value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => omitKey(current, key));
    setFormError(undefined);
  };

  const setBlockValue = (blockKey: number, key: string, value: string) => {
    setBlocks((current) =>
      current.map((block) =>
        block.key === blockKey ? { ...block, draft: { ...block.draft, [key]: value } } : block,
      ),
    );
    setBlockErrors((current) => ({
      ...current,
      [blockKey]: omitKey(current[blockKey] ?? {}, key),
    }));
    setFormError(undefined);
  };

  const addBlock = () => {
    if (blocks.length >= LANDING_BLOCKS_MAX) return;
    setBlocks((current) => [...current, { key: nextKey, draft: emptyDraft(LANDING_BLOCK_FIELDS) }]);
    setNextKey((current) => current + 1);
  };

  const removeBlock = (blockKey: number) => {
    setBlocks((current) =>
      current.length > 1 ? current.filter((block) => block.key !== blockKey) : current,
    );
  };

  const moveBlock = (index: number, direction: -1 | 1) => {
    setBlocks((current) => {
      const target = index + direction;
      const first = current[index];
      const second = current[target];
      if (!first || !second) return current;
      const next = [...current];
      next[index] = second;
      next[target] = first;
      return next;
    });
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;
    setFormError(undefined);

    const pageResult = buildPayload(LANDING_FIELDS, draft);
    const blockResults = blocks.map((block) => buildPayload(LANDING_BLOCK_FIELDS, block.draft));
    const nextBlockErrors: Record<number, DraftErrors> = {};
    blocks.forEach((block, index) => {
      const result = blockResults[index];
      if (result && !result.ok) nextBlockErrors[block.key] = result.errors;
    });

    if (!pageResult.ok || Object.keys(nextBlockErrors).length > 0) {
      setErrors(pageResult.ok ? {} : pageResult.errors);
      setBlockErrors(nextBlockErrors);
      return;
    }

    const payload = {
      ...pageResult.payload,
      blocks: blockResults.map((result) => (result.ok ? result.payload : {})),
    };

    setIsPending(true);
    try {
      await save(payload);
      onSaved();
    } catch (error) {
      if (error instanceof ApiError) {
        setErrors(serverFieldErrors(error.details, LANDING_FIELDS));
        const details = Array.isArray(error.details) ? (error.details as { path?: unknown }[]) : [];
        const mapped: Record<number, DraftErrors> = {};
        for (const detail of details) {
          const match = typeof detail.path === 'string' ? BLOCK_PATH_RE.exec(detail.path) : null;
          const index = match ? Number(match[1]) : -1;
          const block = blocks[index];
          const rest = match?.[2];
          if (!block || !rest) continue;
          const key = rest.includes('.') ? rest : `${rest}.uz`;
          mapped[block.key] = { ...mapped[block.key], [key]: 'invalid' };
        }
        setBlockErrors(mapped);
      }
      setFormError(errorMessage(error));
    } finally {
      setIsPending(false);
    }
  };

  return {
    draft,
    blocks,
    errors,
    blockErrors,
    formError,
    isPending,
    setValue,
    setBlockValue,
    addBlock,
    removeBlock,
    moveBlock,
    submit,
  };
}
