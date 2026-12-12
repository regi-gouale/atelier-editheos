import { z } from 'zod';
import { ManuscriptError, type ManuscriptDatabase } from './manuscript';
const creation = z.object({
  mutationId: z.string().uuid(),
  expectedRevision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER - 1),
  title: z.string().max(300),
  objective: z.string().max(20000),
  ideas: z.array(z.string().max(20000)).max(100),
  targetWords: z.number().int().nonnegative().max(10000000).nullable(),
}).strict();
export class ChapterStore {
  constructor(private db: ManuscriptDatabase) {}
  async create(spaceId: string, actorId: string, raw: unknown) {
    const parsed = creation.safeParse(raw);
    if (!parsed.success) throw new ManuscriptError('INVALID_COMMAND', 400);
    const c = parsed.data;
    const fingerprint = JSON.stringify(['chapter.create.v1', c.expectedRevision, c.title, c.objective, c.ideas, c.targetWords]);
    try {
      await this.db.batch([this.db.prepare(`INSERT INTO chapter_creations
        (space_id,actor_id,mutation_id,fingerprint,expected_revision,chapter_id,title,objective,ideas,target_words)
        VALUES(?,?,?,?,?,?,?,?,?,?)`).bind(spaceId, actorId, c.mutationId, fingerprint,
          c.expectedRevision, crypto.randomUUID(), c.title, c.objective, JSON.stringify(c.ideas), c.targetWords)]);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      for (const [code, status] of Object.entries({ NOT_FOUND: 404, MUTATION_CONFLICT: 409, REVISION_CONFLICT: 412 }))
        if (message.includes(code)) throw new ManuscriptError(code, status);
      throw error;
    }
    const row = await this.db.prepare(`SELECT m.result FROM chapter_creations m JOIN spaces s ON s.id=m.space_id
      WHERE m.space_id=? AND m.actor_id=? AND m.mutation_id=? AND s.owner_id=?`)
      .bind(spaceId, actorId, c.mutationId, actorId).first<{ result: string }>();
    if (!row) throw new ManuscriptError('NOT_FOUND', 404);
    return JSON.parse(row.result);
  }
  async updatePlan(spaceId: string, actorId: string, chapterId: string, raw: unknown) {
    const parsed = creation.safeParse(raw);
    if (!parsed.success) throw new ManuscriptError('INVALID_COMMAND', 400);
    const c = parsed.data;
    const fingerprint = JSON.stringify(['chapter.plan.v1', chapterId, c.expectedRevision, c.title, c.objective, c.ideas, c.targetWords]);
    try {
      await this.db.batch([this.db.prepare(`INSERT INTO chapter_plan_mutations
        (space_id,actor_id,mutation_id,chapter_id,fingerprint,expected_revision,title,objective,ideas,target_words)
        VALUES(?,?,?,?,?,?,?,?,?,?)`).bind(spaceId, actorId, c.mutationId, chapterId, fingerprint,
          c.expectedRevision, c.title, c.objective, JSON.stringify(c.ideas), c.targetWords)]);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      for (const [code, status] of Object.entries({ NOT_FOUND: 404, MUTATION_CONFLICT: 409, REVISION_CONFLICT: 412 }))
        if (message.includes(code)) throw new ManuscriptError(code, status);
      throw error;
    }
    const row = await this.db.prepare(`SELECT m.result FROM chapter_plan_mutations m JOIN spaces s ON s.id=m.space_id
      WHERE m.space_id=? AND m.actor_id=? AND m.mutation_id=? AND s.owner_id=?`)
      .bind(spaceId, actorId, c.mutationId, actorId).first<{ result: string }>();
    if (!row) throw new ManuscriptError('NOT_FOUND', 404);
    return JSON.parse(row.result);
  }
  async reorder(spaceId: string, actorId: string, raw: unknown) {
    const parsed = z.object({
      mutationId: z.string().uuid(),
      expectedRevision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER - 1),
      chapterIds: z.array(z.string().uuid()).max(10000),
    }).strict().safeParse(raw);
    if (!parsed.success) throw new ManuscriptError('INVALID_COMMAND', 400);
    const c = parsed.data;
    const fingerprint = JSON.stringify(['chapter.order.v1', c.expectedRevision, c.chapterIds]);
    try {
      await this.db.batch([this.db.prepare(`INSERT INTO chapter_order_mutations
        (space_id,actor_id,mutation_id,fingerprint,expected_revision,chapter_ids) VALUES(?,?,?,?,?,?)`)
        .bind(spaceId, actorId, c.mutationId, fingerprint, c.expectedRevision, JSON.stringify(c.chapterIds))]);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      for (const [code, status] of Object.entries({ NOT_FOUND: 404, MUTATION_CONFLICT: 409, REVISION_CONFLICT: 412, INVALID_ORDER: 400 }))
        if (message.includes(code)) throw new ManuscriptError(code, status);
      throw error;
    }
    const row = await this.db.prepare(`SELECT m.result FROM chapter_order_mutations m JOIN spaces s ON s.id=m.space_id
      WHERE m.space_id=? AND m.actor_id=? AND m.mutation_id=? AND s.owner_id=?`)
      .bind(spaceId, actorId, c.mutationId, actorId).first<{ result: string }>();
    if (!row) throw new ManuscriptError('NOT_FOUND', 404);
    return JSON.parse(row.result);
  }
  async list(spaceId: string, actorId: string) {
    // One authorized snapshot: revision and ordered chapter summaries cannot race each other.
    const row = await this.db.prepare(`SELECT b.revision AS bookRevision,
      (SELECT json_group_array(json_object('chapterId',id,'revision',revision,'wordCount',word_count,
        'position',position,'title',title,'objective',objective,'ideas',json(ideas),'targetWords',target_words))
        FROM (SELECT c.id,c.revision,c.word_count,p.position,COALESCE(p.title,'') AS title,
          COALESCE(p.objective,'') AS objective,COALESCE(p.ideas,'[]') AS ideas,p.target_words
          FROM chapters c LEFT JOIN chapter_plans p ON p.space_id=c.space_id AND p.chapter_id=c.id
          WHERE c.space_id=s.id ORDER BY p.position,c.id)) AS chapters
      FROM spaces s JOIN books b ON b.space_id=s.id WHERE s.id=? AND s.owner_id=?`)
      .bind(spaceId, actorId).first<{ bookRevision: number; chapters: string }>();
    if (!row) throw new ManuscriptError('NOT_FOUND', 404);
    return { bookRevision: row.bookRevision, chapters: JSON.parse(row.chapters) };
  }
}
