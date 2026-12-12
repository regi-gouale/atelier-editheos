'use client';
import EditorialDashboard from './editorial-dashboard';
import { useEffect, useState, type FormEvent } from 'react';
import Projects from './projects';
type User = { userId: string; name: string; email: string };
export default function Account() {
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
    if (new URLSearchParams(window.location.search).get('mode') === 'sign-up') setMode('sign-up');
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
  return <div className="account">
    <p role="status" aria-live="polite">{message}</p>
    {user ? <><h2>Bienvenue, {user.name}</h2><p>{user.email}</p>
      <EditorialDashboard userId={user.userId} />
      <Projects key={user.userId} userId={user.userId} />
      <button disabled={busy} onClick={signOut}>Se déconnecter</button></> : <>
      <div className="account-modes" aria-label="Accès au compte">
        <button disabled={busy} aria-pressed={mode === 'sign-in'} onClick={() => setMode('sign-in')}>Se connecter</button>
        <button disabled={busy} aria-pressed={mode === 'sign-up'} onClick={() => setMode('sign-up')}>Créer un compte</button>
      </div>
      <form onSubmit={submit}>
        {mode === 'sign-up' && <label>Nom d’auteur<input name="name" autoComplete="name" required maxLength={100} /></label>}
        <label>Adresse e-mail<input name="email" type="email" autoComplete="email" required /></label>
        <label>Mot de passe<input name="password" type="password" autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'} required minLength={12} maxLength={128} /></label>
        <p>Au moins 12 caractères. La récupération de mot de passe n’est pas encore disponible.</p>
        <button disabled={busy} type="submit">{busy ? 'Veuillez patienter…' : mode === 'sign-up' ? 'Créer mon compte' : 'Ouvrir ma session'}</button>
      </form>
    </>}
  </div>;
}
