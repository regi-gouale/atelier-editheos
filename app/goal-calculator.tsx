'use client';
import { useState, type FormEvent } from 'react';

export default function GoalCalculator() {
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  async function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setMessage('');
    try {
      const response = await fetch('/api/daily-goal', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(['target', 'currentWords', 'remainingScheduledDays'].map(key => [key, Number(form.get(key))]))),
      });
      if (!response.ok) throw new Error('CALCULATION_FAILED');
      const result = await response.json();
      setMessage(result.needsSchedule ? 'Ajoutez des jours d’écriture à votre calendrier.' : `${result.wordsPerDay} mots par jour d’écriture — ${result.remainingWords} mots restants.`);
    } catch { setMessage('Calcul indisponible. Vos valeurs sont conservées ; réessayez plus tard.'); }
    finally { setPending(false); }
  }
  return <aside aria-labelledby="goal-title">
    <h2 id="goal-title">Estimer mon rythme d’écriture</h2>
    <p>Estimation libre, sans sauvegarde. Votre objectif personnel est indépendant du quota du manuscrit.</p>
    <form onSubmit={calculate}>
      <p><label>Objectif en mots <input name="target" type="number" min="0" max="9007199254740991" step="1" defaultValue="10000" required /></label></p>
      <p><label>Mots déjà écrits <input name="currentWords" type="number" min="0" max="9007199254740991" step="1" defaultValue="540" required /></label></p>
      <p><label>Jours d’écriture restants <input name="remainingScheduledDays" type="number" min="0" max="9007199254740991" step="1" defaultValue="20" required /></label></p>
      <p>Comptez uniquement les jours programmés dans votre fuseau horaire, en excluant les jours de repos.</p>
      <button disabled={pending}>{pending ? 'Calcul…' : 'Calculer mon objectif quotidien'}</button>
      <p role="status" aria-live="polite">{message}</p>
    </form>
  </aside>;
}
