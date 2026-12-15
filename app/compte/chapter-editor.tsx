'use client';
import {Button} from '@/components/ui/button';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { z } from 'zod';
const recoverySchema = z.object({ content: z.string(), revision: z.number().int().nonnegative().nullable(), mutationId: z.string().uuid().nullable() }).strict().refine(v => !v.mutationId || v.revision !== null);
type Draft = z.infer<typeof recoverySchema>;
export default function ChapterEditor({ userId, spaceId, chapterId, title, active = false, onSaved }: { userId: string; spaceId: string; chapterId: string; title: string; active?: boolean; onSaved?: () => void }) {
  const key = `atelier.chapter.${userId}.${spaceId}.${chapterId}`;
  const url = `/api/v1/projects/${spaceId}/chapters/${chapterId}`;
  const [draft, setDraft] = useState<Draft>({ content: '', revision: null, mutationId: null });
  const [current, setCurrent] = useState<{ content: string; revision: number } | null>(null);
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const lock = useRef(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key) ?? sessionStorage.getItem(key);
      if (saved) { setDraft(recoverySchema.parse(JSON.parse(saved))); setOpen(true); setDirty(true); localStorage.setItem(key, saved); sessionStorage.removeItem(key); setMessage('Brouillon retrouvé sur cet appareil. Enregistrez-le pour le synchroniser.'); }
    } catch { setOpen(true); setMessage('Copie de reprise illisible ou stockage indisponible.'); }
  }, [key]);
  useEffect(() => {
    if (!dirty) return;
    const protect = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', protect);
    return () => window.removeEventListener('beforeunload', protect);
  }, [dirty]);
  useEffect(()=>{if(active&&!open){try{if(!localStorage.getItem(key)&&!sessionStorage.getItem(key))void load();}catch{setMessage('Stockage indisponible. Exportez votre texte avant de quitter.');}}},[active,key]);
  function remember(next: Draft) { setDraft(next); setDirty(true); localStorage.setItem(key, JSON.stringify(next)); }
  async function load(compare = false) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setOpen(true);
    try {
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) throw new Error();
      const value = z.object({ content: z.string(), revision: z.number().int().nonnegative() }).parse(await response.json());
      if (compare) { setCurrent(value); setMessage('Comparez les deux textes avant de choisir.'); }
      else { setDraft({ ...value, mutationId: null }); setMessage('Texte chargé depuis le serveur.'); }
    } catch { setMessage('Texte indisponible. Vérifiez votre session et réessayez.'); }
    finally { lock.current = false; setBusy(false); }
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (lock.current || draft.revision === null) return;
    lock.current = true; setBusy(true); setCurrent(null);
    const next = { ...draft, mutationId: draft.mutationId ?? crypto.randomUUID() };
    try {
      remember(next);
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mutationId: next.mutationId, expectedRevision: next.revision, content: next.content }) });
      if (!response.ok) {
        if ([400, 409, 412, 413, 422].includes(response.status)) {
          remember({ ...next, revision: null, mutationId: null });
          setMessage(response.status === 422 ? 'Quota du manuscrit dépassé. Le texte intégral est conservé sur cet appareil. Exportez-le ou comparez avant de le réduire.' : 'Enregistrement refusé ou version périmée. Votre texte est conservé. Comparez la version serveur.');
        } else setMessage(response.status === 401 ? 'Session expirée. Reconnectez-vous pour reprendre.' : 'Enregistrement non confirmé. Reprenez la même demande.');
        return;
      }
      const receipt = await response.json();
      if (localStorage.getItem(key) === JSON.stringify(next)) localStorage.removeItem(key);
      sessionStorage.removeItem(key); setDirty(false);
      setDraft({ content: next.content, revision: receipt.revision, mutationId: null });
      setMessage('Texte enregistré sur le serveur.');
      onSaved?.();
    } catch { setMessage('Enregistrement non confirmé. Reprenez la même demande ; votre texte est conservé.'); }
    finally { lock.current = false; setBusy(false); }
  }
  function choose(server: boolean) {
    if (!current) return;
    try { remember({ content: server ? current.content : draft.content, revision: current.revision, mutationId: null }); setCurrent(null); setMessage('Choix local conservé. Enregistrez pour confirmer.'); }
    catch { setMessage('Stockage indisponible. Exportez votre texte.'); }
  }
  function download() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([draft.content], { type: 'text/plain;charset=utf-8' }));
    link.download = 'chapitre-brouillon.txt'; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  if (!open) return <Button variant="outline" type="button" onClick={() => load()}>Écrire : {title || 'Chapitre sans titre'}</Button>;
  return <form onSubmit={save} aria-label={`Texte : ${title || 'Chapitre sans titre'}`}>
    <h4>{title || 'Chapitre sans titre'}</h4>
    <label>Texte du chapitre<textarea data-editor-chapter={chapterId} data-pending={!!draft.mutationId} rows={12} value={draft.content} disabled={busy || !!draft.mutationId} onChange={event => {
      const next = { ...draft, content: event.target.value }; setDraft(next); setDirty(true);
      try { remember(next); setMessage('Modifications locales, non enregistrées sur le serveur.'); }
      catch { setMessage('Copie locale indisponible. Exportez votre texte avant de quitter.'); }
    }} /></label>
    <div className="save-bar"><p>Enregistrez pour retrouver ce texte en ligne.</p><p>{draft.content.match(/\S+/gu)?.length ?? 0} mots dans ce texte. Le quota découverte de 2 000 mots est partagé entre les chapitres.</p>
    <p role="status">{message}</p>
    <div className="action-row"><Button disabled={busy || draft.revision === null} type="submit">{draft.mutationId ? 'Reprendre la sauvegarde' : 'Enregistrer le texte'}</Button>
    <Button variant="outline" type="button" onClick={download}>Exporter le texte</Button>
    {!draft.mutationId && <Button variant="outline" type="button" disabled={busy} onClick={() => load(true)}>Comparer le texte serveur</Button>}
    </div></div>{current && <div><h5>Texte serveur à comparer</h5><p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{current.content || 'Texte vide'}</p>
      <Button variant="outline" type="button" onClick={() => choose(false)}>Conserver mon texte sur cette version</Button>
      <Button variant="outline" type="button" onClick={() => choose(true)}>Utiliser le texte serveur</Button></div>}
  </form>;
}
