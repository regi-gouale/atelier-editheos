import {expect,it} from 'vitest';
import {applyReview,anchorStatus,freshReview,states,type State,type Review} from '../src/domain/editorial';
const base=()=>({mutationId:crypto.randomUUID(),expectedRevision:1,expectedVersion:0});
const allowedAuthor:Partial<Record<State,State[]>>={'À écrire':['En cours'],'En cours':['Écrit'],'Écrit':['À relire par l’auteur','En cours'],'À relire par l’auteur':['À analyser par l’éditeur','En cours'],'Correction demandée':['Corrigé'],'Corrigé':['À analyser par l’éditeur','En cours'],'À analyser par l’éditeur':['En cours'],'Validé':['En cours'],'Prêt pour publication':['En cours']};
const allowedEditor:Partial<Record<State,State[]>>={'À analyser par l’éditeur':['Correction demandée','Validé'],'Validé':['Prêt pour publication','Correction demandée'],'Prêt pour publication':['Correction demandée']};
it('accepts only the closed v0.8 transition matrix for both roles',()=>{
 for(const role of ['author','editor'] as const)for(const from of states)for(const to of states){
  const d:Review={...freshReview(true),state:from,submittedRevision:1,validatedRevision:1};
  const action=()=>applyReview(d,{...base(),action:'transition',to,reason:'Motif'},role,role,'Texte',1,'2026-12-12T00:00:00Z');
  if((role==='author'?allowedAuthor:allowedEditor)[from]?.includes(to))expect(action().state).toBe(to);else expect(action).toThrow('TRANSITION_NOT_ALLOWED');
 }
});
it('rejects invented anchors, whitespace reasons and validation of obsolete submissions',()=>{
 expect(()=>applyReview(freshReview(true),{...base(),action:'thread',kind:'Question',start:0,end:4,quote:'Faux',text:'Question'},'a','author','Texte',1,'now')).toThrow('ANCHOR_INVALID');
 expect(()=>applyReview({...freshReview(true),state:'À analyser par l’éditeur',submittedRevision:0},{...base(),action:'transition',to:'Validé',reason:''},'e','editor','Texte',1,'now')).toThrow('REVISION_CONFLICT');
 expect(()=>applyReview({...freshReview(true),state:'Corrigé'},{...base(),action:'transition',to:'En cours',reason:'   '},'a','author','Texte',1,'now')).toThrow('REASON_REQUIRED');
});
it('keeps Unicode anchors explicit, preserves legacy offsets and requires exact reanchoring',()=>{
 let d=applyReview(freshReview(true),{...base(),action:'thread',kind:'Question',anchorUnit:'codepoint',start:2,end:3,quote:'🌍',text:'Question'},'e','editor','A 🌍 fin',1,'now');
 const t=d.threads[0];expect(t.anchorUnit).toBe('codepoint');expect(anchorStatus(t,'X',2)).toContain('Orphelin');expect(anchorStatus(t,'A 🌍 fin',2)).toContain('à vérifier');
 const verify={...base(),action:'verify',threadId:t.id,expectedThreadVersion:0,text:'Passage déplacé',anchor:{start:0,end:1,quote:'🌍'}};
 expect(()=>applyReview(d,verify,'e','editor','X 🌍',2,'now')).toThrow('ANCHOR_INVALID');
 d=applyReview(d,verify,'e','editor','🌍 déplacé',2,'now');expect(d.threads[0]).toMatchObject({start:0,end:1,anchorRevision:2,anchorVerifiedRevision:2});
 expect(d.history.at(-1)).toMatchObject({reason:'Passage déplacé',anchor:{quote:'🌍'}});
 const legacy=applyReview(freshReview(true),{...base(),action:'thread',kind:'Question',start:2,end:4,quote:'🌍',text:'Ancien client'},'a','author','A 🌍 fin',1,'now');
 expect(legacy.threads[0].quote).toBe('🌍');
});
it('requires current author treatment per open thread; editor replies do not mark it answered',()=>{
 let d=applyReview({...freshReview(true),state:'Correction demandée'},{...base(),action:'thread',kind:'Question',start:0,end:5,quote:'Texte',text:'Demande'},'e','editor','Texte',1,'now');
 const reply=(actor:string,role:'author'|'editor',revision:number)=>{d=applyReview(d,{...base(),action:'reply',threadId:d.threads[0].id,expectedThreadVersion:d.threads[0].version,text:'Réponse'},actor,role,'Texte',revision,'now');};
 const corrected=()=>applyReview(d,{...base(),action:'transition',to:'Corrigé',reason:'Traité'},'a','author','Texte',2,'now');
 reply('e','editor',2);expect(d.threads[0].status).toBe('Ouvert');expect(corrected).toThrow('TREATMENT_RESPONSE_REQUIRED');
 reply('a','author',1);expect(corrected).toThrow('TREATMENT_RESPONSE_REQUIRED');
 reply('a','author',2);expect(corrected().state).toBe('Corrigé');
});
it('new discussions and reopenings invalidate both validated states for either actor and retain history',()=>{
 for(const state of ['Validé','Prêt pour publication'] as const)for(const role of ['author','editor'] as const){
 const current={...freshReview(true),state,validatedRevision:1,submittedRevision:1,history:[{action:'transition',to:'Validé',revision:1}]};
 const d=applyReview(current,{...base(),action:'thread',kind:'Question',start:0,end:5,quote:'Texte',text:'Nouvelle demande'},role,role,'Texte',1,'now');
 expect(d.state).toBe('Correction demandée');expect(d.validatedRevision).toBeNull();expect(d.history[0]).toEqual(current.history[0]);
 d.state=state;d.validatedRevision=1;d.threads[0].status='Traité';
 const reopened=applyReview(d,{...base(),action:'reopen',threadId:d.threads[0].id,expectedThreadVersion:0,text:'Reprendre'},role,role,'Texte',1,'now');expect(reopened.state).toBe('Correction demandée');expect(reopened.validatedRevision).toBeNull();
 }
});
