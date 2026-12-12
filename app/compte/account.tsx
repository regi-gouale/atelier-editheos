'use client';
import WorkspaceShell from '@/components/workspace-shell';
import { Button } from '@/components/ui/button';
import EditorialDashboard from './editorial-dashboard';
import { useEffect, useState, type FormEvent } from 'react';
import Projects from './projects';
type User = { userId: string; name: string; email: string };
export default function Account({ editor = false }: { editor?: boolean }) {
  const [user, setUser] = useState<User | null>(null);
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('Vérification de la session…');
  async function loadSession() {
    const response = await fetch('/api/v1/me', { cache: 'no-store' });
    if (response.status === 401) { setUser(null); setMessage(''); return; }
    if (!response.ok) throw new Error();
    setUser(await response.json()); setMessage('Session active.');
  }
  useEffect(() => {
    if (!editor && new URLSearchParams(window.location.search).get('mode') === 'sign-up') setMode('sign-up');
    loadSession().catch(() => setMessage('Service indisponible. Réessayez dans quelques instants.'))
    .finally(() => setBusy(false)); }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true); setMessage('Connexion au service…');
    try {
      const response = await fetch(`/api/auth/${mode}/email`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: fields.get('email'), password: fields.get('password'),
          ...(mode === 'sign-up' ? { name: fields.get('name') } : {}) }),
      });
      if (!response.ok) {
        setMessage(response.status === 429 ? 'Trop de tentatives. Réessayez plus tard.' :
          response.status >= 500 ? 'Service indisponible. Réessayez dans quelques instants.' :
          'Connexion ou création impossible. Vérifiez vos informations.');
        return;
      }
      form.reset(); await loadSession();
    } catch { setMessage('Connexion interrompue. Réessayez dans quelques instants.'); }
    finally { setBusy(false); }
  }
  async function signOut() {
    setBusy(true);
    try {
      const response = await fetch('/api/auth/sign-out', { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (!response.ok) throw new Error();
      setUser(null); setMessage('Vous êtes déconnecté.');
    } catch { setMessage('Déconnexion non confirmée. Réessayez.'); }
    finally { setBusy(false); }
  }
  if (user) return <WorkspaceShell name={user.name} email={user.email} editor={editor} busy={busy} onSignOut={signOut}>
    <div className="workspace-heading"><p className="eyebrow">{editor ? 'VOTRE ACCOMPAGNEMENT' : 'À VOTRE RYTHME'}</p><h1>Bienvenue, {user.name}</h1><p>{editor ? 'Vos manuscrits et vos échanges, réunis au même endroit.' : 'Retrouvez votre livre et choisissez votre prochaine étape.'}</p></div>
    <p role="status" className="status-message">{message}</p>
    {editor ? <div className="account"><EditorialDashboard userId={user.userId}/></div> : <Projects key={user.userId} userId={user.userId}/>}
  </WorkspaceShell>;
  return <main className="auth-page"><a className="auth-brand" href="/">L’Atelier <span>by Editheos</span></a><div className="auth-card"><p className="eyebrow">{editor?'ESPACE ÉDITEUR':'ESPACE AUTEUR'}</p><h1>{editor?'Accompagnez les auteurs':mode==='sign-up'?'Votre livre commence ici':'Heureux de vous retrouver'}</h1><p className="text-muted-foreground">{editor?'Connectez-vous avec le compte associé à vos affectations.':'Un espace pour vos idées, vos chapitres et votre progression.'}</p><div className="account">
    <p role="status" aria-live="polite">{message}</p>
      {!editor && <div className="account-modes" aria-label="Accès au compte">
        <Button disabled={busy} aria-pressed={mode === 'sign-in'} onClick={() => setMode('sign-in')}>Se connecter</Button>
        <Button disabled={busy} aria-pressed={mode === 'sign-up'} onClick={() => setMode('sign-up')}>Créer un compte</Button>
      </div>}
      <form onSubmit={submit}>
        {mode === 'sign-up' && <label>Nom d’auteur<input name="name" autoComplete="name" required maxLength={100} /></label>}
        <label>Adresse e-mail<input name="email" type="email" autoComplete="email" required /></label>
        <label>Mot de passe<input name="password" type="password" autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'} required minLength={12} maxLength={128} /></label>
        <p>Au moins 12 caractères. La récupération de mot de passe n’est pas encore disponible.</p>
        <Button disabled={busy} type="submit">{busy ? 'Veuillez patienter…' : mode === 'sign-up' ? 'Créer mon compte' : 'Ouvrir ma session'}</Button>
      </form>
  </div><p className="auth-note">Démonstration : utilisez des données fictives. Aucun courriel n’est envoyé.</p><a className="auth-switch" href={editor?"/compte":"/editeur"}>{editor?"Vous écrivez un livre ? Espace auteur →":"Vous accompagnez des auteurs ? Espace éditeur →"}</a></div></main>;
}
