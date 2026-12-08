import { createHash, timingSafeEqual } from 'node:crypto';
import { revalidateTag } from 'next/cache';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';

const revalidateBodySchema = z
  .object({
    tags: z.array(z.string().trim().min(1).max(128)).min(1).max(100),
  })
  .strict();

function sha256(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

function isSecretValid(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) {
    return false;
  }
  return timingSafeEqual(sha256(provided), sha256(expected));
}

export async function POST(request: NextRequest) {
  const providedSecret = request.headers.get('x-revalidate-secret');
  const expectedSecret = process.env['REVALIDATE_SECRET'];

  if (!isSecretValid(providedSecret, expectedSecret)) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Invalid revalidate secret' } },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Invalid JSON body' } },
      { status: 422 },
    );
  }

  const parsed = revalidateBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid revalidate payload',
          details: parsed.error.flatten(),
        },
      },
      { status: 422 },
    );
  }

  const uniqueTags = Array.from(new Set(parsed.data.tags));
  for (const tag of uniqueTags) {
    revalidateTag(tag, { expire: 0 });
  }

  return NextResponse.json({ revalidated: true, tags: uniqueTags }, { status: 200 });
}
