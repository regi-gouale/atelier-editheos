import { z } from 'zod';
// Draft fields remain optional in meaning, but commands replace one complete profile.
const text = z.string().max(100_000);
export const profileSchema = z.object({
  subtitle: text, genreCode: z.string().max(100), genreVersion: z.string().max(100),
  genrePrecision: text, legacyGenre: text, subject: text, summary: text,
  targetReader: text, problem: text, transformation: text, message: text,
  tone: text, style: text, format: z.string().max(300),
  targetWords: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).nullable(),
  desiredPages: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).nullable(),
  targetDate: z.string().refine(value => value === '' ||
    (/^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value)),
}).strict();
export const emptyProfile = {
  subtitle: '', genreCode: '', genreVersion: '', genrePrecision: '', legacyGenre: '',
  subject: '', summary: '', targetReader: '', problem: '', transformation: '',
  message: '', tone: '', style: '', format: '', targetWords: null, desiredPages: null,
  targetDate: '',
};
export type ProjectProfile = z.infer<typeof profileSchema>;
