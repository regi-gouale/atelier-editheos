'use client';
import {Button} from '@/components/ui/button';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { z } from 'zod';
// pendingContent preserves the exact in-flight command while content keeps newer typing.
const recoverySchema = z.object({ content: z.string(), revision: z.number().int().nonnegative().nullable(), mutationId: z.string().uuid().nullable(), pendingContent: z.string().optional() }).strict().refine(v => !v.mutationId || v.revision !== null);
type Draft = z.infer<typeof recoverySchema>;
const localMessage = 'Brouillon sur cet appareil — à enregistrer';
const storageMessage = 'Copie locale indisponible. Gardez cet onglet ouvert.';
export default function ChapterEditor({ userId, spaceId, chapterId, title, active = false, focusOnLoad = false, onSaved }: { userId: string; spaceId: string; chapterId: string; title: string; active?: boolean; focusOnLoad?: boolean; onSaved?: () => void }) {
  const key = `atelier.chapter.${userId}.${spaceId}.${chapterId}`;
  const url = `/api/v1/projects/${spaceId}/chapters/${chapterId}`;
  const [draft, setDraft] = useState<Draft>({ content: '', revision: null, mutationId: null });
  const latest = useRef(draft);
  const changed = useRef(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const [current, setCurrent] = useState<{ content: string; revision: number } | null>(null);
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [local, setLocal] = useState(true);
  const [message, setMessage] = useState('Chargement du texte…');
  const lock = useRef(false);
  function update(next: Draft) { latest.current = next; setDraft(next); }
  function remember(next: Draft) {
    update(next); changed.current=true; setDirty(true);
    // Keep this tab's copy before updating the shared fallback: another tab may write later.
    try { sessionStorage.setItem(key, JSON.stringify(next)); localStorage.setItem(key, JSON.stringify(next)); setLocal(true); return true; }
    catch { setLocal(false); return false; }
  }
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(key) ?? localStorage.getItem(key);
      if (saved) { const restored = recoverySchema.parse(JSON.parse(saved)); setOpen(true); const protectedCopy = remember(restored); setMessage(restored.mutationId ? 'Confirmation de l’enregistrement indisponible. Votre saisie est conservée.' : protectedCopy ? localMessage : storageMessage); }
    } catch { setLocal(false); setMessage(storageMessage); }
  }, [key]);
  useEffect(() => {
    if (!dirty) return;
    const protect = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', protect);
    return () => window.removeEventListener('beforeunload', protect);
  }, [dirty]);
  useEffect(() => { if (active && !open && !latest.current.mutationId && !changed.current) void load(); }, [active, key]);
  useEffect(() => {
    const viewport = window.visualViewport;
    const fit = () => {
      const element = field.current;
      if (!element || !active) return;
      const height = viewport?.height ?? window.innerHeight;
      if(document.activeElement===element && element.getBoundingClientRect().top+94>height)element.closest('.writing-surface')?.scrollIntoView({block:'start'});
      const top = element.getBoundingClientRect().top;
      element.style.height = `${Math.max(94, height - Math.max(0, top) - 16)}px`;
      if(document.activeElement===element && element.selectionStart===element.value.length)element.scrollTop=element.scrollHeight;
    };
    fit(); viewport?.addEventListener('resize', fit); window.addEventListener('resize', fit);
    return () => {viewport?.removeEventListener('resize', fit);window.removeEventListener('resize', fit);};
  }, [active, open, message]);
  async function load(compare = false) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setOpen(true);
    try {
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) throw new Error();
      const value = z.object({ content: z.string(), revision: z.number().int().nonnegative() }).parse(await response.json());
      if (compare) { setCurrent(value); setMessage('Comparez les deux textes avant de choisir.'); }
      else if (!changed.current && !latest.current.mutationId) { update({ ...value, mutationId: null }); setMessage('Enregistré en ligne'); if(focusOnLoad)requestAnimationFrame(()=>field.current?.focus()); }
    } catch { setMessage('Texte indisponible. Vérifiez votre session et réessayez.'); }
    finally { lock.current = false; setBusy(false); }
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (lock.current || latest.current.revision === null) return;
    lock.current = true; setBusy(true); setSaving(true); setCurrent(null);
    const next = { ...latest.current, mutationId: latest.current.mutationId ?? crypto.randomUUID(), pendingContent: latest.current.pendingContent ?? latest.current.content };
    remember(next); setMessage('Enregistrement en cours…');
    try {
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mutationId: next.mutationId, expectedRevision: next.revision, content: next.pendingContent }) });
      if (!response.ok) {
        if ([400, 409, 412, 413, 422].includes(response.status)) {
          remember({ content: latest.current.content, revision: null, mutationId: null });
          setMessage([413,422].includes(response.status) ? 'Le texte dépasse la limite autorisée. Votre saisie est conservée. Copiez le texte ou comparez avant de le réduire.' : 'Enregistrement refusé ou version périmée. Votre texte est conservé. Comparez la version enregistrée.');
        } else setMessage(response.status === 401 ? 'Session expirée. Reconnectez-vous pour reprendre.' : 'Confirmation de l’enregistrement indisponible. Votre saisie est conservée.');
        return;
      }
      const receipt = z.object({revision:z.number().int().nonnegative()}).parse(await response.json());
      const confirmed = { content: latest.current.content, revision: receipt.revision, mutationId: null };
      if (confirmed.content !== next.pendingContent) { setMessage(remember(confirmed) ? localMessage : storageMessage); }
      else {
        update(confirmed); changed.current=false; setDirty(false); setMessage('Enregistré en ligne');
        try { if(localStorage.getItem(key)===JSON.stringify(next))localStorage.removeItem(key); sessionStorage.removeItem(key); } catch { setLocal(false); }
      }
      onSaved?.();
    } catch { setMessage('Confirmation de l’enregistrement indisponible. Votre saisie est conservée.'); }
    finally { lock.current = false; setBusy(false); setSaving(false); }
  }
  function choose(server: boolean) {
    if (!current) return;
    const protectedCopy = remember({ content: server ? current.content : latest.current.content, revision: current.revision, mutationId: null }); setCurrent(null); setMessage(protectedCopy ? localMessage : storageMessage);requestAnimationFrame(()=>field.current?.focus({preventScroll:true}));
  }
  function download() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([latest.current.content], { type: 'text/plain;charset=utf-8' }));
    link.download = 'chapitre-brouillon.txt'; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  if (!open) return <Button variant="outline" type="button" onClick={() => load()}>Écrire : {title || 'Chapitre sans titre'}</Button>;
  return <form className="manuscript" onSubmit={save} aria-label={`Texte : ${title || 'Chapitre sans titre'}`}>
    <div className="writing-surface" hidden={!!current}>
      <div className="save-bar"><p role="status">{message}</p><Button disabled={busy || draft.revision === null} type="submit">{saving ? 'Enregistrement…' : draft.mutationId ? 'Reprendre la sauvegarde' : 'Enregistrer'}</Button></div>
      <label className="manuscript-label"><span className="sr-only">Texte du chapitre</span><textarea ref={field} data-editor-chapter={chapterId} data-pending={!!draft.mutationId} rows={12} onSelect={event=>{const element=event.currentTarget;if(element.selectionStart===0&&element.selectionEnd===0)element.scrollTop=0;}} value={draft.content} readOnly={busy&&!saving} onChange={event => {
        const protectedCopy = remember({ ...latest.current, content: event.target.value });
        if (!latest.current.mutationId) setMessage(protectedCopy ? localMessage : storageMessage);
      }} /></label>
    </div>
    {!local && dirty && message!==storageMessage && <p role="alert">{storageMessage}</p>}
    <details hidden={!!current}><summary>Copies et aide à la sauvegarde</summary><p>Le quota découverte de 2 000 mots est partagé entre les chapitres. Seul le texte confirmé est compté dans la progression.</p><p>Chaque onglet conserve sa saisie au rechargement. Avant de fermer des onglets contenant des textes différents, exportez chaque texte.</p><div className="action-row">
      <Button variant="outline" type="button" onClick={download}>Exporter le texte</Button>
      <Button variant="outline" type="button" onClick={async()=>{try{await navigator.clipboard.writeText(latest.current.content);}catch{setMessage('Copie impossible. Sélectionnez le texte ou exportez-le.');}}}>Copier le texte</Button>
      {!draft.mutationId && <Button variant="outline" type="button" disabled={busy} onClick={() => load(true)}>Comparer la version enregistrée</Button>}
    </div></details>
    {draft.revision===null&&!busy&&!current&&<Button variant="outline" type="button" onClick={()=>load(true)}>Comparer la version enregistrée</Button>}
    {current && <div><h5>Version enregistrée à comparer</h5><p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{current.content || 'Texte vide'}</p><Button variant="outline" type="button" onClick={() => choose(false)}>Conserver mon texte sur cette version</Button><Button variant="outline" type="button" onClick={() => choose(true)}>Utiliser le texte enregistré</Button></div>}
  </form>;
}
