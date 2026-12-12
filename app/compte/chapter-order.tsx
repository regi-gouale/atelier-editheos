'use client';
import {Button} from '@/components/ui/button';

import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
const commandSchema = z.object({ mutationId: z.string().uuid(), expectedRevision: z.number().int().nonnegative(), chapterIds: z.array(z.string().uuid()) });
type Command = z.infer<typeof commandSchema>;
type Item = { chapterId: string; title: string };
export default function ChapterOrder({ userId, spaceId, onSaved }: { userId: string; spaceId: string; onSaved?:()=>Promise<unknown> }) {
  const key = `atelier.chapter-order.${userId}.${spaceId}`;
  const url = `/api/v1/projects/${spaceId}/chapters`;
  const [items, setItems] = useState<Item[]>([]), [revision, setRevision] = useState<number | null>(null);
  const [pending, setPending] = useState<Command | null>(null), [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false), [open, setOpen] = useState(false);
  const lock = useRef(false);
  useEffect(() => { try { const saved = sessionStorage.getItem(key); if (saved) { setPending(commandSchema.parse(JSON.parse(saved))); setOpen(true); setMessage('Un déplacement attend confirmation. Reprenez la même demande.'); } } catch { setMessage('Copie de reprise illisible. Aucun déplacement envoyé.'); } }, [key]);
  async function load() {
    if (lock.current) return; lock.current = true; setBusy(true); setOpen(true);
    try { const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) throw new Error(); const data = await r.json(); setItems(data.chapters); setRevision(data.bookRevision); setMessage('Ordre serveur chargé. Déplacez un chapitre puis enregistrez.'); }
    catch { setMessage('Ordre indisponible. Réessayez après vérification de votre session.'); }
    finally { lock.current = false; setBusy(false); }
  }
  function move(index: number, step: number) { const next = [...items]; [next[index], next[index + step]] = [next[index + step], next[index]]; setItems(next); setMessage('Ordre modifié, non enregistré.'); }
  async function save() {
    if (lock.current || (!pending && revision === null)) return;
    lock.current = true; setBusy(true);
    const command = pending ?? { mutationId: crypto.randomUUID(), expectedRevision: revision!, chapterIds: items.map(x => x.chapterId) };
    try {
      sessionStorage.setItem(key, JSON.stringify(command)); setPending(command);
      const r = await fetch(url + '/order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(command) });
      if (!r.ok) {
        if ([400,409,412,413].includes(r.status)) { sessionStorage.removeItem(key); setPending(null); setRevision(null); setMessage('Déplacement refusé ou version périmée. Votre ordre reste visible ; rechargez le serveur avant une nouvelle intention.'); }
        else setMessage('Déplacement non confirmé. Reprenez la même demande.');
        return;
      }
      sessionStorage.removeItem(key); setPending(null); setRevision(null); setMessage('Ordre enregistré.');await onSaved?.();
    } catch { setMessage('Déplacement non confirmé. Reprenez la même demande.'); }
    finally { lock.current = false; setBusy(false); }
  }
  if (!open) return <Button variant="outline" type="button" onClick={load}>Réordonner les chapitres</Button>;
  return <section aria-label="Ordre des chapitres"><h4>Ordre des chapitres</h4><p role="status">{message}</p>
    <Button variant="outline" type="button" disabled={busy || !!pending} onClick={load}>Charger l’ordre serveur</Button>
    <ol>{items.map((item, index) => <li key={item.chapterId}>{item.title || 'Chapitre sans titre'}
      <Button variant="outline" type="button" aria-label={`Monter ${item.title || 'le chapitre'}`} disabled={busy || !!pending || index === 0} onClick={() => move(index,-1)}>Monter</Button>
      <Button variant="outline" type="button" aria-label={`Descendre ${item.title || 'le chapitre'}`} disabled={busy || !!pending || index === items.length-1} onClick={() => move(index,1)}>Descendre</Button>
    </li>)}</ol>
    <Button variant="outline" type="button" disabled={busy || (!pending && revision === null)} onClick={save}>{pending ? 'Reprendre le déplacement' : 'Enregistrer l’ordre'}</Button>
  </section>;
}
