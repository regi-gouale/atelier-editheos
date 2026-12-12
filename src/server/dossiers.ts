import { z } from 'zod';
import { applicationSchema, emptyApplication, applicationFields } from '../domain/application';
import { ManuscriptError, countWords, type ManuscriptDatabase } from './manuscript';
import { ProjectStore } from './projects';
import { ChapterStore } from './chapters';
const base = z.object({ mutationId: z.string().uuid(), expectedRevision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER-1) });
export class DossierError extends ManuscriptError {
  constructor(public fields: string[]) { super('DOSSIER_INCOMPLETE',422); }
}
export class DossierStore {
  constructor(private db: ManuscriptDatabase) {}
  async read(spaceId: string, actorId: string) {
    const row = await this.db.prepare(`SELECT b.revision AS bookRevision,d.draft,
     (SELECT json_group_array(json(result)) FROM dossier_mutations m WHERE m.space_id=s.id AND m.kind IN ('submit','plan')) AS history
     FROM spaces s JOIN books b ON b.space_id=s.id LEFT JOIN project_dossiers d ON d.space_id=s.id
     WHERE s.id=? AND s.owner_id=?`).bind(spaceId,actorId).first<{bookRevision:number;draft:string|null;history:string}>();
    if (!row) throw new ManuscriptError('NOT_FOUND',404);
    return {bookRevision:row.bookRevision,draft: row.draft ? JSON.parse(row.draft) : emptyApplication,history:JSON.parse(row.history)};
  }
  async mutate(spaceId: string, actorId: string, kind: 'draft'|'submit'|'plan', raw: unknown) {
    const schema = kind==='draft' ? base.extend({answers:applicationSchema}).strict() : kind==='plan' ? base.extend({chapterCount:z.number().int().positive().max(10000)}).strict() : base.strict();
    const parsed=schema.safeParse(raw); if(!parsed.success) throw new ManuscriptError('INVALID_COMMAND',400);
    const c=parsed.data; const fingerprint=JSON.stringify([kind,c]);
    const replay = async () => {
      const old=await this.db.prepare(`SELECT m.fingerprint,m.result FROM dossier_mutations m JOIN spaces s ON s.id=m.space_id
      WHERE s.id=? AND s.owner_id=? AND m.actor_id=? AND m.mutation_id=?`).bind(spaceId,actorId,actorId,c.mutationId).first<{fingerprint:string;result:string}>();
    if(old) { if(old.fingerprint!==fingerprint) throw new ManuscriptError('MUTATION_CONFLICT',409); return JSON.parse(old.result); }
      return null;
    };
    const prior=await replay(); if(prior) return prior;
    const project=await new ProjectStore(this.db).read(spaceId,actorId);
    if(project.bookRevision!==c.expectedRevision) { const receipt=await replay(); if(receipt) return receipt; throw new ManuscriptError('REVISION_CONFLICT',412); }
    let payload: unknown;
    if(kind==='draft') payload=(c as z.infer<typeof base> & {answers:unknown}).answers;
    else if(kind==='submit') {
      const dossier=await this.read(spaceId,actorId);
      if(dossier.bookRevision!==c.expectedRevision) { const receipt=await replay(); if(receipt) return receipt; throw new ManuscriptError('REVISION_CONFLICT',412); }
      const fields=Object.keys(applicationFields).filter(k=>!dossier.draft[k]?.trim());
      if(!project.profile.subject.trim() || countWords(project.profile.subject)>2000) fields.push('subject');
      if(!project.profile.targetReader.trim() || countWords(project.profile.targetReader)>1000) fields.push('targetReader');
      if(project.profile.genreCode==='Autre, à préciser'&&!project.profile.genrePrecision.trim()) fields.push('genrePrecision');
      if(fields.length) throw new DossierError(fields);
      payload={formVersion:'g03-e09-v1',answers:dossier.draft,project,reader:project.profile.targetReader};
    } else {
      const list=await new ChapterStore(this.db).list(spaceId,actorId);
      if(list.bookRevision!==c.expectedRevision) { const receipt=await replay(); if(receipt) return receipt; throw new ManuscriptError('REVISION_CONFLICT',412); }
      const chapterCount=(c as z.infer<typeof base> & {chapterCount:number}).chapterCount;
      const fields:string[]=[];
      if(chapterCount!==list.chapters.length) fields.push('chapterCount');
      for(const ch of list.chapters) if(!ch.title.trim() || !ch.objective.trim() || ch.ideas.length<2 || ch.ideas.length>3 || ch.ideas.some((v:string)=>!v.trim()) || !ch.targetWords) fields.push(ch.chapterId);
      if(fields.length) throw new DossierError(fields);
      payload={chapterCount,chapters:list.chapters,bookTargetWords:project.profile.targetWords,
       totalTargetWords:list.chapters.reduce((sum:number,ch:{targetWords:number})=>sum+ch.targetWords,0)};
    }
    try { await this.db.batch([this.db.prepare(`INSERT INTO dossier_mutations(space_id,actor_id,mutation_id,fingerprint,expected_revision,kind,payload) VALUES(?,?,?,?,?,?,?)`).bind(spaceId,actorId,c.mutationId,fingerprint,c.expectedRevision,kind,JSON.stringify(payload))]); }
    catch(e) {const message=e instanceof Error?e.message:''; for(const [code,status] of Object.entries({NOT_FOUND:404,MUTATION_CONFLICT:409,REVISION_CONFLICT:412})) if(message.includes(code)) throw new ManuscriptError(code,status); throw e;}
    const receipt=await this.db.prepare(`SELECT m.result FROM dossier_mutations m JOIN spaces s ON s.id=m.space_id WHERE s.id=? AND s.owner_id=? AND m.actor_id=? AND m.mutation_id=?`).bind(spaceId,actorId,actorId,c.mutationId).first<{result:string}>();
    if(!receipt) throw new ManuscriptError('NOT_FOUND',404); return JSON.parse(receipt.result);
  }
}
