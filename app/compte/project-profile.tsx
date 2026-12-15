import {Button} from '@/components/ui/button';
import {DatePicker} from '@/components/date-picker';
import {Choice} from '@/components/choice';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { emptyProfile, profileSchema, type ProjectProfile } from '../../src/domain/project-profile';
// Recovery accepts structurally valid drafts even when they exceed server limits.
const draftSchema = z.custom<ProjectProfile>(value => {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return Object.keys(record).length === Object.keys(emptyProfile).length &&
    Object.keys(emptyProfile).every(name => name === 'targetWords' || name === 'desiredPages'
      ? record[name] === null || (typeof record[name] === 'number' && Number.isFinite(record[name]))
      : typeof record[name] === 'string');
});
const recoverySchema = z.object({
  profile: draftSchema, revision: z.number().int().nonnegative().nullable(),
  mutationId: z.string().uuid().nullable(),
}).strict().refine(value => !value.mutationId || value.revision !== null);
type Recovery = z.infer<typeof recoverySchema>;
const fields = [
  ['subtitle', 'Sous-titre'], ['genreCode', 'Genre'], ['genrePrecision', 'Précision du genre'],
  ['subject', 'Sujet du livre'], ['summary', 'Résumé'], ['targetReader', 'Lecteur cible'],
  ['problem', 'Problème du lecteur'], ['transformation', 'Transformation souhaitée'],
  ['message', 'Message essentiel'], ['tone', 'Ton'], ['style', 'Style'], ['format', 'Format souhaité'],
] as const;
const genres = ['Récit de vie','Roman','Essai','Témoignage','Guide pratique','Poésie','Autre, à préciser'];
const words = (value: string) => value.match(/\S+/gu)?.length ?? 0;
export default function ProjectProfileForm({ userId, spaceId, active=false }: { userId: string; spaceId: string; active?: boolean }) {
  const key = `atelier.project-profile.${userId}.${spaceId}`;
  const url = `/api/v1/projects/${spaceId}`;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Recovery>({ profile: emptyProfile, revision: null, mutationId: null });
  const [current, setCurrent] = useState<{ profile: ProjectProfile; bookRevision: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const lock = useRef(false);
  const edited = useRef(false);
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(key);
      if (saved) {
        setDraft(recoverySchema.parse(JSON.parse(saved))); edited.current = true; setOpen(true);
        setMessage('Saisie récupérée dans cet onglet. Vérifiez ou reprenez votre enregistrement.');
      }
    } catch { setMessage('Copie de reprise illisible ou stockage indisponible.'); setOpen(true); }
  }, [key]);
  useEffect(() => { if(active&&!edited.current){try{if(!sessionStorage.getItem(key))void load();}catch{setMessage('Copie locale indisponible.');}} }, [active,key]);
  function remember(next: Recovery) {
    sessionStorage.setItem(key, JSON.stringify(next));
    edited.current = true;
    setDraft(next);
  }
  function edit(name: keyof ProjectProfile, value: string | number | null) {
    const next = { ...draft, profile: { ...draft.profile, [name]: value } };
    edited.current = true;
    setDraft(next);
    try { remember(next); setMessage('Modifications dans cet onglet, non enregistrées en ligne.'); }
    catch { setMessage('Copie locale indisponible. Exportez votre saisie avant de quitter.'); }
  }
  async function load(compare = false) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setOpen(true);
    try {
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) throw new Error();
      const project = await response.json();
      const profile = profileSchema.parse(project.profile);
      if (compare) {
        setCurrent({ profile, bookRevision: project.bookRevision });
        setMessage('Comparez la version enregistrée à votre saisie avant de choisir.');
      } else if (!edited.current) {
        setDraft({ profile, revision: project.bookRevision, mutationId: null });
        setMessage('Profil chargé. Tous les champs peuvent rester vides dans ce brouillon.');
      }
    } catch { setMessage('Profil indisponible. Vérifiez votre session puis réessayez.'); }
    finally { lock.current = false; setBusy(false); }
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (lock.current || draft.revision === null) return;
    const parsed = profileSchema.safeParse(draft.profile);
    if (!draft.mutationId && draft.profile.targetWords !== null && draft.profile.targetWords <= 0) { setMessage('Choisissez un objectif entier positif, ou laissez le champ vide.'); return; }
    if (!parsed.success) { setMessage('Valeur invalide ou limite technique dépassée. Votre saisie est conservée ; exportez-la si nécessaire.'); return; }
    lock.current = true; setBusy(true); setCurrent(null);
    const next = { ...draft, mutationId: draft.mutationId ?? crypto.randomUUID() };
    try {
      remember(next);
      const response = await fetch(`${url}/profile`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mutationId: next.mutationId, expectedRevision: next.revision, profile: next.profile }) });
      if (!response.ok) {
        if ([400, 409, 412, 413].includes(response.status)) {
          remember({ ...next, revision: null, mutationId: null });
          setMessage(response.status === 412 ? 'Le projet a changé. Votre saisie est conservée. Comparez les versions.' : 'Enregistrement refusé. Votre saisie est conservée. Vérifiez les valeurs et comparez la version enregistrée.');
        } else setMessage(response.status === 401 ? 'Session expirée. Reconnectez-vous pour reprendre.' : 'Enregistrement non confirmé. Reprenez la même demande.');
        return;
      }
      // A replay receipt may be older than the current project: keep its revision for concurrency checks.
      const receipt = await response.json();
      sessionStorage.removeItem(key);
      edited.current = false;
      setDraft({ profile: next.profile, revision: receipt.bookRevision, mutationId: null });
      setMessage('Fiche du livre enregistrée en ligne.');
    } catch { setMessage('Enregistrement non confirmé. Reprenez la même demande ; votre saisie est conservée.'); }
    finally { lock.current = false; setBusy(false); }
  }
  function choose(useServer: boolean) {
    if (!current) return;
    try {
      remember({ profile: useServer ? current.profile : draft.profile, revision: current.bookRevision, mutationId: null });
      setCurrent(null); setMessage('Choix conservé dans cet onglet. Enregistrez pour confirmer en ligne.');
    } catch { setMessage('Stockage indisponible. Exportez votre saisie.'); }
  }
  function download() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(draft.profile, null, 2)], { type: 'application/json' }));
    link.download = 'mon-livre-brouillon.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  const renderField = ([name,label]: typeof fields[number]) => <label key={name}>{label}
        {name === 'genreCode' ? <Choice label={label} value={draft.profile.genreCode} onChange={value=>edit(name,value)} options={genres} disabled={busy||!!draft.mutationId}/> : <textarea aria-label={label} aria-describedby={name === 'subject' || name === 'targetReader' ? `${spaceId}-${name}-count` : undefined} rows={name === 'subject' || name === 'targetReader' ? 5 : 2} value={draft.profile[name]} onChange={event => edit(name, event.target.value)} />}
        {(name === 'subject' || name === 'targetReader') && <span id={`${spaceId}-${name}-count`}>{words(draft.profile[name])} / {name === 'subject' ? 2000 : 1000} mots — repère de candidature ; dépassement conservé dans le brouillon.</span>}
      </label>;
  if (!open) return <Button variant="outline" type="button" onClick={() => load()}>Fiche du livre</Button>;
  return <form className="project-profile" onSubmit={save} aria-label="Fiche du livre">
    <h3>Fiche du livre</h3>
    <p>Décrivez votre livre à votre rythme. Enregistrez pour retrouver votre fiche en ligne.</p>
    <fieldset disabled={busy || !!draft.mutationId}>
      <legend>Votre projet</legend>
      {fields.filter(([name])=>name==='subject'||name==='targetReader').map(renderField)}
      <label>Objectif personnel en mots<input type="number" min="1" step="1" max={Number.MAX_SAFE_INTEGER} value={draft.profile.targetWords ?? ''} onChange={event => edit('targetWords', event.target.value === '' ? null : Number(event.target.value))} /></label>
      <p>Facultatif. Cet objectif ne change pas la limite découverte de 2 000 mots.</p>
      <details><summary>Compléter les autres informations</summary>
      {fields.filter(([name])=>name!=='subject'&&name!=='targetReader').map(renderField)}
      <p>Choisissez le genre qui se rapproche de votre livre. Ancien genre conservé : {draft.profile.legacyGenre || 'aucun'}.</p>
      <label>Pages souhaitées<input type="number" min="0" step="1" max={Number.MAX_SAFE_INTEGER} value={draft.profile.desiredPages ?? ''} onChange={event => edit('desiredPages', event.target.value === '' ? null : Number(event.target.value))} /></label>
      <DatePicker label="Date cible" value={draft.profile.targetDate} onChange={value=>edit('targetDate',value)} disabled={busy||!!draft.mutationId}/>
      </details>
    </fieldset>
    <p role="status">{message}</p>
    <Button variant="outline" type="submit" disabled={busy || draft.revision === null}>{draft.mutationId ? 'Reprendre le profil' : 'Enregistrer la fiche du livre'}</Button>
    <Button variant="outline" type="button" onClick={download}>Exporter ma saisie</Button>
    {!draft.mutationId && <Button variant="outline" type="button" disabled={busy} onClick={() => load(true)}>Voir la version enregistrée</Button>}
    {current && <div>
      <h4>Version enregistrée à comparer</h4>
      <dl>{fields.map(([name, label]) => <div key={name}><dt>{label}</dt><dd>{current.profile[name] || 'Non renseigné'}</dd></div>)}</dl>
      <p>Version du genre : {current.profile.genreVersion || 'non définie'} · Ancien genre : {current.profile.legacyGenre || 'aucun'}</p>
      <p>Objectif : {current.profile.targetWords ?? 'non défini'} mots · Pages : {current.profile.desiredPages ?? 'non définies'} · Date : {current.profile.targetDate || 'non définie'}</p>
      <Button variant="outline" type="button" onClick={() => choose(false)}>Conserver ma saisie sur cette version</Button>
      <Button variant="outline" type="button" onClick={() => choose(true)}>Utiliser la fiche enregistrée</Button>
    </div>}
  </form>;
}
