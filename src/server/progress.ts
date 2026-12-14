import {z} from 'zod';
import {dailyGoal,localDateAt} from '../domain/progress';
import {ManuscriptError,type ManuscriptDatabase} from './manuscript';
const date=z.string().refine(v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v);
const command=z.object({mutationId:z.string().uuid(),expectedRevision:z.number().int().nonnegative(),startDate:date,endDate:date,weekdays:z.array(z.number().int().min(0).max(6)).max(7),wordsPerPage:z.number().int().min(100).max(1000),frontPages:z.number().int().min(0).max(100)}).strict().refine(c=>c.endDate>=c.startDate&&Date.parse(c.endDate)-Date.parse(c.startDate)<=3660*86400000&&new Set(c.weekdays).size===c.weekdays.length);
type Calendar={effectiveDate:string;settings:{startDate:string;endDate:string;weekdays:number[];targetWords:number;baselineWords:number;wordsPerPage:number;frontPages:number}};
type Event={before:number;after:number;qualifies:number;at:string;timeZone:string};
const dates=(from:string,to:string)=>{const a:string[]=[];for(let t=Date.parse(from);t<=Date.parse(to);t+=86400000)a.push(new Date(t).toISOString().slice(0,10));return a;};
export class ProgressStore {
 constructor(private db:ManuscriptDatabase){}
 async raw(spaceId:string,actorId:string){
  const row=await this.db.prepare(`SELECT b.revision AS bookRevision,s.time_zone AS timeZone,p.profile,
   (SELECT MIN(e.committed_at) FROM manuscript_events e JOIN chapter_revisions cr ON cr.space_id=e.space_id AND cr.actor_id=e.actor_id AND cr.mutation_id=e.mutation_id WHERE e.space_id=s.id AND e.actor_id=s.owner_id AND e.qualifies_activity=1 AND e.after_words>0 AND cr.origin='writing') AS firstTextAt,
   (SELECT MIN(json_extract(h.value,'$.at')) FROM editorial_mutations em,json_each(em.document,'$.history') h WHERE em.space_id=s.id AND em.actor_id=s.owner_id AND em.required_role='author' AND json_extract(h.value,'$.actor')=s.owner_id AND json_extract(h.value,'$.action')='transition' AND json_extract(h.value,'$.from')='En cours' AND json_extract(h.value,'$.to')='Écrit' AND EXISTS(SELECT 1 FROM chapter_revisions cr WHERE cr.space_id=s.id AND cr.chapter_id=em.chapter_id AND cr.revision=json_extract(h.value,'$.revision') AND cr.word_count>0)) AS firstChapterAt,
   (SELECT json_group_array(json_object('id',c.id,'title',COALESCE(cp.title,''),'words',c.word_count,'target',cp.target_words,'state',COALESCE(json_extract(r.document,'$.state'),'À écrire'))) FROM chapters c LEFT JOIN chapter_plans cp ON cp.space_id=c.space_id AND cp.chapter_id=c.id LEFT JOIN chapter_reviews r ON r.space_id=c.space_id AND r.chapter_id=c.id WHERE c.space_id=s.id) AS chapters,
   (SELECT json_group_array(json_object('before',before_words,'after',after_words,'qualifies',qualifies_activity,'at',committed_at,'timeZone',time_zone)) FROM manuscript_events WHERE space_id=s.id) AS events,
   (SELECT json_group_array(json_object('effectiveDate',effective_date,'settings',json(settings))) FROM (SELECT * FROM writing_calendars WHERE space_id=s.id ORDER BY expected_revision)) AS calendars
   FROM spaces s JOIN books b ON b.space_id=s.id LEFT JOIN project_profiles p ON p.space_id=s.id
   WHERE s.id=? AND (s.owner_id=? OR EXISTS(SELECT 1 FROM editorial_assignments a WHERE a.space_id=s.id AND a.editor_id=? AND a.can_decide=1))`)
   .bind(spaceId,actorId,actorId).first<{bookRevision:number;timeZone:string;firstTextAt:string|null;firstChapterAt:string|null;profile:string|null;chapters:string;events:string;calendars:string}>();
  if(!row)throw new ManuscriptError('NOT_FOUND',404);
  return {...row,profile:JSON.parse(row.profile??'{}'),chapters:JSON.parse(row.chapters) as {id:string;title:string;words:number;target:number|null;state:string}[],events:JSON.parse(row.events) as Event[],calendars:JSON.parse(row.calendars) as Calendar[]};
 }
 async read(spaceId:string,actorId:string,now=new Date()){
  const d=await this.raw(spaceId,actorId),today=localDateAt(now,d.timeZone),words=d.chapters.reduce((n,c)=>n+c.words,0);
  const tagged=d.events.map(e=>({...e,date:localDateAt(new Date(e.at),e.timeZone)}));const activity=tagged.filter(e=>e.qualifies===1);
  const active=d.calendars.filter(c=>c.effectiveDate<=today).at(-1)?.settings;
  const baseline=d.calendars[0]?.settings;
  const remaining=active?dates(today>active.startDate?today:active.startDate,active.endDate).filter(v=>active.weekdays.includes(new Date(v).getUTCDay())).length:0;
  const writtenToday=activity.filter(e=>e.date===today).reduce((n,e)=>n+e.after-e.before,0);
  const startWords=words-tagged.filter(e=>e.date===today).reduce((n,e)=>n+e.after-e.before,0);
  const target=d.profile.targetWords??0;
  const remainingGoal=active?dailyGoal(active.targetWords,words,remaining):null;
  const dayGoal=active?dailyGoal(active.targetWords,startWords,remaining):null;
  const plannedToday=!!active&&today>=active.startDate&&today<=active.endDate&&active.weekdays.includes(new Date(today).getUTCDay());
  let baselineExpected:number|null=null;
  if(baseline){const all=dates(baseline.startDate,baseline.endDate).filter(v=>baseline.weekdays.includes(new Date(v).getUTCDay()));const elapsed=all.filter(v=>v<today).length;baselineExpected=all.length?baseline.baselineWords+Math.ceil(Math.max(0,baseline.targetWords-baseline.baselineWords)*elapsed/all.length):null;}
  const lastWritten=activity.map(e=>e.date).sort().at(-1)??null;
  const weekStart=new Date(today);weekStart.setUTCDate(weekStart.getUTCDate()-((weekStart.getUTCDay()+6)%7));const monday=weekStart.toISOString().slice(0,10);
  return {milestones:{firstTextAt:d.firstTextAt,firstChapterAt:d.firstChapterAt},bookRevision:d.bookRevision,timeZone:d.timeZone,today,words,targetWords:target,percent:target>0?100*words/target:null,
   writtenDays:new Set(activity.map(e=>e.date)).size,weekWrittenDays:new Set(activity.filter(e=>e.date>=monday&&e.date<=today).map(e=>e.date)).size,
   writtenToday,lastWritten,daysWithoutWriting:lastWritten?Math.round((Date.parse(today)-Date.parse(lastWritten))/86400000):null,
   remainingScheduledDays:remaining,remainingGoal,dayGoal,plannedToday,baselineExpected,baselineDifference:baselineExpected===null?null:words-baselineExpected,
   calendar:active??null,pendingCalendar:d.calendars.filter(c=>c.effectiveDate>today).at(-1)??null,
   estimatedPages:active?Math.ceil(words/active.wordsPerPage)+active.frontPages:null,format:d.profile.format??'',
   chapters:d.chapters.map(c=>({...c,percent:c.target&&c.target>0?100*c.words/c.target:null})),
   completedChapters:d.chapters.filter(c=>['Écrit','À relire par l’auteur','À analyser par l’éditeur','Corrigé','Validé','Prêt pour publication'].includes(c.state)).length};
 }
 async save(spaceId:string,actorId:string,raw:unknown){
  const parsed=command.safeParse(raw);if(!parsed.success)throw new ManuscriptError('INVALID_COMMAND',400);const c=parsed.data,fingerprint=JSON.stringify(c);
  const replay=async()=>{const r=await this.db.prepare(`SELECT m.fingerprint,m.result FROM writing_calendars m JOIN spaces s ON s.id=m.space_id WHERE s.id=? AND s.owner_id=? AND m.actor_id=? AND m.mutation_id=?`).bind(spaceId,actorId,actorId,c.mutationId).first<{fingerprint:string;result:string}>();if(!r)return null;if(r.fingerprint!==fingerprint)throw new ManuscriptError('MUTATION_CONFLICT',409);return JSON.parse(r.result);};
  const prior=await replay();if(prior)return prior;
  const d=await this.raw(spaceId,actorId);if(d.bookRevision!==c.expectedRevision){const r=await replay();if(r)return r;throw new ManuscriptError('REVISION_CONFLICT',412);}
  const today=localDateAt(new Date(),d.timeZone);const effectiveDate=d.calendars.length?new Date(Date.parse(today)+86400000).toISOString().slice(0,10):today;
  const settings={startDate:c.startDate,endDate:c.endDate,weekdays:c.weekdays,targetWords:d.profile.targetWords??0,baselineWords:d.chapters.reduce((n,ch)=>n+ch.words,0),wordsPerPage:c.wordsPerPage,frontPages:c.frontPages};
  if(settings.targetWords<=0)throw new ManuscriptError('TARGET_REQUIRED',422);
  try{await this.db.batch([this.db.prepare(`INSERT INTO writing_calendars(space_id,actor_id,mutation_id,fingerprint,expected_revision,effective_date,settings) VALUES(?,?,?,?,?,?,?)`).bind(spaceId,actorId,c.mutationId,fingerprint,c.expectedRevision,effectiveDate,JSON.stringify(settings))]);}
  catch(e){const message=e instanceof Error?e.message:'';for(const [code,status] of Object.entries({NOT_FOUND:404,MUTATION_CONFLICT:409,REVISION_CONFLICT:412}))if(message.includes(code))throw new ManuscriptError(code,status);throw e;}
  const r=await replay();if(!r)throw new ManuscriptError('NOT_FOUND',404);return r;
 }
}
