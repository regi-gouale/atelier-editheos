import {Button} from '@/components/ui/button';
import { useEffect, useRef, useState, type FormEvent } from 'react';
type Command = { mutationId: string; expectedRevision: number; title: string };
export default function ProjectTitle({ userId, spaceId, onSaved }: {
  userId: string; spaceId: string; onSaved: () => Promise<void>;
}) {
  const key = `atelier.project-title.${userId}.${spaceId}`;
  const url = `/api/v1/projects/${spaceId}`;
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [revision, setRevision] = useState<number | null>(null);
  const [pending, setPending] = useState<Command | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const lock = useRef(false);
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(key);
      if (!saved) return;
      const c = JSON.parse(saved) as Command;
      if (typeof c.mutationId !== 'string' || typeof c.title !== 'string' || !Number.isSafeInteger(c.expectedRevision)) throw new Error();
      setPending(c); setTitle(c.title); setRevision(c.expectedRevision); setOpen(true);
      setMessage('Une modification attend confirmation. Reprenez la même demande.');
    } catch { setOpen(true); setMessage('Stockage de reprise illisible ou indisponible.'); }
  }, [key]);
  async function load(keepDraft = false) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setOpen(true);
    try {
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) throw new Error();
      const project = await response.json();
      setRevision(project.bookRevision);
      if (!keepDraft) setTitle(project.title);
      setMessage(keepDraft ? `Titre actuel : « ${project.title || 'Livre sans titre'} ». Votre saisie est conservée ; vérifiez-la avant d’enregistrer.` : 'Le titre peut rester vide pour un brouillon.');
    } catch { setMessage('Projet indisponible. Vérifiez votre session puis réessayez.'); }
    finally { lock.current = false; setBusy(false); }
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (lock.current || revision === null) return;
    lock.current = true; setBusy(true);
    const command = pending ?? { mutationId: crypto.randomUUID(), expectedRevision: revision, title };
    try {
      sessionStorage.setItem(key, JSON.stringify(command));
      setPending(command);
      const response = await fetch(`${url}/title`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(command) });
      if (!response.ok) {
        if ([400, 409, 412].includes(response.status)) {
          sessionStorage.removeItem(key); setPending(null); setRevision(null);
          setMessage(response.status === 412 ? 'Le projet a changé. Rechargez sa version avant de confirmer votre titre ; votre saisie est conservée.' : 'Demande refusée. Rechargez la version du projet et vérifiez votre saisie.');
        } else setMessage(response.status === 401 ? 'Session expirée. Reconnectez-vous pour reprendre.' : 'Modification non confirmée. Reprenez la même demande.');
        return;
      }
      sessionStorage.removeItem(key); setPending(null); setRevision(null);
      setMessage('Titre enregistré.');
      try { await onSaved(); } catch { setMessage('Titre enregistré. Actualisez la liste pour le retrouver.'); }
    } catch { setMessage('Modification non confirmée. Reprenez la même demande ; votre saisie est conservée.'); }
    finally { lock.current = false; setBusy(false); }
  }
  return <div>
    {!open ? <Button variant="outline" type="button" onClick={() => load()}>Modifier le titre</Button> : <form onSubmit={save}>
      <label>Nouveau titre<input value={title} onChange={event => setTitle(event.target.value)} maxLength={300} disabled={busy || !!pending} /></label>
      <p role="status">{message}</p>
      <Button variant="outline" type="submit" disabled={busy || revision === null}>{busy ? 'Enregistrement…' : pending ? 'Reprendre le renommage' : 'Enregistrer le titre'}</Button>
      {!pending && <Button variant="outline" type="button" disabled={busy} onClick={() => load(true)}>Recharger la version du projet</Button>}
      {!pending && <Button variant="outline" type="button" disabled={busy} onClick={() => { setOpen(false); setRevision(null); }}>Fermer</Button>}
    </form>}
  </div>;
}
