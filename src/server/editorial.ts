import {parseRichDocument} from '../domain/rich-document';
import { applyReview, freshReview, reviewCommand, ReviewRuleError, type Review } from '../domain/editorial';
import { ManuscriptError, type ManuscriptDatabase } from './manuscript';
export class EditorialStore {
 constructor(private db:ManuscriptDatabase){}
 async read(spaceId:string,chapterId:string,actorId:string){
  const row=await this.db.prepare(`SELECT c.content,c.rich_document AS richDocument,(SELECT title FROM chapter_plans p WHERE p.space_id=c.space_id AND p.chapter_id=c.id) AS title,c.revision,COALESCE(r.version,0) AS version,r.document,
   CASE WHEN s.owner_id=? THEN 'author' ELSE 'editor' END AS role
   FROM chapters c JOIN spaces s ON s.id=c.space_id LEFT JOIN chapter_reviews r ON r.space_id=c.space_id AND r.chapter_id=c.id
   WHERE c.space_id=? AND c.id=? AND (s.owner_id=? OR EXISTS(SELECT 1 FROM editorial_assignments a WHERE a.space_id=s.id AND a.editor_id=? AND a.can_decide=1))`)
   .bind(actorId,spaceId,chapterId,actorId,actorId).first<{title:string;content:string;richDocument:string|null;revision:number;version:number;document:string|null;role:'author'|'editor'}>();
  if(!row)throw new ManuscriptError('NOT_FOUND',404);
  return {...row,richDocument:row.richDocument?parseRichDocument(JSON.parse(row.richDocument)):null,document:row.document?JSON.parse(row.document) as Review:freshReview(!!row.content.trim())};
 }
 async mutate(spaceId:string,chapterId:string,actorId:string,raw:unknown){
  const parsed=reviewCommand.safeParse(raw);if(!parsed.success)throw new ManuscriptError('INVALID_COMMAND',400);const c=parsed.data;
  const fingerprint=JSON.stringify([chapterId,c]);
  const replay=async()=>{
   const row=await this.db.prepare(`SELECT m.fingerprint,m.result FROM editorial_mutations m JOIN spaces s ON s.id=m.space_id
    WHERE m.space_id=? AND m.chapter_id=? AND m.actor_id=? AND m.mutation_id=? AND
    ((m.required_role='author' AND s.owner_id=?) OR (m.required_role='editor' AND EXISTS(SELECT 1 FROM editorial_assignments a WHERE a.space_id=s.id AND a.editor_id=? AND a.can_decide=1)))`)
    .bind(spaceId,chapterId,actorId,c.mutationId,actorId,actorId).first<{fingerprint:string;result:string}>();
   if(!row)return null;if(row.fingerprint!==fingerprint)throw new ManuscriptError('MUTATION_CONFLICT',409);return JSON.parse(row.result);
  };
  const prior=await replay();if(prior)return prior;
  const current=await this.read(spaceId,chapterId,actorId);
  if(current.revision!==c.expectedRevision||current.version!==c.expectedVersion){const r=await replay();if(r)return r;throw new ManuscriptError('REVISION_CONFLICT',412);}
  let document:Review;
  try{document=applyReview(current.document,c,actorId,current.role,current.content,current.revision,new Date().toISOString());}
  catch(e){if(e instanceof ReviewRuleError)throw new ManuscriptError(e.code,e.status);throw e;}
  try{await this.db.batch([this.db.prepare(`INSERT INTO editorial_mutations(space_id,chapter_id,actor_id,mutation_id,fingerprint,expected_revision,expected_version,required_role,document) VALUES(?,?,?,?,?,?,?,?,?)`)
   .bind(spaceId,chapterId,actorId,c.mutationId,fingerprint,c.expectedRevision,c.expectedVersion,current.role,JSON.stringify(document))]);}
  catch(e){const message=e instanceof Error?e.message:'';for(const [code,status] of Object.entries({NOT_FOUND:404,MUTATION_CONFLICT:409,REVISION_CONFLICT:412}))if(message.includes(code))throw new ManuscriptError(code,status);throw e;}
  const receipt=await replay();if(!receipt)throw new ManuscriptError('NOT_FOUND',404);return receipt;
 }
 async assignments(actorId:string){
  const row=await this.db.prepare(`SELECT json_group_array(json_object('spaceId',spaceId,'title',title,'author',author,'lastSession',lastSession,'activeChapter',activeChapter,'pendingThreads',pendingThreads,'chapters',json(chapters))) AS projects FROM (
   SELECT s.id AS spaceId,b.title,u.name AS author,
    (SELECT MAX("createdAt") FROM session WHERE "userId"=s.owner_id) AS lastSession,
    (SELECT chapter_id FROM manuscript_events WHERE space_id=s.id AND qualifies_activity=1 ORDER BY committed_at DESC LIMIT 1) AS activeChapter,
    (SELECT COUNT(*) FROM chapter_reviews r,json_each(r.document,'$.threads') t WHERE r.space_id=s.id AND json_extract(t.value,'$.status')<>'Traité') AS pendingThreads,
    (SELECT json_group_array(json_object('id',c.id,'title',COALESCE(p.title,''),'wordCount',c.word_count,'state',COALESCE(json_extract(r.document,'$.state'),CASE WHEN c.content='' THEN 'À écrire' ELSE 'En cours' END)))
     FROM chapters c LEFT JOIN chapter_plans p ON p.space_id=c.space_id AND p.chapter_id=c.id LEFT JOIN chapter_reviews r ON r.space_id=c.space_id AND r.chapter_id=c.id WHERE c.space_id=s.id) AS chapters
   FROM editorial_assignments a JOIN spaces s ON s.id=a.space_id JOIN books b ON b.space_id=s.id LEFT JOIN user u ON u.id=s.owner_id
   WHERE a.editor_id=? AND a.can_decide=1)`)
   .bind(actorId).first<{projects:string}>();return {projects:JSON.parse(row?.projects??'[]')};
 }
}
