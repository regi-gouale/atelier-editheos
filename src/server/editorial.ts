import { applyEditorial, editorialCommand, EditorialError, type ChapterSnapshot, type EditorialState } from '../domain/editorial';
import type { ManuscriptDatabase } from './manuscript';
const access = `(s.owner_id=? OR EXISTS(SELECT 1 FROM editorial_assignments a WHERE a.space_id=s.id AND a.editor_id=? AND a.active=1))`;
export class EditorialStore {
  constructor(private db: ManuscriptDatabase) {}
  async read(chapterId: string, actorId: string): Promise<ChapterSnapshot> {
    const row = await this.db.prepare(`SELECT c.id AS chapterId,c.space_id AS spaceId,c.content,c.revision,
      COALESCE(p.title,'') AS title,CASE WHEN s.owner_id=? THEN 'author' ELSE 'editor' END AS role,e.document
      FROM chapters c JOIN spaces s ON s.id=c.space_id
      JOIN editorial_chapters e ON e.space_id=c.space_id AND e.chapter_id=c.id
      LEFT JOIN chapter_plans p ON p.space_id=c.space_id AND p.chapter_id=c.id
      WHERE c.id=? AND ${access}`).bind(actorId, chapterId, actorId, actorId)
      .first<Omit<ChapterSnapshot, 'editorial'> & { document: string }>();
    if (!row) throw new EditorialError('NOT_FOUND', 404);
    const { document, ...chapter } = row;
    return { ...chapter, editorial: JSON.parse(document) as EditorialState };
  }
  async history(chapterId: string, actorId: string) {
    const row = await this.db.prepare(`SELECT json_group_array(json_object('actorId',actor_id,'revision',revision,
      'action',action,'detail',detail,'at',committed_at,'editorial',json(document))) AS history
      FROM (SELECT h.* FROM editorial_history h JOIN spaces s ON s.id=h.space_id
        WHERE h.chapter_id=? AND ${access} ORDER BY h.id)`).bind(chapterId, actorId, actorId).first<{ history: string }>();
    await this.read(chapterId, actorId);
    return JSON.parse(row?.history ?? '[]');
  }
  private async receipt(chapterId: string, actorId: string, mutationId: string) {
    return this.db.prepare(`SELECT m.fingerprint,m.result FROM editorial_mutations m JOIN spaces s ON s.id=m.space_id
      WHERE m.chapter_id=? AND m.actor_id=? AND m.mutation_id=? AND ${access}`)
      .bind(chapterId, actorId, mutationId, actorId, actorId).first<{ fingerprint: string; result: string }>();
  }
  async execute(chapterId: string, actorId: string, raw: unknown) {
    const parsed = editorialCommand.safeParse(raw);
    if (!parsed.success) throw new EditorialError('INVALID_COMMAND', 400);
    const c = parsed.data;
    const chapter = await this.read(chapterId, actorId);
    const fingerprint = JSON.stringify({ chapterId, command: c });
    const previous = await this.receipt(chapterId, actorId, c.mutationId);
    if (previous) {
      if (previous.fingerprint !== fingerprint) throw new EditorialError('MUTATION_CONFLICT');
      return JSON.parse(previous.result);
    }
    const document = applyEditorial(chapter, c, actorId, new Date().toISOString());
    try {
      await this.db.batch([this.db.prepare(`INSERT INTO editorial_mutations(space_id,chapter_id,actor_id,mutation_id,role,
        fingerprint,expected_revision,expected_state,expected_review,document) VALUES(?,?,?,?,?,?,?,?,?,?)`)
        .bind(chapter.spaceId, chapterId, actorId, c.mutationId, chapter.role, fingerprint,
          c.expectedRevision, c.expectedStateVersion, c.expectedReviewVersion, JSON.stringify(document))]);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      for (const [code, status] of Object.entries({ NOT_FOUND: 404, MUTATION_CONFLICT: 409, REVISION_CONFLICT: 412 }))
        if (message.includes(code)) throw new EditorialError(code, status);
      throw error;
    }
    const receipt = await this.receipt(chapterId, actorId, c.mutationId);
    if (!receipt) throw new EditorialError('NOT_FOUND', 404);
    return JSON.parse(receipt.result);
  }
  async dashboard(actorId: string) {
    // Consume persisted word counts/activity. No new progress engine or invented schedule.
    const row = await this.db.prepare(`SELECT json_group_array(json_object(
      'spaceId',s.id,'timeZone',s.time_zone,'authorId',s.owner_id,'author',u.name,'project',b.title,
      'targetWords',(SELECT json_extract(profile,'$.targetWords') FROM project_profiles WHERE space_id=s.id),
      'lastLogin',(SELECT connected_at FROM editorial_logins WHERE user_id=s.owner_id),
      'lastWriting',(SELECT MAX(committed_at) FROM manuscript_events WHERE space_id=s.id AND qualifies_activity=1),
      'activeChapterId',(SELECT chapter_id FROM manuscript_events WHERE space_id=s.id AND qualifies_activity=1 ORDER BY committed_at DESC,rowid DESC LIMIT 1),
      'chapters',json((SELECT json_group_array(json_object('chapterId',c.id,'title',COALESCE(p.title,''),
        'words',c.word_count,'targetWords',p.target_words,'editorial',json(e.document))) FROM chapters c
        JOIN editorial_chapters e ON e.space_id=c.space_id AND e.chapter_id=c.id
        LEFT JOIN chapter_plans p ON p.space_id=c.space_id AND p.chapter_id=c.id WHERE c.space_id=s.id)))) AS projects
      FROM spaces s JOIN books b ON b.space_id=s.id LEFT JOIN user u ON u.id=s.owner_id WHERE ${access}`)
      .bind(actorId, actorId).first<{ projects: string }>();
    return { projects: JSON.parse(row?.projects ?? '[]') };
  }
}
