'use client';
import {Button} from '@/components/ui/button';

import {Choice} from '@/components/choice';
import {displayDate} from '@/lib/dates';
import {explainError} from './errors';
import {useEffect,useRef,useState} from 'react';
import {anchorStatus,type Review,type State} from '../../src/domain/editorial';
import {RichRenderer} from './rich-renderer';
import type {RichDocument} from '../../src/domain/rich-document';
type Snapshot={richDocument?:RichDocument|null;content:string;title:string;revision:number;version:number;role:'author'|'editor';document:Review};
type Command=Record<string,unknown>;
const authorNext:Partial<Record<State,State[]>>={'À écrire':['En cours'],'En cours':['Écrit'],'Écrit':['À relire par l’auteur','En cours'],'À relire par l’auteur':['À analyser par l’éditeur','En cours'],'Correction demandée':['Corrigé'],'Corrigé':['À analyser par l’éditeur','En cours'],'À analyser par l’éditeur':['En cours'],'Validé':['En cours'],'Prêt pour publication':['En cours']};
const editorNext:Partial<Record<State,State[]>>={'À analyser par l’éditeur':['Correction demandée','Validé'],'Validé':['Prêt pour publication','Correction demandée'],'Prêt pour publication':['Correction demandée']};
export default function ChapterReview({userId,spaceId,chapterId,onUpdated,active=false}:{userId:string;spaceId:string;chapterId:string;onUpdated?:()=>Promise<void>;active?:boolean}){
 const key=`atelier.review.${userId}.${spaceId}.${chapterId}`,url=`/api/v1/projects/${spaceId}/chapters/${chapterId}/review`;
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null),[pending,setPending]=useState<Command|null>(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[reason,setReason]=useState(''),[kind,setKind]=useState('Question'),[comment,setComment]=useState(''),[replies,setReplies]=useState<Record<string,string>>({});
 const [selection,setSelection]=useState<{start:number;end:number;quote:string}|null>(null);const lock=useRef(false);
 const retainSelection=(el:HTMLTextAreaElement)=>{if(el.selectionEnd>el.selectionStart)setSelection({start:Array.from(el.value.slice(0,el.selectionStart)).length,end:Array.from(el.value.slice(0,el.selectionEnd)).length,quote:el.value.slice(el.selectionStart,el.selectionEnd)});};
 useEffect(()=>{try{const p=sessionStorage.getItem(key);if(p)setPending(JSON.parse(p));}catch{setMessage('Copie de reprise illisible.');}},[key]);
 async function load(){if(lock.current)return;lock.current=true;setBusy(true);try{const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw new Error();setSnapshot(await r.json());setSelection(null);setMessage('Revue chargée.');}catch{setMessage('Revue indisponible. Vérifiez votre session et votre affectation.');}finally{lock.current=false;setBusy(false);}}
 useEffect(()=>{if(active)void load();},[active]);
 async function send(action:Command){if(lock.current||(!snapshot&&!pending))return;
  if(!pending&&action.action==='transition'&&action.to==='À analyser par l’éditeur'){
   const editor=document.querySelector<HTMLElement>(`[data-editor-chapter="${chapterId}"]`);
   const title=document.querySelector<HTMLInputElement>(`input[data-plan-title="${chapterId}"]`);
   try{const planRaw=sessionStorage.getItem(`atelier.chapter-plan.${userId}.${spaceId}.${chapterId}`);const plan=planRaw?JSON.parse(planRaw):null;if((plan&&(plan.mutationId||plan.revision===null||plan.fields.title!==snapshot!.title))||localStorage.getItem(`atelier.chapter.${userId}.${spaceId}.${chapterId}`)||sessionStorage.getItem(`atelier.chapter.${userId}.${spaceId}.${chapterId}`)||(editor&&(editor.dataset.pending==='true'))||(title&&title.value!==snapshot!.title)){setMessage('Enregistrez le texte et le titre, résolvez les conflits puis rechargez la revue avant de soumettre.');return;}}catch{setMessage('Impossible de vérifier les saisies locales. Enregistrez puis rechargez la page avant de soumettre.');return;}
  }
  lock.current=true;setBusy(true);const c=pending??{mutationId:crypto.randomUUID(),expectedRevision:snapshot!.revision,expectedVersion:snapshot!.version,...action};
  try{sessionStorage.setItem(key,JSON.stringify(c));setPending(c);const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(c)});if(!r.ok){const e=await r.json();if([400,403,404,409,412,422].includes(r.status)){sessionStorage.removeItem(key);setPending(null);setMessage(`Action refusée : ${explainError(e.error)} Texte et réponses conservés.`);}else setMessage('Action non confirmée. Reprenez la même demande.');return;}sessionStorage.removeItem(key);setPending(null);if(c.action==='transition')setReason('');else if(c.action==='thread')setComment('');else if(typeof c.threadId==='string')setReplies(old=>({...old,[c.threadId as string]:''}));const fresh=await fetch(url,{cache:'no-store'});if(!fresh.ok)throw new Error();setSnapshot(await fresh.json());setSelection(null);setMessage('Action enregistrée.');await onUpdated?.();}
  catch{setMessage('Action non confirmée ou actualisation indisponible. Reprenez la demande ou rechargez la revue.');}finally{lock.current=false;setBusy(false);}
 }
 return <section aria-label={`Revue du chapitre ${chapterId}`}><Button variant="outline" type="button" disabled={busy||!!pending} onClick={load}>Ouvrir ou actualiser la revue</Button><p role="status">{message}</p>
 {pending&&<Button variant="outline" type="button" disabled={busy} onClick={()=>send({})}>Reprendre l’action éditoriale</Button>}
 {snapshot&&<><h4>{snapshot.document.state}</h4><p>Texte enregistré — version {snapshot.revision}. {snapshot.document.validatedRevision===snapshot.revision?'Validation éditoriale courante.':snapshot.document.validatedRevision!==null?'Validation ancienne, nouvelle revue nécessaire.':''}</p>
 <RichRenderer document={snapshot.richDocument} content={snapshot.content}/><p>Pour ancrer un commentaire, sélectionnez dans le texte canonique ci-dessous. Les positions ignorent la mise en forme.</p>
 <label>Texte examiné — sélectionnez un passage<textarea aria-label="Texte examiné — sélectionnez un passage" key={`${snapshot.revision}:${snapshot.version}`} readOnly rows={8} defaultValue={snapshot.content} onSelect={e=>retainSelection(e.currentTarget)} onMouseUp={e=>retainSelection(e.currentTarget)} onKeyUp={e=>retainSelection(e.currentTarget)} onBlur={e=>retainSelection(e.currentTarget)}/></label>
 <label>Motif du changement de statut<textarea value={reason} disabled={busy||!!pending} onChange={e=>setReason(e.target.value)}/></label>
 <div>{(snapshot.role==='author'?authorNext:editorNext)[snapshot.document.state]?.map(to=><Button variant="outline" type="button" key={to} disabled={busy||!!pending} onClick={()=>send({action:'transition',to,reason})}>{to==='En cours'&&snapshot.document.state!=='À écrire'?'Retirer ou rouvrir vers En cours':to==='À analyser par l’éditeur'?'Soumettre à l’éditeur':`Passer à « ${to} »`}</Button>)}</div>
 <p>« Prêt pour publication » ne publie rien et ne valide pas le BAT. Les commentaires ci-dessous sont publics pour l’auteur et l’éditeur affecté.</p>
 <label>Type de commentaire<Choice label="Type de commentaire" value={kind} onChange={setKind} disabled={busy||!!pending} options={['Question','Reformulation proposée','Développement','Répétition','Illustration']}/></label>
 <label>Nouveau commentaire sur le passage sélectionné<textarea value={comment} disabled={busy||!!pending} onChange={e=>setComment(e.target.value)}/></label><p>Passage sélectionné : {selection?.quote||'Aucun'}</p><Button variant="outline" type="button" disabled={busy||!!pending||!selection?.quote||!comment.trim()} onClick={()=>send({action:'thread',anchorUnit:'codepoint',kind,...selection,text:comment})}>Ajouter un commentaire ancré</Button>
 {snapshot.document.threads.map(t=><article key={t.id}><h5>{t.kind} — {t.status==='Traité'?'Traité par l’éditeur':t.status}</h5><blockquote>{t.quote}</blockquote><p>{anchorStatus(t,snapshot.content,snapshot.revision)}</p>
 {t.messages.map((m,i)=><p key={i}>{m.text} — {displayDate(m.at,true)}</p>)}{t.signals.map((s,i)=><p key={i}>Signalé comme traité — à examiner ({s.revision===snapshot.revision?'version courante':'ancienne version'}, {displayDate(s.at,true)})</p>)}
 <label>Réponse à ce fil<textarea aria-label={`Réponse au fil : ${t.quote}`} value={replies[t.id]??''} disabled={busy||!!pending} onChange={e=>setReplies(old=>({...old,[t.id]:e.target.value}))}/></label>
 {(t.status==='Traité'?['reopen']:snapshot.role==='author'?['reply','signal']:['reply','close']).concat(snapshot.role==='editor'?['verify']:[]).map(action=><Button variant="outline" type="button" key={action} disabled={busy||!!pending||(action==='reply'&&!replies[t.id]?.trim())} onClick={()=>send({action,threadId:t.id,expectedThreadVersion:t.version,text:replies[t.id]??''})}>{{reply:'Répondre au fil',signal:'Signaler comme traité',close:'Clôturer le fil',reopen:'Rouvrir le fil',verify:'Confirmer l’examen de l’ancre'}[action]}</Button>)}
 {snapshot.role==='editor'&&<Button variant="outline" type="button" disabled={busy||!!pending||!selection} onClick={()=>send({action:'verify',threadId:t.id,expectedThreadVersion:t.version,text:replies[t.id]??'',anchor:selection})}>Réancrer sur la sélection</Button>}
 </article>)}
 <details><summary>Historique éditorial</summary><ol>{snapshot.document.history.map((h,i)=><li key={i} style={{overflowWrap:'anywhere'}}>
 <span>{typeof h.at==='string'&&h.at ? displayDate(h.at,true) : 'Date non renseignée'}</span> — <span>{typeof h.actor==='string'&&h.actor ? `${h.actor===userId?'Vous — ':''}Compte ${h.actor}` : 'Acteur non renseigné'}</span> — <span>{typeof h.revision==='number' ? `Révision du texte ${h.revision}` : 'Révision non renseignée'}</span> — {String(h.from??'')} {h.to?`→ ${h.to}`:({text_changed:'Texte modifié',title_changed:'Titre modifié',revision_changed:'Nouvelle révision à texte identique',thread:'Commentaire ajouté',reply:'Réponse ajoutée',signal:'Traitement signalé',close:'Fil clôturé',reopen:'Fil rouvert',verify:'Ancre examinée'} as Record<string,string>)[String(h.action)]??'Action éditoriale'} {String(h.reason??'')}
 </li>)}</ol><p>Les comptes sont identifiés par leur identifiant stable. Les métadonnées absentes des anciens événements ne sont pas reconstituées.</p></details></>}
 </section>;
}
