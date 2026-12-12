'use client';
import {Button} from '@/components/ui/button';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { z } from 'zod';
const fields = z.object({ title: z.string(), objective: z.string(), ideas: z.string(), targetWords: z.string() });
const schema = z.object({ fields, revision: z.number().int().nonnegative().nullable(), mutationId: z.string().uuid().nullable() }).refine(d => !d.mutationId || d.revision !== null);
type Draft = z.infer<typeof schema>;
const empty: Draft = { fields: { title: '', objective: '', ideas: '', targetWords: '' }, revision: null, mutationId: null };
export default function ChapterPlan({ userId, spaceId, chapterId }: { userId: string; spaceId: string; chapterId: string }) {
  const key = `atelier.chapter-plan.${userId}.${spaceId}.${chapterId}`;
  const base = `/api/v1/projects/${spaceId}/chapters`;
  const [draft, setDraft] = useState<Draft>(empty);
  const [server, setServer] = useState<Draft | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const lock = useRef(false);
  function keep(next: Draft) { sessionStorage.setItem(key, JSON.stringify(next)); setDraft(next); }
  useEffect(() => {
    try { const saved = sessionStorage.getItem(key); if (saved) { setDraft(schema.parse(JSON.parse(saved))); setOpen(true); setMessage('Plan local récupéré.'); } }
    catch { setMessage('Copie locale indisponible.'); }
  }, [key]);
  async function load(compare = false) {
    if (lock.current || draft.mutationId) return;
    lock.current = true; setBusy(true); setOpen(true);
    try {
      const response = await fetch(base, { cache: 'no-store' }); if (!response.ok) throw new Error();
      const data = await response.json();
      const p = data.chapters.find((c: { chapterId: string }) => c.chapterId === chapterId);
      if (!p) throw new Error();
      const next = { fields: { title: p.title, objective: p.objective, ideas: p.ideas.join('\n'), targetWords: p.targetWords === null ? '' : String(p.targetWords) }, revision: data.bookRevision, mutationId: null };
      if (compare) { setServer(next); setMessage('Comparez les deux plans avant de choisir.'); }
      else { keep(next); setMessage('Plan chargé.'); }
    } catch { setMessage('Chargement impossible. Votre saisie est conservée.'); }
    finally { lock.current = false; setBusy(false); }
  }
  function edit(name: keyof Draft['fields'], value: string) {
    const next = { ...draft, fields: { ...draft.fields, [name]: value } }; setDraft(next);
    try { sessionStorage.setItem(key, JSON.stringify(next)); setMessage('Plan local, non enregistré.'); }
    catch { setMessage('Copie locale indisponible. Copiez votre saisie avant de quitter.'); }
  }
  async function save(e: FormEvent) {
    e.preventDefault(); if (lock.current || draft.revision === null) return;
    const targetWords = draft.fields.targetWords === '' ? null : Number(draft.fields.targetWords);
    if (targetWords !== null && (!Number.isSafeInteger(targetWords) || targetWords < 0 || targetWords > 10000000)) { setMessage('Volume invalide. Saisie conservée.'); return; }
    lock.current = true; setBusy(true);
    const next = { ...draft, mutationId: draft.mutationId ?? crypto.randomUUID() };
    try {
      keep(next);
      const response = await fetch(base + '/' + chapterId + '/plan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mutationId: next.mutationId, expectedRevision: next.revision, ...next.fields, ideas: next.fields.ideas === '' ? [] : next.fields.ideas.split('\n'), targetWords }) });
      if (!response.ok) {
        if ([400, 409, 412, 413].includes(response.status)) { keep({ ...next, revision: null, mutationId: null }); setServer(null); setMessage('Plan refusé ou version périmée. Saisie conservée ; comparez le plan serveur.'); }
        else setMessage('Enregistrement non confirmé. Reprenez la même demande.');
        return;
      }
      const result = await response.json(); keep({ ...next, revision: result.bookRevision, mutationId: null }); setServer(null);
      setMessage('Plan enregistré. Actualisez les chapitres pour afficher son nouveau titre.');
    } catch { setMessage('Enregistrement non confirmé. Reprenez la même demande.'); }
    finally { lock.current = false; setBusy(false); }
  }
  function choose(local: boolean) {
    if (!server) return;
    try { keep(local ? { ...draft, revision: server.revision, mutationId: null } : server); setServer(null); setMessage(local ? 'Plan local conservé ; enregistrez pour confirmer.' : 'Version serveur reprise.'); }
    catch { setMessage('Stockage indisponible ; saisie conservée.'); }
  }
  if (!open) return <Button variant="outline" type="button" onClick={() => load()}>Modifier le plan</Button>;
  return <form aria-label="Modifier le plan" onSubmit={save}>
    <h4>Modifier le plan</h4><p role="status">{message}</p>
    <fieldset disabled={busy || !!draft.mutationId}><legend>Plan du chapitre</legend>
      <label>Titre du chapitre<input data-plan-title={chapterId} value={draft.fields.title} onChange={e => edit('title', e.target.value)} /></label>
      <label>Objectif du chapitre<textarea value={draft.fields.objective} onChange={e => edit('objective', e.target.value)} /></label>
      <label>Idées, une par ligne<textarea value={draft.fields.ideas} onChange={e => edit('ideas', e.target.value)} /></label>
      <label>Volume cible en mots<input type="number" min="0" step="1" value={draft.fields.targetWords} onChange={e => edit('targetWords', e.target.value)} /></label>
    </fieldset>
    <Button variant="outline" type="submit" disabled={busy || draft.revision === null}>{draft.mutationId ? 'Reprendre le plan' : 'Enregistrer le plan'}</Button>
    <Button variant="outline" type="button" disabled={busy || !!draft.mutationId} onClick={() => load(true)}>Comparer le plan serveur</Button>
    {server && <section aria-label="Plan serveur"><h5>Plan serveur</h5><p>{server.fields.title}</p><p>{server.fields.objective}</p><pre>{server.fields.ideas}</pre><p>Volume cible : {server.fields.targetWords || 'Non défini'}</p>
      <Button variant="outline" type="button" disabled={busy} onClick={() => choose(true)}>Conserver mon plan sur cette version</Button>
      <Button variant="outline" type="button" disabled={busy} onClick={() => choose(false)}>Reprendre le plan serveur</Button>
    </section>}
  </form>;
}
