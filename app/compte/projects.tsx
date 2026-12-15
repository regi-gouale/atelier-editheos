'use client';
import { TimeZonePicker } from '@/components/time-zone-picker';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { BookOpen, Plus, ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import ProjectProgress from './project-progress';
import ProjectDossier from './project-dossier';
import Chapters from './chapters';
import ProjectTitle from './project-title';
import ProjectProfileForm from './project-profile';
type Project = { spaceId: string; title: string; timeZone: string };
type Command = { mutationId: string; title: string; timeZone: string };
export default function Projects({ userId }: { userId: string }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [pane, setPane] = useState('chapters');
  const [projects, setProjects] = useState<Project[]>([]);
  const [title, setTitle] = useState('');
  const [timeZone, setTimeZone] = useState('Europe/Paris');
  useEffect(()=>{setTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone||'Europe/Paris');const restore=()=>{const q=new URLSearchParams(location.search);setSelected(q.get('project'));setPane(['chapters','profile','progress','dossier'].includes(q.get('pane')??'')?q.get('pane')!:'chapters');};restore();window.addEventListener('popstate',restore);return()=>window.removeEventListener('popstate',restore);},[]);
  function navigate(project:string|null,tab=pane){setSelected(project);setPane(tab);setMessage('');const url=new URL(location.href);if(project)url.searchParams.set('project',project);else url.searchParams.delete('project');url.searchParams.set('pane',tab);history.pushState(null,'',url);}
  const [pending, setPending] = useState<Command | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('Chargement des projets…');
  const locked = useRef(false);
  const titleField=useRef<HTMLInputElement>(null);
  const [titleError,setTitleError]=useState('');
  useEffect(()=>{if(showCreate)titleField.current?.focus();},[showCreate]);
  const storageKey = `atelier.project-create.${userId}`;
  async function refresh() {
    const response = await fetch('/api/v1/projects', { cache: 'no-store' });
    if (!response.ok) throw new Error(response.status === 401 ? 'Session expirée. Reconnectez-vous.' : 'Liste indisponible. Réessayez.');
    const list: Project[] = (await response.json()).projects;
    setProjects(list);const requested=new URLSearchParams(location.search).get('project');if(requested&&!list.some(p=>p.spaceId===requested)){setSelected(null);setMessage('Ce projet est indisponible. Choisissez un livre dans votre liste.');}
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
    if (!pending&&!title.trim()) {setTitleError('Saisissez un titre.');titleField.current?.focus();return;}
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
          'Création impossible pour le moment. Votre saisie est conservée. Confirmation indisponible : reprenez la même demande.');
        return;
      }
      const receipt=await response.json();
      sessionStorage.removeItem(storageKey); setPending(null); setTitle('');
      setMessage('Projet créé et enregistré. Ouvrez-le pour commencer.'); setShowCreate(false);
      try { await refresh(); navigate(receipt.spaceId,'chapters'); } catch { setMessage('Projet enregistré. Actualisez la liste pour le retrouver.'); }
    } catch { setMessage('Création non confirmée. Reprenez la même demande ; votre saisie est conservée.'); }
    finally { locked.current = false; setBusy(false); }
  }
  return <div aria-labelledby="projects-title">
    <div hidden={!!selected} className="section-heading"><div><h2 id="projects-title">Mes projets</h2><p className="text-muted-foreground">Chaque livre a son espace.</p></div>{projects.length>0&&<Button onClick={()=>setShowCreate(v=>!v)}><Plus/>Nouveau projet</Button>}</div>
    <p hidden={showCreate||!!pending} role="status">{message}</p>
    <div hidden={!!selected} className="project-grid">{projects.map(project=><button className="project-card" key={project.spaceId} aria-pressed={selected===project.spaceId} onClick={()=>{navigate(project.spaceId,'chapters');setShowCreate(false);}}><BookOpen className="mb-5 size-6 text-primary"/><strong>{project.title||'Livre sans titre'}</strong><span>Ouvrir et écrire <ArrowRight className="size-4"/></span></button>)}</div>
    {ready && !projects.length && !message && !showCreate && <div className="empty-state"><BookOpen className="mx-auto mb-4 size-9 text-primary"/><h3>Votre livre commence ici.</h3><p>Créez votre projet, posez les bases de votre livre, puis commencez votre premier chapitre.</p><Button onClick={()=>setShowCreate(true)}>Créer mon livre</Button></div>}
    <Button hidden={!!selected} variant="ghost" size="sm" disabled={busy} onClick={() => refresh().then(() => setMessage('Liste actualisée.')).catch(error => setMessage(error.message))}>Actualiser la liste</Button>
    {projects.map(project => <div key={project.spaceId} hidden={selected!==project.spaceId} className="project-workspace account">
      <div className="section-heading"><div><Button variant="ghost" onClick={()=>navigate(null)}>← Mes projets</Button><h2>{project.title || 'Livre sans titre'}</h2></div></div>
      <label className="mobile-pane"><span className="sr-only">Rubrique</span><select aria-label="Rubrique" value={pane} onChange={event=>event.target.value==='projects'?navigate(null):navigate(selected,event.target.value)}><option value="projects">← Mes projets</option><option value="chapters">Écrire</option><option value="profile">Fiche du livre</option><option value="progress">Planning et progression</option><option value="dossier">Accompagnement</option></select></label>
      <Tabs value={pane} onValueChange={tab=>navigate(selected,tab)}><TabsList className="project-tabs"><TabsTrigger value="chapters">Écrire</TabsTrigger><TabsTrigger value="profile">Fiche du livre</TabsTrigger><TabsTrigger value="progress">Planning et progression</TabsTrigger><TabsTrigger value="dossier">Accompagnement</TabsTrigger></TabsList>
      <TabsContent value="chapters" forceMount className="data-[state=inactive]:hidden"><Chapters userId={userId} spaceId={project.spaceId} active={selected===project.spaceId&&pane==='chapters'} onProgress={()=>navigate(selected,'progress')}/></TabsContent>
      <TabsContent value="profile" forceMount className="data-[state=inactive]:hidden"><p className="pane-help">Précisez le sujet, le lecteur et l’objectif de votre livre.</p><div id={"mon-livre-"+project.spaceId}><ProjectTitle userId={userId} spaceId={project.spaceId} onSaved={refresh}/><ProjectProfileForm userId={userId} spaceId={project.spaceId} active={selected===project.spaceId&&pane==='profile'}/></div></TabsContent>
      <TabsContent value="progress" forceMount className="data-[state=inactive]:hidden"><p className="pane-help">Choisissez vos jours d’écriture et suivez votre avancée.</p><ProjectProgress userId={userId} spaceId={project.spaceId} active={selected===project.spaceId&&pane==='progress'}/></TabsContent>
      <TabsContent value="dossier" forceMount className="data-[state=inactive]:hidden"><p className="pane-help">Préparez votre candidature et votre plan pour l’accompagnement éditorial.</p><ProjectDossier userId={userId} spaceId={project.spaceId} active={selected===project.spaceId&&pane==='dossier'}/></TabsContent>
      </Tabs>
    </div>)}
    {(showCreate || !!pending) && <div className="create-project account">
    <h3>Créer un projet</h3><p role="status">{message}</p>
    <p>Choisissez un titre pour commencer. Utilisez des données fictives.</p>
    {pending && <p>Une création attend confirmation. Reprenez-la avant de créer un autre projet.</p>}
    <form onSubmit={create}>
      <label>Titre du livre<input ref={titleField} aria-invalid={!!titleError} aria-describedby={titleError?'project-title-error':undefined} value={title} onChange={event => {setTitleError('');setTitle(event.target.value);}} maxLength={300} disabled={busy || !!pending} /></label>
      {titleError&&<p id="project-title-error" role="alert">{titleError}</p>}
      <TimeZonePicker value={timeZone} onChange={setTimeZone} disabled={busy||!!pending}/>
      <Button disabled={busy || !ready} type="submit">{busy ? 'Création en cours…' : pending ? 'Reprendre la création' : 'Créer mon projet'}</Button>
    </form></div>}
  </div>;
}
