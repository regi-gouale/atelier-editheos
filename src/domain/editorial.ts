import { z } from 'zod';
export const states=['À écrire','En cours','Écrit','À relire par l’auteur','À analyser par l’éditeur','Correction demandée','Corrigé','Validé','Prêt pour publication'] as const;
export type State=typeof states[number];
export type Thread={id:string;kind:string;start:number;end:number;quote:string;anchorRevision:number;anchorVerifiedRevision:number|null;status:'Ouvert'|'Répondu'|'Traité';version:number;messages:{actor:string;text:string;at:string}[];signals:{actor:string;revision:number;at:string}[]};
export type Review={state:State;submittedRevision:number|null;validatedRevision:number|null;threads:Thread[];history:Record<string,unknown>[]};
export const freshReview=(hasText:boolean):Review=>({state:hasText?'En cours':'À écrire',submittedRevision:null,validatedRevision:null,threads:[],history:[]});
const base=z.object({mutationId:z.string().uuid(),expectedRevision:z.number().int().nonnegative(),expectedVersion:z.number().int().nonnegative()});
export const reviewCommand=z.discriminatedUnion('action',[
 base.extend({action:z.literal('transition'),to:z.enum(states),reason:z.string().max(10000)}).strict(),
 base.extend({action:z.literal('thread'),kind:z.enum(['Question','Reformulation proposée','Développement','Répétition','Illustration']),start:z.number().int().nonnegative(),end:z.number().int().positive(),quote:z.string().min(1).max(500000),text:z.string().min(1).max(10000)}).strict(),
 base.extend({action:z.enum(['reply','signal','close','reopen','verify']),threadId:z.string().uuid(),expectedThreadVersion:z.number().int().nonnegative(),text:z.string().max(10000)}).strict(),
]);
export class ReviewRuleError extends Error {constructor(public code:string,public status=409){super(code);}}
export function applyReview(current:Review,raw:unknown,actor:string,role:'author'|'editor',content:string,revision:number,at:string):Review {
 const parsed=reviewCommand.safeParse(raw);if(!parsed.success)throw new ReviewRuleError('INVALID_COMMAND',400);const c=parsed.data;
 const d=structuredClone(current), event:Record<string,unknown>={action:c.action,actor,at,revision};
 const reopen=()=>{if(d.state==='Validé'||d.state==='Prêt pour publication'){d.state='Correction demandée';d.validatedRevision=null;}};
 const pending=()=>{if(d.threads.some(t=>t.status!=='Traité'))throw new ReviewRuleError('REVIEW_THREADS_PENDING');if(d.threads.some(t=>t.anchorVerifiedRevision!==revision))throw new ReviewRuleError('REVIEW_ANCHOR_PENDING');};
 if(c.action==='transition'){
  const authorArcs:Partial<Record<State,State[]>>={'À écrire':['En cours'],'En cours':['Écrit'],'Écrit':['À relire par l’auteur','En cours'],'À relire par l’auteur':['À analyser par l’éditeur','En cours'],'Correction demandée':['Corrigé'],'Corrigé':['À analyser par l’éditeur','En cours'],'À analyser par l’éditeur':['En cours'],'Validé':['En cours'],'Prêt pour publication':['En cours']};
  const editorArcs:Partial<Record<State,State[]>>={'À analyser par l’éditeur':['Correction demandée','Validé'],'Validé':['Prêt pour publication','Correction demandée'],'Prêt pour publication':['Correction demandée']};
  if(!(role==='author'?authorArcs:editorArcs)[d.state]?.includes(c.to))throw new ReviewRuleError('TRANSITION_NOT_ALLOWED');
  if(['Écrit','À analyser par l’éditeur','Corrigé'].includes(c.to)&&!content.trim())throw new ReviewRuleError('TEXT_REQUIRED',422);
  if(c.to==='En cours'&&d.state!=='À écrire'&&!c.reason.trim())throw new ReviewRuleError('REASON_REQUIRED',422);
  if(c.to==='Correction demandée'){
   if(!c.reason.trim())throw new ReviewRuleError('REASON_REQUIRED',422);
   if(d.state==='À analyser par l’éditeur'&&d.submittedRevision!==revision)throw new ReviewRuleError('REVISION_CONFLICT',412);
   // The reason is a published editorial return retained in history.
   d.validatedRevision=null;
  }
  if(c.to==='Corrigé'&&!c.reason.trim())throw new ReviewRuleError('TREATMENT_RESPONSE_REQUIRED',422);
  if(c.to==='À analyser par l’éditeur')d.submittedRevision=revision;
  if(c.to==='En cours'){d.submittedRevision=null;d.validatedRevision=null;}
  if(c.to==='Validé'){if(d.submittedRevision!==revision)throw new ReviewRuleError('REVISION_CONFLICT',412);pending();d.validatedRevision=revision;}
  if(c.to==='Prêt pour publication'){if(d.validatedRevision!==revision)throw new ReviewRuleError('REVISION_CONFLICT',412);pending();}
  event.from=d.state;event.to=c.to;event.reason=c.reason;d.state=c.to;
 }else if(c.action==='thread'){
  if(!c.text.trim()||c.end<=c.start||content.slice(c.start,c.end)!==c.quote)throw new ReviewRuleError('ANCHOR_INVALID',422);
  const id=crypto.randomUUID();d.threads.push({id,kind:c.kind,start:c.start,end:c.end,quote:c.quote,anchorRevision:revision,anchorVerifiedRevision:revision,status:'Ouvert',version:0,messages:[{actor,text:c.text,at}],signals:[]});event.threadId=id;reopen();
 }else{
  const t=d.threads.find(t=>t.id===c.threadId);if(!t)throw new ReviewRuleError('NOT_FOUND',404);
  if(t.version!==c.expectedThreadVersion)throw new ReviewRuleError('REVISION_CONFLICT',412);
  if(['close','verify'].includes(c.action)&&role!=='editor')throw new ReviewRuleError('FORBIDDEN',403);
  if(c.action==='signal'&&role!=='author')throw new ReviewRuleError('FORBIDDEN',403);
  if(c.action==='reply'){if(!c.text.trim()||t.status==='Traité')throw new ReviewRuleError('THREAD_CLOSED_OR_EMPTY',422);t.messages.push({actor,text:c.text,at});t.status='Répondu';}
  if(c.action==='signal'){if(t.status==='Traité')throw new ReviewRuleError('THREAD_ALREADY_CLOSED');t.signals.push({actor,revision,at});}
  if(c.action==='close'){if(!c.text.trim())throw new ReviewRuleError('REASON_REQUIRED',422);t.status='Traité';t.messages.push({actor,text:c.text,at});}
  if(c.action==='reopen'){if(t.status!=='Traité'||!c.text.trim())throw new ReviewRuleError('REASON_REQUIRED',422);t.status='Ouvert';t.messages.push({actor,text:c.text,at});reopen();}
  if(c.action==='verify'){if(!c.text.trim())throw new ReviewRuleError('REASON_REQUIRED',422);t.anchorVerifiedRevision=revision;t.messages.push({actor,text:c.text,at});}
  t.version++;event.threadId=t.id;event.threadVersion=t.version;
 }
 d.history.push(event);return d;
}
