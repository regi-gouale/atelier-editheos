import { z } from 'zod';
import {parseRichDocument, plainText, type RichDocument} from '../domain/rich-document';

// Adapter boundary: actorId MUST come from a verified server session, never JSON.
// Private HTTP routes supply identity through Better Auth and bind chapter IDs to their URL.
export interface Statement {
  bind(...values: (string | number | null)[]): Statement;
  first<T>(): Promise<T | null>;
}
export interface ManuscriptDatabase {
  prepare(sql: string): Statement;
  batch(statements: Statement[]): Promise<unknown>;
}
export class ManuscriptError extends Error {
  constructor(public code: string, public status: number) { super(code); }
}
const commandSchema = z.object({
  mutationId: z.string().uuid(),
  chapterId: z.string().min(1).max(128),
  expectedRevision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER - 1),
  content: z.string().max(500_000),
  richDocument: z.unknown().optional(),
}).strict();
export type SaveCommand = z.infer<typeof commandSchema>;
export interface Receipt {
  status: 'committed'; mutationId: string; chapterId: string; revision: number;
  bookRevision: number; wordCount: number; countVersion: string; committedAt: string;
}
// Explicit provisional algorithm; French tokenization corpus still needs product validation.
export function countWords(text: string): number {
  return text.match(/\S+/gu)?.length ?? 0;
}
const receiptSql = `SELECT m.result FROM manuscript_mutations m
  JOIN spaces s ON s.id = m.space_id
  WHERE m.space_id = ? AND m.actor_id = ? AND m.mutation_id = ? AND s.owner_id = ?`;

export class ManuscriptStore {
  constructor(private db: ManuscriptDatabase) {}
  async receipt(spaceId: string, actorId: string, mutationId: string): Promise<Receipt | null> {
    const row = await this.db.prepare(receiptSql).bind(spaceId, actorId, mutationId, actorId)
      .first<{ result: string }>();
    return row ? JSON.parse(row.result) : null;
  }
  async chapter(spaceId: string, actorId: string, chapterId: string) {
    const row = await this.db.prepare(`SELECT c.id, c.content, c.rich_document AS richDocument, c.word_count AS wordCount, c.revision
      FROM chapters c JOIN spaces s ON s.id = c.space_id
      WHERE c.space_id = ? AND c.id = ? AND s.owner_id = ?`)
      .bind(spaceId, chapterId, actorId).first<{ id: string; content: string; richDocument: string | null; wordCount: number; revision: number }>();
    if (!row) throw new ManuscriptError('NOT_FOUND', 404);
    return {...row, richDocument: row.richDocument ? parseRichDocument(JSON.parse(row.richDocument)) : null};
  }
  async save(spaceId: string, actorId: string, raw: unknown): Promise<Receipt> {
    return this.commit(spaceId, actorId, raw, 'writing');
  }
  // Origin is a server operation choice, not a field accepted in SaveCommand.
  // Import/restore routes will require separate authorization and source validation.
  private async commit(spaceId: string, actorId: string, raw: unknown, origin: 'writing'): Promise<Receipt> {
    const parsed = commandSchema.safeParse(raw);
    if (!parsed.success) throw new ManuscriptError('INVALID_COMMAND', 400);
    const c = parsed.data;
    let richDocument:RichDocument|undefined;
    if(c.richDocument!==undefined){try {richDocument=parseRichDocument(c.richDocument);if(plainText(richDocument)!==c.content)throw new Error();}catch {throw new ManuscriptError('INVALID_RICH_DOCUMENT',400);}}
    const canonical = JSON.stringify([spaceId, actorId, 'chapter.save.v1', c.chapterId,
      c.expectedRevision, c.content, origin, ...(richDocument ? [richDocument] : [])]);
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
    const fingerprint = Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('');
    try {
      await this.db.batch([this.db.prepare(`INSERT INTO manuscript_mutations
        (space_id,actor_id,mutation_id,chapter_id,fingerprint,expected_revision,content,word_count,count_version,origin,rich_document)
        VALUES(?,?,?,?,?,?,?,?,'whitespace-v1',?,?)`).bind(spaceId, actorId, c.mutationId,
          c.chapterId, fingerprint, c.expectedRevision, c.content, countWords(c.content), origin, richDocument ? JSON.stringify(richDocument) : null)]);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      for (const [code, status] of Object.entries({ NOT_FOUND: 404, MUTATION_CONFLICT: 409,
        RICH_DOCUMENT_REQUIRED: 409, REVISION_CONFLICT: 412, QUOTA_EXCEEDED: 422 })) {
        if (message.includes(code)) throw new ManuscriptError(code, status);
      }
      throw error; // Unexpected storage failures must never be reported as saved.
    }
    // Reauthorize the response too: ownership may have changed after commit.
    const receipt = await this.receipt(spaceId, actorId, c.mutationId);
    if (!receipt) throw new ManuscriptError('NOT_FOUND', 404);
    return receipt;
  }
}
