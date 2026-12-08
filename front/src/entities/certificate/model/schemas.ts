import { z } from 'zod';
import { CERTIFICATE_CODE_RE } from '@/shared/config';
import { I18nTextSchema } from '@/shared/lib';

export const CERTIFICATE_GRADES = ['A+', 'A', 'B+', 'B', 'C+', 'C', 'not_ready'] as const;
export const CertificateGradeSchema = z.enum(CERTIFICATE_GRADES);
export type CertificateGrade = z.infer<typeof CertificateGradeSchema>;

export const CertificateCodeSchema = z.string().trim().toUpperCase().regex(CERTIFICATE_CODE_RE);

export const PublicCertificateSchema = z.object({
  publicCode: z.string().regex(CERTIFICATE_CODE_RE),
  holderName: z.string().min(1),
  topicId: z.string().min(1),
  topicName: I18nTextSchema,
  percent: z.number().int().min(0).max(100),
  grade: CertificateGradeSchema,
  issuedAt: z.string(),
});
export type PublicCertificate = z.infer<typeof PublicCertificateSchema>;

export const MyCertificateItemSchema = z.object({
  id: z.string().min(1),
  publicCode: z.string().regex(CERTIFICATE_CODE_RE),
  topicId: z.string().min(1),
  topicName: I18nTextSchema,
  attemptId: z.string().min(1),
  holderName: z.string().min(1),
  percent: z.number().int().min(0).max(100),
  grade: CertificateGradeSchema,
  issuedAt: z.string(),
});
export type MyCertificateItem = z.infer<typeof MyCertificateItemSchema>;

export const MyCertificatesResponseSchema = z.object({
  items: z.array(MyCertificateItemSchema),
});
export type MyCertificatesResponse = z.infer<typeof MyCertificatesResponseSchema>;

export type CertificateRenderData = Readonly<{
  publicCode: string;
  holderName: string;
  topicName: z.infer<typeof I18nTextSchema>;
  percent: number;
  grade: CertificateGrade;
  issuedAt: string;
}>;
