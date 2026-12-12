import {expect,it} from 'vitest';
import {applyReview,freshReview,states,type State,type Review} from '../src/domain/editorial';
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
