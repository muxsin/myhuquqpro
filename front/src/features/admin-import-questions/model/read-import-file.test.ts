import { describe, expect, it } from 'vitest';
import { extractImportItems, readImportFile } from './read-import-file';

function jsonFile(content: string): File {
  return new File([content], 'questions.json', { type: 'application/json' });
}

describe('readImportFile', () => {
  it('accepts a bare array and an items wrapper', async () => {
    expect(await readImportFile(jsonFile('[{"id":"a"}]'))).toEqual({
      ok: true,
      items: [{ id: 'a' }],
    });
    expect(extractImportItems({ items: [1, 2] })).toEqual([1, 2]);
  });

  it('rejects broken json, wrong shape and empty lists', async () => {
    expect(await readImportFile(jsonFile('{'))).toEqual({ ok: false, error: 'badJson' });
    expect(await readImportFile(jsonFile('{"a":1}'))).toEqual({ ok: false, error: 'badJson' });
    expect(await readImportFile(jsonFile('[]'))).toEqual({ ok: false, error: 'noItems' });
  });
});
