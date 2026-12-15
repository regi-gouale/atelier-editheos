'use client';
import {Button} from '@/components/ui/button';

import { useEffect, useRef, useState } from 'react';
import { applicationFields, emptyApplication, type Application } from '../../src/domain/application';
type Command = { kind: 'draft'|'submit'|'plan'; body: { mutationId: string; expectedRevision: number; answers?: Application; chapterCount?: number } };
type Entry = { mutationId: string; kind: string; bookRevision: number; committedAt: string; snapshot: { answers?: Application; reader?: string; project?: {profile:{subject:string}}; chapterCount?:number; totalTargetWords?:number; bookTargetWords?:number|null; chapters?: {chapterId:string;title:string;objective:string;targetWords:number}[] } };
export default function ProjectDossier({ userId, spaceId, active=false }: { userId: string; spaceId: string; active?: boolean }) {
  const key=`atelier.dossier.${userId}.${spaceId}`, url=`/api/v1/projects/${spaceId}/dossier`;
  const [answers,setAnswers]=useState<Application>(emptyApplication),[revision,setRevision]=useState<number|null>(null);
  const [pending,setPending]=useState<Command|null>(null),[history,setHistory]=useState<Entry[]>([]);
  const [reader,setReader]=useState(''),[subject,setSubject]=useState(''),[message,setMessage]=useState('');
  const [count,setCount]=useState(''),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[dirty,setDirty]=useState(false);
  const lock=useRef(false);
  const [ready,setReady]=useState(false),[loaded,setLoaded]=useState(false);
  const [comparison,setComparison]=useState<{draft:Application;bookRevision:number}|null>(null);
  useEffect(()=>{try{const saved=sessionStorage.getItem(key);if(saved){const v=JSON.parse(saved);setAnswers(v.answers);setPending(v.pending??null);setRevision(v.revision??null);setDirty(v.dirty??true);setOpen(true);setMessage('Réponses locales récupérées. Chargez le dossier pour comparer ou reprenez la demande.');}}catch{setMessage('Copie de reprise illisible.');}finally{setReady(true);}},[key]);
  useEffect(()=>{if(active&&ready)void load();},[active,ready]);
  function persist(a:Application,p:Command|null,r:number|null,isDirty=dirty){sessionStorage.setItem(key,JSON.stringify({answers:a,pending:p,revision:r,dirty:isDirty}));}
  async function load() {
    if(lock.current)return;lock.current=true;setBusy(true);setOpen(true);
    try{const [r,p]=await Promise.all([fetch(url,{cache:'no-store'}),fetch(`/api/v1/projects/${spaceId}`,{cache:'no-store'})]);if(!r.ok||!p.ok)throw new Error();const d=await r.json(),project=await p.json();setLoaded(true);setHistory(d.history);setReader(project.profile.targetReader);setSubject(project.profile.subject);
      if(!pending){if(!dirty){setRevision(d.bookRevision);}if(!dirty){setAnswers(d.draft);persist(d.draft,null,d.bookRevision);}else {setComparison(d);setRevision(null);persist(answers,null,null);}}
      setMessage(dirty?'Dossier serveur chargé. Réponses locales conservées ; comparez avant de les enregistrer.':'Dossier chargé.');
    }catch{setMessage('Dossier indisponible. Réponses locales conservées.');}finally{lock.current=false;setBusy(false);}
  }
  function edit(field:keyof Application,value:string){const a={...answers,[field]:value};setAnswers(a);setDirty(true);try{persist(a,pending,revision,true);setMessage('Réponses locales, non enregistrées.');}catch{setMessage('Stockage local indisponible. Téléchargez vos réponses avant de quitter.');}}
  async function send(kind:Command['kind'],navigate=false){
    if(lock.current||(!pending&&revision===null))return;lock.current=true;setBusy(true);
    const c=pending??{kind,body:{mutationId:crypto.randomUUID(),expectedRevision:revision!,...(kind==='draft'?{answers}:kind==='plan'?{chapterCount:Number(count)}:{})}};
    try{persist(answers,c,revision);setPending(c);const r=await fetch(url+'/'+c.kind,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(c.body)});
      if(!r.ok){const e=await r.json();if([400,409,412,413,422].includes(r.status)){setPending(null);persist(answers,null,null);setRevision(null);setMessage(r.status===422?'Dossier incomplet : '+e.fields.map((f:string)=>applicationFields[f as keyof Application]??({subject:'Sujet',targetReader:'Lecteur cible',chapterCount:'Nombre de chapitres',genrePrecision:'Précision du genre'} as Record<string,string>)[f]??'Plan d’un chapitre').join(', ')+'. Réponses conservées.': 'Demande refusée ou version périmée. Chargez le dossier avant de réessayer.');}else setMessage('Enregistrement non confirmé. Reprenez la même demande.');return;}
      const d=await r.json();setPending(null);setRevision(d.bookRevision);persist(answers,null,d.bookRevision,c.kind==='draft'?false:dirty);
      if(c.kind==='draft')setDirty(false);else setHistory(old=>[...old.filter(x=>x.mutationId!==d.mutationId),d]);
      setMessage(c.kind==='draft'?'Brouillon enregistré.':c.kind==='submit'?'Candidature soumise. L’instantané est conservé.':'Plan confirmé. Cette confirmation de structure ne vaut pas validation éditoriale.');
      if(navigate)document.getElementById(`mon-livre-${spaceId}`)?.scrollIntoView({behavior:'smooth'});
    }catch{setMessage('Enregistrement non confirmé. Reprenez la même demande.');}finally{lock.current=false;setBusy(false);}
  }
  function download(){const blob=new Blob([JSON.stringify({answers,reader,subject,revision,pending,history},null,2)],{type:'application/json'});const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='candidature-copie-locale.json';a.click();URL.revokeObjectURL(u);}
  const navigation=<Button variant="outline" type="button" disabled={busy||!!pending||revision===null} onClick={()=>send('draft',true)}>Continuer vers Fiche du livre</Button>;
  if(!open)return <Button variant="outline" type="button" onClick={load}>Ma candidature et mon plan</Button>;
  return <section aria-label="Dossier du livre"><p role="status">{message}</p><Button variant="outline" type="button" disabled={busy||!!pending} onClick={load}>Charger le dossier</Button>
    {comparison&&<aside aria-label="Comparer la candidature"><h4>Réponses enregistrées sur le serveur</h4>{Object.entries(applicationFields).map(([field,label])=><p key={field}>{label} : {comparison.draft[field as keyof Application]||'Non renseigné'}</p>)}<Button variant="outline" type="button" disabled={busy||!!pending} onClick={()=>{setRevision(comparison.bookRevision);persist(answers,null,comparison.bookRevision);setComparison(null);setMessage('Votre saisie conservée est prête à être enregistrée sur la version comparée.');}}>Conserver mes réponses sur cette version</Button></aside>}
    <h3>Candidature à un accompagnement éditorial</h3>
    <p>Présentez votre projet à l’équipe éditoriale afin qu’elle puisse mieux le comprendre et vous proposer un accompagnement personnalisé et de qualité.</p>
    <p>Tous les champs doivent être renseignés : veillez à répondre à chaque question avant de soumettre votre candidature.</p>
    <p>Vous pouvez enregistrer vos réponses à tout moment, puis revenir les compléter ultérieurement si nécessaire.</p>
    {navigation}<p>Sujet : {loaded?(subject||'À compléter dans Fiche du livre'):'Non chargé'}</p><p>Lecteur cible : {loaded?(reader||'À compléter dans Fiche du livre'):'Non chargé'}</p>
    <fieldset disabled={busy||!!pending}><legend>Réponses de candidature</legend>{Object.entries(applicationFields).map(([field,label])=><label key={field} htmlFor={`${spaceId}-${field}`}>{label}<textarea id={`${spaceId}-${field}`} aria-label={label} value={answers[field as keyof Application]} onChange={e=>edit(field as keyof Application,e.target.value)}/></label>)}</fieldset>
    <Button variant="outline" type="button" disabled={busy||!!pending||revision===null} onClick={()=>send('draft')}>Enregistrer le brouillon de candidature</Button>
    <Button variant="outline" type="button" disabled={busy||!!pending||revision===null||dirty} onClick={()=>send('submit')}>Soumettre ma candidature</Button>
    <p>Enregistrez puis soumettez explicitement. Les limites sujet 2 000 mots et lecteur 1 000 mots sont contrôlées à la soumission.</p>
    {navigation}<Button variant="outline" type="button" onClick={download}>Télécharger mes réponses</Button>
    {pending&&<Button variant="outline" type="button" disabled={busy} onClick={()=>send(pending.kind)}>Reprendre la demande du dossier</Button>}
    <h3>Confirmer la structure du plan</h3><p>Chaque chapitre doit avoir un titre, un objectif, deux ou trois idées et un volume positif. Aucun texte n’est supprimé.</p>
    <label>Nombre de chapitres souhaité<input type="number" min="1" step="1" value={count} disabled={busy||!!pending} onChange={e=>setCount(e.target.value)}/></label>
    <Button variant="outline" type="button" disabled={busy||!!pending||revision===null||!count} onClick={()=>send('plan')}>Confirmer le plan</Button>
    <h4>Instantanés conservés</h4>{history.map(h=><details key={h.mutationId}><summary>{h.kind==='submit'?'Candidature soumise':'Plan confirmé'} — {h.committedAt} — révision {h.bookRevision}{h.kind==='plan'&&h.bookRevision!==revision?' (livre modifié depuis)':''}</summary><p>Lecteur examiné : {h.snapshot.reader||'Sans objet'}</p><p>Sujet : {h.snapshot.project?.profile.subject||'Sans objet'}</p>{h.snapshot.answers&&Object.entries(applicationFields).map(([field,label])=><p key={field}>{label} : {h.snapshot.answers![field as keyof Application]}</p>)}{h.snapshot.chapters&&<><p>{h.snapshot.chapterCount} chapitres ; somme des objectifs : {h.snapshot.totalTargetWords} mots ; objectif du livre : {h.snapshot.bookTargetWords??'non défini'}. Aucun ajustement automatique.</p><ol>{h.snapshot.chapters.map(ch=><li key={ch.chapterId}>{ch.title} — {ch.objective} — {ch.targetWords} mots</li>)}</ol></>}</details>)}
  </section>;
}
