'use client';
import {Button} from '@/components/ui/button';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { z } from 'zod';
import ChapterReview from './chapter-review';
import ChapterEditor from './chapter-editor';
import ChapterPlan from './chapter-plan';
import ChapterOrder from './chapter-order';
import WritingProgress from './writing-progress';
const plan = z.object({ title: z.string(), objective: z.string(), ideas: z.string(), targetWords: z.string() });
const recovery = z.object({ plan, expectedRevision: z.number().int().nonnegative().nullable(), mutationId: z.string().uuid().nullable() }).refine(v => !v.mutationId || v.expectedRevision !== null);
type Draft = z.infer<typeof recovery>;
type Chapter = { chapterId: string; title: string; objective: string; ideas: string[]; targetWords: number | null };
const empty = { title: '', objective: '', ideas: '', targetWords: '' };
export default function Chapters({ userId, spaceId, active = true, onProgress }: { userId: string; spaceId: string; active?: boolean; onProgress?: () => void }) {
  const key = `atelier.chapter-create.${userId}.${spaceId}`;
  const url = `/api/v1/projects/${spaceId}/chapters`;
  const [draft, setDraft] = useState<Draft>({ plan: empty, expectedRevision: null, mutationId: null });
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [selected,setSelected]=useState<string|null>(null);
  const [creating,setCreating]=useState(false);
  const [reviewing,setReviewing]=useState(false);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const titleField = useRef<HTMLInputElement>(null);
  const [titleError,setTitleError]=useState('');
  const [created,setCreated]=useState<string|null>(null);
  const [progressVersion,setProgressVersion]=useState(0);
  useEffect(()=>{if(creating)titleField.current?.focus();},[creating]);
  function returnToWriting(){setReviewing(false);requestAnimationFrame(()=>document.querySelector<HTMLTextAreaElement>(`textarea[data-editor-chapter="${selected}"]`)?.focus({preventScroll:true}));}
  async function saved(){setProgressVersion(v=>v+1);await refresh();}
  useEffect(() => {
    try { const saved = sessionStorage.getItem(key); if (saved) { setDraft(recovery.parse(JSON.parse(saved))); setOpen(true); setMessage('Plan récupéré. Actualisez la liste ou reprenez la création.'); } }
    catch { setOpen(true); setMessage('Copie de reprise illisible ou stockage indisponible.'); }
  }, [key]);
  async function refresh() {
    if (lock.current) return;
    lock.current = true; setBusy(true); setOpen(true);
    try {
      const response = await fetch(url, { cache: 'no-store' }); if (!response.ok) throw new Error();
      const result = await response.json(); setChapters(result.chapters);setSelected(old=>old??result.chapters[0]?.chapterId??null);
      setDraft(old => {
        if (old.mutationId) return old;
        const next = { ...old, expectedRevision: result.bookRevision };
        try { sessionStorage.setItem(key, JSON.stringify(next)); } catch { /* Saving will require storage before sending. */ }
        return next;
      });
      setMessage('');return true;
    } catch { setMessage('Liste indisponible. Réessayez dans Gérer les chapitres.');return false; }
    finally { lock.current = false; setBusy(false); }
  }
  useEffect(() => { void refresh(); }, [url]);
  function edit(name: keyof typeof empty, value: string) {
    const next = { ...draft, plan: { ...draft.plan, [name]: value } }; setDraft(next);
    try { sessionStorage.setItem(key, JSON.stringify(next)); setMessage('Plan local, non enregistré.'); }
    catch { setMessage('Copie locale indisponible. Copiez votre plan avant de quitter.'); }
  }
  async function create(event: FormEvent) {
    event.preventDefault(); if (lock.current || draft.expectedRevision === null) return;
    if (!draft.mutationId && !draft.plan.title.trim()) {setTitleError('Saisissez un titre.');titleField.current?.focus();return;}
    const target = draft.plan.targetWords === '' ? null : Number(draft.plan.targetWords);
    if (target !== null && (!Number.isSafeInteger(target) || target < 0 || target > 10000000)) { setMessage('Volume cible invalide. Saisie conservée.'); return; }
    lock.current = true; setBusy(true);
    const next = { ...draft, mutationId: draft.mutationId ?? crypto.randomUUID() };
    try {
      sessionStorage.setItem(key, JSON.stringify(next)); setDraft(next);
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mutationId: next.mutationId, expectedRevision: next.expectedRevision, title: next.plan.title, objective: next.plan.objective, ideas: next.plan.ideas === '' ? [] : next.plan.ideas.split('\n'), targetWords: target }) });
      if (!response.ok) {
        if ([400, 409, 412, 413].includes(response.status)) {
          const rejected = { ...next, expectedRevision: null, mutationId: null }; sessionStorage.setItem(key, JSON.stringify(rejected)); setDraft(rejected);
          setMessage('Création refusée ou projet modifié. Plan conservé ; actualisez la liste avant de réessayer.');
        } else setMessage('Création impossible pour le moment. Votre saisie est conservée. Confirmation indisponible : reprenez la même demande après vérification de votre session.');
        return;
      }
      sessionStorage.removeItem(key); setDraft({ plan: empty, expectedRevision: null, mutationId: null });
      const receipt=await response.json();setCreated(receipt.chapterId);setSelected(receipt.chapterId);setCreating(false);setReviewing(false);lock.current=false;const refreshed=await refresh();setMessage(refreshed?'Chapitre créé. Vous pouvez commencer à écrire.':'Chapitre enregistré. Lecture indisponible : réessayez dans Gérer les chapitres.');
    } catch { setMessage('Création non confirmée. Reprenez la même demande.'); }
    finally { lock.current = false; setBusy(false); }
  }
  if (!open) return <Button variant="outline" type="button" onClick={refresh}>Mes chapitres</Button>;
  return <section aria-label="Mes chapitres">
    <p hidden={creating||!!draft.mutationId} role="status">{message}</p>
    {chapters.length>0&&<div className="chapter-picker"><label>Chapitre<select aria-label="Chapitre" value={selected??''} onChange={event=>{setSelected(event.target.value);setReviewing(false);setMessage('');}}>{chapters.map((c,i)=><option key={c.chapterId} value={c.chapterId}>{i+1}. {c.title||'Sans titre'}</option>)}</select></label><details><summary>Gérer</summary><Button variant="outline" onClick={()=>setCreating(true)}>+ Ajouter un chapitre</Button><Button variant="outline" disabled={busy} onClick={refresh}>Actualiser les chapitres</Button><ChapterOrder userId={userId} spaceId={spaceId} onSaved={refresh}/></details></div>}
    {!chapters.length&&!creating&&!draft.mutationId&&<Button onClick={()=>setCreating(true)}>Créer mon premier chapitre</Button>}
    <div>
    <ol>{chapters.map(chapter => <li className="writing-layout" hidden={selected!==chapter.chapterId} key={chapter.chapterId}>
      <div className="chapter-heading"><h4 className="chapter-title">{chapter.title||'Chapitre sans titre'}</h4><div className="action-row chapter-modes" aria-label="Mode du chapitre"><Button hidden={!reviewing} variant="outline" onClick={returnToWriting}>{reviewing?'Revenir à l’écriture':'Écrire'}</Button><Button hidden={reviewing} variant="outline" onClick={()=>setReviewing(true)}>Voir la version enregistrée</Button></div></div>
      <WritingProgress spaceId={spaceId} active={active&&selected===chapter.chapterId} version={progressVersion} onProgress={onProgress}/>
      <div className="chapter-manuscript" hidden={reviewing}><ChapterEditor userId={userId} spaceId={spaceId} chapterId={chapter.chapterId} title={chapter.title} onSaved={saved} focusOnLoad={created===chapter.chapterId} active={active&&selected===chapter.chapterId}/></div>
      <details><summary>Plan et objectif du chapitre</summary><p>Objectif : {chapter.objective || 'Non renseigné'}</p><ul>{chapter.ideas.map((idea, i) => <li key={i}>{idea}</li>)}</ul>
      <p>Volume cible : {chapter.targetWords ?? 'Non défini'}</p>
      <ChapterPlan userId={userId} spaceId={spaceId} chapterId={chapter.chapterId} onSaved={refresh} />
      </details><div hidden={!reviewing}><p>Version enregistrée. Vos modifications non enregistrées sont conservées dans l’écriture.</p><ChapterReview userId={userId} spaceId={spaceId} chapterId={chapter.chapterId} active={reviewing&&selected===chapter.chapterId} onUpdated={saved}/></div>
    </li>)}</ol></div>
    <form hidden={!creating&&!draft.mutationId} onSubmit={create} aria-label="Créer un chapitre"><h4>Ajouter un chapitre</h4><p role="status">{message}</p>
      <p>Le déplacement des chapitres conserve leur texte.</p>
      <fieldset disabled={busy || !!draft.mutationId}><legend>Plan du chapitre</legend>
        <label>Titre du chapitre<input ref={titleField} aria-invalid={!!titleError} aria-describedby={titleError?`chapter-title-error-${spaceId}`:undefined} value={draft.plan.title} onChange={e => {setTitleError('');edit('title', e.target.value);}} /></label>
        {titleError&&<p id={`chapter-title-error-${spaceId}`} role="alert">{titleError}</p>}
        <label>Objectif du chapitre<textarea value={draft.plan.objective} onChange={e => edit('objective', e.target.value)} /></label>
        <label>Idées, une par ligne<textarea value={draft.plan.ideas} onChange={e => edit('ideas', e.target.value)} /></label>
        <label>Volume cible en mots<input type="number" min="0" step="1" value={draft.plan.targetWords} onChange={e => edit('targetWords', e.target.value)} /></label>
      </fieldset>
      {!draft.mutationId && <Button variant="outline" type="button" disabled={busy} onClick={refresh}>Recharger la version du livre</Button>}
      {!draft.mutationId&&<Button variant="ghost" type="button" onClick={()=>setCreating(false)}>Fermer le formulaire</Button>}
      <Button variant="outline" type="submit" disabled={busy || draft.expectedRevision === null}>{busy?'Création en cours…':draft.mutationId ? 'Reprendre le chapitre' : 'Créer le chapitre'}</Button>
    </form>
  </section>;
}
