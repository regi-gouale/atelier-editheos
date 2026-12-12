import { z } from 'zod';
import { countWords, ManuscriptError, type ManuscriptDatabase } from './manuscript';

const command = z.object({
  mutationId: z.string().uuid(),
  title: z.string().max(300), // An incomplete draft may have no title.
  timeZone: z.string().max(100).refine(value => {
    try { new Intl.DateTimeFormat('fr', { timeZone: value }); return true; }
    catch { return false; }
  }),
}).strict();
const titleCommand = z.object({
  mutationId: z.string().uuid(),
  expectedRevision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER - 1),
  title: z.string().max(300),
}).strict();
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
const profileCommand = z.object({
  mutationId: z.string().uuid(),
  expectedRevision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER - 1),
  profile: profileSchema,
}).strict();
export const emptyProfile = {
  subtitle: '', genreCode: '', genreVersion: '', genrePrecision: '', legacyGenre: '',
  subject: '', summary: '', targetReader: '', problem: '', transformation: '',
  message: '', tone: '', style: '', format: '', targetWords: null, desiredPages: null,
  targetDate: '',
};
function profileCounts(profile: z.infer<typeof profileSchema>) {
  return { subjectWords: countWords(profile.subject), targetReaderWords: countWords(profile.targetReader),
    countVersion: 'whitespace-v1', subjectLimit: 2000, targetReaderLimit: 1000 };
}
export class ProjectStore {
  constructor(private db: ManuscriptDatabase) {}
  async saveProfile(spaceId: string, actorId: string, raw: unknown) {
    const parsed = profileCommand.safeParse(raw);
    if (!parsed.success) throw new ManuscriptError('INVALID_COMMAND', 400);
    const c = parsed.data;
    const profile = JSON.stringify(c.profile);
    const fingerprint = JSON.stringify(['project.profile.v1', c.expectedRevision, c.profile]);
    try {
      await this.db.batch([this.db.prepare(`INSERT INTO project_profile_mutations
        (space_id,actor_id,mutation_id,fingerprint,expected_revision,profile)
        VALUES(?,?,?,?,?,?)`).bind(spaceId, actorId, c.mutationId, fingerprint, c.expectedRevision, profile)]);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      for (const [code, status] of Object.entries({ NOT_FOUND: 404, MUTATION_CONFLICT: 409, REVISION_CONFLICT: 412 }))
        if (message.includes(code)) throw new ManuscriptError(code, status);
      throw error;
    }
    const receipt = await this.db.prepare(`SELECT m.result FROM project_profile_mutations m
      JOIN spaces s ON s.id=m.space_id WHERE m.space_id=? AND m.actor_id=?
      AND m.mutation_id=? AND s.owner_id=?`).bind(spaceId, actorId, c.mutationId, actorId)
      .first<{ result: string }>();
    if (!receipt) throw new ManuscriptError('NOT_FOUND', 404);
    const result = JSON.parse(receipt.result);
    return { ...result, counts: profileCounts(result.profile) };
  }
  async rename(spaceId: string, actorId: string, raw: unknown) {
    const parsed = titleCommand.safeParse(raw);
    if (!parsed.success) throw new ManuscriptError('INVALID_COMMAND', 400);
    const c = parsed.data;
    const fingerprint = JSON.stringify(['project.title.v1', c.expectedRevision, c.title]);
    try {
      await this.db.batch([this.db.prepare(`INSERT INTO project_title_mutations
        (space_id,actor_id,mutation_id,fingerprint,expected_revision,title) VALUES(?,?,?,?,?,?)`)
        .bind(spaceId, actorId, c.mutationId, fingerprint, c.expectedRevision, c.title)]);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      for (const [code, status] of Object.entries({ NOT_FOUND: 404, MUTATION_CONFLICT: 409, REVISION_CONFLICT: 412 }))
        if (message.includes(code)) throw new ManuscriptError(code, status);
      throw error;
    }
    const receipt = await this.db.prepare(`SELECT m.result FROM project_title_mutations m
      JOIN spaces s ON s.id=m.space_id WHERE m.space_id=? AND m.actor_id=?
      AND m.mutation_id=? AND s.owner_id=?`).bind(spaceId, actorId, c.mutationId, actorId)
      .first<{ result: string }>();
    if (!receipt) throw new ManuscriptError('NOT_FOUND', 404);
    return JSON.parse(receipt.result);
  }
  async list(actorId: string) {
    const row = await this.db.prepare(`SELECT json_group_array(json_object(
      'spaceId', spaceId, 'title', title, 'timeZone', timeZone)) AS projects
      FROM (SELECT s.id AS spaceId, b.title, s.time_zone AS timeZone
        FROM spaces s JOIN books b ON b.space_id=s.id
        WHERE s.owner_id=? ORDER BY s.id)`)
      .bind(actorId).first<{ projects: string }>();
    return { projects: JSON.parse(row?.projects ?? '[]') };
  }
  async read(spaceId: string, actorId: string) {
    const project = await this.db.prepare(`SELECT s.id AS spaceId, b.id AS bookId,
      b.title, b.revision AS bookRevision, s.time_zone AS timeZone,
      s.manuscript_quota AS manuscriptQuota, p.profile AS profileJson FROM spaces s JOIN books b ON b.space_id=s.id
      LEFT JOIN project_profiles p ON p.space_id=s.id
      WHERE s.id=? AND s.owner_id=?`).bind(spaceId, actorId).first<Record<string, unknown> & { profileJson: string | null }>();
    if (!project) throw new ManuscriptError('NOT_FOUND', 404);
    const { profileJson, ...metadata } = project;
    const profile = profileJson ? JSON.parse(profileJson) : emptyProfile;
    return { ...metadata, profile, counts: profileCounts(profile) };
  }
  // actorId is exclusively supplied by the verified session; quota by server configuration.
  async create(actorId: string, raw: unknown, quota: number) {
    const parsed = command.safeParse(raw);
    if (!parsed.success) throw new ManuscriptError('INVALID_COMMAND', 400);
    if (!Number.isSafeInteger(quota) || quota < 0) throw new Error('PROJECT_CONFIGURATION');
    const c = parsed.data;
    const fingerprint = JSON.stringify(['project.create.v1', c.title, c.timeZone]);
    try {
      await this.db.batch([this.db.prepare(`INSERT INTO project_creations
        (actor_id,mutation_id,fingerprint,space_id,book_id,title,time_zone,manuscript_quota)
        VALUES(?,?,?,?,?,?,?,?)`).bind(actorId, c.mutationId, fingerprint,
          crypto.randomUUID(), crypto.randomUUID(), c.title, c.timeZone, quota)]);
    } catch (error) {
      if (error instanceof Error && error.message.includes('MUTATION_CONFLICT'))
        throw new ManuscriptError('MUTATION_CONFLICT', 409);
      throw error;
    }
    // Reauthorize even a replay, returning the original receipt rather than current mutable fields.
    const result = await this.db.prepare(`SELECT p.space_id AS spaceId, p.book_id AS bookId,
      p.mutation_id AS mutationId, p.created_at AS createdAt FROM project_creations p
      JOIN spaces s ON s.id=p.space_id
      WHERE p.actor_id=? AND p.mutation_id=? AND s.owner_id=?`)
      .bind(actorId, c.mutationId, actorId).first();
    if (!result) throw new ManuscriptError('NOT_FOUND', 404);
    return result;
  }
}
