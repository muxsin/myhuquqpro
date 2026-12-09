import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const METADATA_EXPORT_RE =
  /export\s+(?:const\s+metadata\b|(?:async\s+)?function\s+generateMetadata\b)/;
const NOINDEX_RE = /noindex:\s*true|index:\s*false/;

function collectPageFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const fullPath = path.join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      files.push(...collectPageFiles(fullPath));
      continue;
    }
    if (entry === 'page.tsx') {
      files.push(fullPath);
    }
  }
  return files.sort();
}

describe('app/**/page.tsx metadata coverage', () => {
  it('ensures every page.tsx exports metadata or generateMetadata', () => {
    const appDir = path.resolve(__dirname);
    const pageFiles = collectPageFiles(appDir);

    expect(pageFiles.length).toBeGreaterThan(0);

    for (const filePath of pageFiles) {
      const content = readFileSync(filePath, 'utf8');
      const relative = path.relative(appDir, filePath);
      expect(content, `Missing metadata/generateMetadata export in ${relative}`).toMatch(
        METADATA_EXPORT_RE,
      );

      if (relative.includes('/admin/') || relative.includes('[...rest]')) {
        expect(content, `Expected noindex in ${relative}`).toMatch(NOINDEX_RE);
      }
    }
  });
});
