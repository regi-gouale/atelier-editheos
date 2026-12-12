'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import ProjectProgress from './project-progress';
import ProjectDossier from './project-dossier';
import Chapters from './chapters';
import ProjectTitle from './project-title';
import ProjectProfileForm from './project-profile';
type Project = { spaceId: string; title: string; timeZone: string };
type Command = { mutationId: string; title: string; timeZone: string };
export default function Projects({ userId }: { userId: string }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [title, setTitle] = useState('');
  const [timeZone, setTimeZone] = useState('Europe/Paris');
  const [pending, setPending] = useState<Command | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('Chargement des projets…');
  const locked = useRef(false);
  const storageKey = `atelier.project-create.${userId}`;
  async function refresh() {
    const response = await fetch('/api/v1/projects', { cache: 'no-store' });
    if (!response.ok) throw new Error(response.status === 401 ? 'Session expirée. Reconnectez-vous.' : 'Liste indisponible. Réessayez.');
    setProjects((await response.json()).projects);
  }
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        const c = JSON.parse(saved) as Command;
        if (typeof c.mutationId !== 'string' || typeof c.title !== 'string' || typeof c.timeZone !== 'string') throw new Error();
        setPending(c); setTitle(c.title); setTimeZone(c.timeZone);
      }
      setReady(true);
    } catch { setMessage('Stockage de reprise indisponible. Activez le stockage de cet onglet pour créer un projet.'); return; }
    refresh().then(() => setMessage('')).catch(error => setMessage(error.message));
    // The parent remounts this component whenever the authenticated account changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);
  async function create(event: FormEvent) {
    event.preventDefault();
    if (locked.current || !ready) return;
    locked.current = true; setBusy(true);
    const command = pending ?? { mutationId: crypto.randomUUID(), title, timeZone };
    try {
      // Persist before sending: reloads and lost replies must retry the exact intention.
      sessionStorage.setItem(storageKey, JSON.stringify(command));
      setPending(command);
      const response = await fetch('/api/v1/projects', { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(command) });
      if (!response.ok) {
        if (response.status === 400) { sessionStorage.removeItem(storageKey); setPending(null); }
        setMessage(response.status === 401 ? 'Session expirée. Reconnectez-vous pour reprendre.' :
          response.status === 400 ? 'Vérifiez le titre et le fuseau horaire IANA (ex. Europe/Paris).' :
          'Création non confirmée. Reprenez la même demande.');
        return;
      }
      sessionStorage.removeItem(storageKey); setPending(null); setTitle('');
      setMessage('Projet créé et enregistré.');
      try { await refresh(); } catch { setMessage('Projet enregistré. Actualisez la liste pour le retrouver.'); }
    } catch { setMessage('Création non confirmée. Reprenez la même demande ; votre saisie est conservée.'); }
    finally { locked.current = false; setBusy(false); }
  }
  return <div aria-labelledby="projects-title">
    <h2 id="projects-title">Mes projets</h2>
    <p role="status">{message}</p>
    <button disabled={busy} onClick={() => refresh().then(() => setMessage('Liste actualisée.')).catch(error => setMessage(error.message))}>Actualiser la liste</button>
    <ul>{projects.map(project => <li key={project.spaceId}>
      <strong>{project.title || 'Livre sans titre'}</strong> — {project.timeZone}
      <ProjectTitle userId={userId} spaceId={project.spaceId} onSaved={refresh} />
      <div id={`mon-livre-${project.spaceId}`}><ProjectProfileForm userId={userId} spaceId={project.spaceId} /></div>
      <ProjectDossier userId={userId} spaceId={project.spaceId} />
      <ProjectProgress userId={userId} spaceId={project.spaceId} />
      <Chapters userId={userId} spaceId={project.spaceId} />
    </li>)}</ul>
    <h3>Créer un projet</h3>
    <p>Le titre est facultatif pour ce brouillon. Utilisez des données fictives.</p>
    {pending && <p>Une création attend confirmation. Reprenez-la avant de créer un autre projet.</p>}
    <form onSubmit={create}>
      <label>Titre du livre<input value={title} onChange={event => setTitle(event.target.value)} maxLength={300} disabled={busy || !!pending} /></label>
      <label>Fuseau horaire<input value={timeZone} onChange={event => setTimeZone(event.target.value)} required maxLength={100} disabled={busy || !!pending} /></label>
      <button disabled={busy || !ready} type="submit">{busy ? 'Enregistrement…' : pending ? 'Reprendre la création' : 'Créer mon projet'}</button>
    </form>
  </div>;
}
