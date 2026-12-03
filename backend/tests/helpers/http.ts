import type { Response } from 'supertest';

export type ErrorResponse = {
  error: { code: string; message: string; details?: unknown };
};

export function errorBody(res: Response): ErrorResponse {
  return res.body as ErrorResponse;
}
