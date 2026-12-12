import { z } from 'zod';
export const statuses = ['À écrire', 'En cours', 'Écrit', 'À relire par l’auteur', 'À analyser par l’éditeur', 'Correction demandée', 'Corrigé', 'Validé', 'Prêt pour publication'] as const;
export type Status = typeof statuses[number];
export type Role = 'author' | 'editor';
export class EditorialError extends Error {
  constructor(public code: string, public status = 409) { super(code); }
}
export const kinds = ['Commentaire', 'Reformulation proposée', 'Question', 'Développement', 'Répétition', 'Illustration'] as const;
const version = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER - 1);
const anchor = z.object({ start: version, end: version, quote: z.string().min(1).max(20000) }).strict();
const base = { mutationId: z.string().uuid(), expectedRevision: version, expectedStateVersion: version, expectedReviewVersion: version };
const threadBase = { ...base, threadId: z.string().uuid(), expectedThreadVersion: version };
const text = z.string().trim().min(1).max(20000);
export const editorialCommand = z.discriminatedUnion('action', [
  z.object({ ...base, action: z.literal('transition'), to: z.enum(statuses), reason: z.string().trim().max(20000).default('') }).strict(),
  z.object({ ...base, action: z.literal('create-thread'), kind: z.enum(kinds), text, anchor }).strict(),
  z.object({ ...threadBase, action: z.literal('reply'), text }).strict(),
  z.object({ ...threadBase, action: z.literal('signal-treated') }).strict(),
  z.object({ ...threadBase, action: z.literal('close'), reason: text }).strict(),
  z.object({ ...threadBase, action: z.literal('reopen'), reason: text }).strict(),
  z.object({ ...threadBase, action: z.literal('verify-anchor'), reason: text, anchor: anchor.optional() }).strict(),
]);
export type Command = z.infer<typeof editorialCommand>;
export interface Stamp { actorId: string; at: string; revision: number }
export interface Thread {
  id: string; version: number; kind: typeof kinds[number]; text: string;
  created: Stamp; state: 'Ouvert' | 'Répondu' | 'Traité';
  anchor: z.infer<typeof anchor> & { revision: number; state: 'current' | 'pending'; verification?: Stamp & { reason: string } };
  replies: (Stamp & { text: string; role: Role })[];
  signals: (Stamp & { threadVersion: number })[];
  closures: (Stamp & { reason: string })[];
}
export interface EditorialState {
  status: Status; stateVersion: number; reviewVersion: number;
  submittedRevision: number | null; validation: (Stamp & { obsolete: boolean }) | null;
  threads: Thread[];
}
export interface ChapterSnapshot {
  chapterId: string; spaceId: string; title: string; content: string; revision: number;
  role: Role; editorial: EditorialState;
}
const edges: Record<Role, Partial<Record<Status, Status[]>>> = {
  author: {
    'À écrire': ['En cours'], 'En cours': ['Écrit'], 'Écrit': ['À relire par l’auteur', 'En cours'],
    'À relire par l’auteur': ['À analyser par l’éditeur', 'En cours'],
    'Correction demandée': ['Corrigé'], 'Corrigé': ['À analyser par l’éditeur', 'En cours'],
    'À analyser par l’éditeur': ['En cours'], 'Validé': ['En cours'], 'Prêt pour publication': ['En cours'],
  },
  editor: { 'À analyser par l’éditeur': ['Correction demandée', 'Validé'], 'Validé': ['Prêt pour publication', 'Correction demandée'], 'Prêt pour publication': ['Correction demandée'] },
};
export function destinations(state: Status, role: Role): Status[] { return edges[role][state] ?? []; }
export function anchorStatus(thread: Thread, chapter: Pick<ChapterSnapshot, 'content' | 'revision'>) {
  // Code point offsets are shared with SQLite substr. Never search/move an anchor implicitly.
  const exact = Array.from(chapter.content).slice(thread.anchor.start, thread.anchor.end).join('') === thread.anchor.quote;
  if (!exact) return 'Orphelin — passage modifié ou supprimé';
  return thread.anchor.state === 'pending' || thread.anchor.revision !== chapter.revision ? 'À vérifier — ancienne révision' : 'Ancre confirmée';
}
export function applyEditorial(chapter: ChapterSnapshot, c: Command, actorId: string, at: string): EditorialState {
  const e = structuredClone(chapter.editorial);
  if (c.expectedRevision !== chapter.revision || c.expectedStateVersion !== e.stateVersion || c.expectedReviewVersion !== e.reviewVersion)
    throw new EditorialError('REVISION_CONFLICT', 412);
  const stamp = { actorId, at, revision: chapter.revision };
  const invalidate = () => { if (e.validation) e.validation.obsolete = true; };
  const requireEditor = () => { if (chapter.role !== 'editor') throw new EditorialError('FORBIDDEN', 403); };
  const requireAuthor = () => { if (chapter.role !== 'author') throw new EditorialError('FORBIDDEN', 403); };
  const checkAnchor = (a: z.infer<typeof anchor>) => {
    if (a.end <= a.start || Array.from(chapter.content).slice(a.start, a.end).join('') !== a.quote)
      throw new EditorialError('ANCHOR_MISMATCH', 422);
  };
  const publicChange = () => {
    if (e.status === 'Validé' || e.status === 'Prêt pour publication') {
      e.status = 'Correction demandée'; e.stateVersion++; invalidate();
    }
  };
  if (c.action === 'transition') {
    if (!destinations(e.status, chapter.role).includes(c.to)) throw new EditorialError('TRANSITION_NOT_ALLOWED');
    if (['Écrit', 'À analyser par l’éditeur', 'Corrigé'].includes(c.to) && !chapter.content.trim()) throw new EditorialError('EMPTY_CHAPTER');
    if ((c.to === 'En cours' && e.status !== 'À écrire') || c.to === 'Correction demandée') {
      if (!c.reason) throw new EditorialError('REASON_REQUIRED', 422);
    }
    if (c.to === 'Corrigé' && (!c.reason || !e.threads.every(t => t.state === 'Traité' || t.signals.some(s => s.revision === chapter.revision) || t.replies.some(r => r.role === 'author' && r.revision === chapter.revision))))
      throw new EditorialError('TREATMENT_REQUIRED');
    if (c.to === 'Correction demandée' && !e.threads.some(t => (t.created.actorId === actorId && t.created.revision === chapter.revision) || t.replies.some(r => r.actorId === actorId && r.role === 'editor' && r.revision === chapter.revision)))
      throw new EditorialError('PUBLISHED_FEEDBACK_REQUIRED');
    if (c.to === 'Validé' || c.to === 'Prêt pour publication') {
      if (e.submittedRevision !== chapter.revision || (c.to === 'Prêt pour publication' && (!e.validation || e.validation.obsolete || e.validation.revision !== chapter.revision)))
        throw new EditorialError('STALE_SUBMISSION');
      if (e.threads.some(t => t.state !== 'Traité')) throw new EditorialError('REVIEW_THREADS_PENDING');
      if (e.threads.some(t => t.anchor.state !== 'current' || t.anchor.revision !== chapter.revision)) throw new EditorialError('REVIEW_ANCHOR_PENDING');
    }
    if (c.to === 'À analyser par l’éditeur') e.submittedRevision = chapter.revision;
    if (c.to === 'Validé') e.validation = { ...stamp, obsolete: false };
    if (c.to === 'En cours' || c.to === 'Correction demandée') { invalidate(); e.submittedRevision = null; }
    e.status = c.to; e.stateVersion++;
  } else {
    if (c.action === 'create-thread') {
      checkAnchor(c.anchor);
      e.threads.push({ id: c.mutationId, version: 0, kind: c.kind, text: c.text, created: stamp, state: 'Ouvert',
        anchor: { ...c.anchor, revision: chapter.revision, state: 'current' }, replies: [], signals: [], closures: [] });
      publicChange();
    } else {
      const t = e.threads.find(t => t.id === c.threadId);
      if (!t) throw new EditorialError('NOT_FOUND', 404);
      if (t.version !== c.expectedThreadVersion) throw new EditorialError('REVISION_CONFLICT', 412);
      if (c.action === 'close' || c.action === 'verify-anchor') requireEditor();
      if (c.action === 'signal-treated') requireAuthor();
      if (c.action === 'reply') {
        if (t.state === 'Traité') throw new EditorialError('THREAD_CLOSED');
        t.replies.push({ ...stamp, text: c.text, role: chapter.role });
        if (chapter.role === 'author') t.state = 'Répondu';
      } else if (c.action === 'signal-treated') {
        if (t.state === 'Traité') throw new EditorialError('THREAD_CLOSED');
        t.signals.push({ ...stamp, threadVersion: t.version });
      } else if (c.action === 'close') {
        if (t.state === 'Traité') throw new EditorialError('THREAD_CLOSED');
        t.state = 'Traité'; t.closures.push({ ...stamp, reason: c.reason });
      } else if (c.action === 'reopen') {
        if (t.state !== 'Traité') throw new EditorialError('THREAD_NOT_CLOSED');
        t.state = 'Ouvert'; publicChange();
      } else if (c.action === 'verify-anchor') {
        if (c.anchor) { checkAnchor(c.anchor); t.anchor = { ...t.anchor, ...c.anchor }; }
        // A motivated resolution may explicitly acknowledge a deleted passage; quote is retained.
        t.anchor.revision = chapter.revision; t.anchor.state = 'current';
        t.anchor.verification = { ...stamp, reason: c.reason };
      }
      t.version++;
    }
    e.reviewVersion++;
  }
  return e;
}
