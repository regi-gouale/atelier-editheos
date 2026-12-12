'use client';
import { useEffect, useRef, useState } from 'react';
import { anchorStatus, destinations, kinds, type ChapterSnapshot, type Command, type EditorialState, type Status, type Thread } from '../../src/domain/editorial';
import { dailyGoal, localDateAt } from '../../src/domain/progress';
type Project = { spaceId: string; timeZone: string; targetWords: number | null; author: string; project: string; lastLogin: string | number | null; lastWriting: string | null; activeChapterId: string | null;
  chapters: { chapterId: string; title: string; words: number; targetWords: number | null; editorial: EditorialState }[] };
type Pending = { chapterId: string; body: Command };
const date = (value: string | number | null) => value === null ? 'Aucune donnée' : new Date(typeof value==='string' && /^\d+$/.test(value) ? Number(value) : value).toLocaleString('fr-FR');
export default function EditorialWorkspace() {
  const [userId,setUserId] = useState('');
  const [projects,setProjects] = useState<Project[]>([]);
  const [chapter,setChapter] = useState<ChapterSnapshot | null>(null);
  const [history,setHistory] = useState<{ actorId: string; revision: number; action: string; detail: string; at: string; editorial: EditorialState }[]>([]);
  const [reason,setReason] = useState(''); const [text,setText] = useState('');
  const [kind,setKind] = useState<typeof kinds[number]>('Commentaire');
  const [selection,setSelection] = useState<{ start: number; end: number; quote: string } | null>(null);
  const [pending,setPending] = useState<Pending | null>(null);
  const [message,setMessage] = useState('Chargement…'); const [busy,setBusy] = useState(false);
  const lock=useRef(false); const [dirty,setDirty] = useState(false);
  const draftKey = `atelier.editorial.${userId}`;
  async function get(url: string) { const r=await fetch(url,{cache:'no-store'}); if(!r.ok) throw new Error(r.status===401 ? 'Connectez-vous depuis Mon compte.' : 'Accès indisponible. Vérifiez votre session et votre affectation.'); return r.json(); }
  async function refreshProjects() { setProjects((await get('/api/v1/editorial')).projects); }
  useEffect(()=>{ get('/api/v1/me').then(async u=>{
    const saved=sessionStorage.getItem(`atelier.editorial.${u.userId}`);
    setUserId(u.userId); setMessage('Projets accessibles à votre compte.');
    if(saved) { const d=JSON.parse(saved); setText(d.text ?? ''); setReason(d.reason ?? ''); setPending(d.pending ?? null); setMessage('Brouillon de revue récupéré.'); }
    await refreshProjects();
  }).catch(e=>setMessage(e.message)); },[]);
  useEffect(()=>{ if(userId) { try { sessionStorage.setItem(draftKey,JSON.stringify({text,reason,pending})); } catch { setMessage('Copie de reprise indisponible. Copiez votre commentaire avant de quitter.'); } } },[text,reason,pending,userId,draftKey]);
  async function open(id: string) {
    const c: ChapterSnapshot=await get(`/api/v1/chapters/${id}/editorial`);
    let unsaved=false;
    try { const local=sessionStorage.getItem(`atelier.chapter.${userId}.${c.spaceId}.${c.chapterId}`);
      if(local) { const d=JSON.parse(local); unsaved=!!d.mutationId || d.revision===null || d.content!==c.content; }
    } catch { unsaved=true; }
    setDirty(unsaved); setChapter(c); setSelection(null);
    setHistory(await get(`/api/v1/chapters/${id}/editorial/history`));
  }
  async function send(p: Pending) {
    if(lock.current) return; lock.current=true; setBusy(true); setMessage('Enregistrement en cours…');
    try {
      sessionStorage.setItem(draftKey,JSON.stringify({text,reason,pending:p})); setPending(p);
      const r=await fetch(`/api/v1/chapters/${p.chapterId}/editorial`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p.body)});
      if(!r.ok) {
        const error=await r.json();
        if([400,403,404,409,412,413,422].includes(r.status)) { setPending(null); setMessage(`Action refusée (${error.error}). Votre saisie est conservée. Actualisez le chapitre, examinez les changements puis renvoyez explicitement.`); }
        else setMessage('Résultat non confirmé. Reprenez la même demande après reconnexion.');
        return;
      }
      setPending(null); setText(''); setReason('');
      try { await open(p.chapterId); await refreshProjects(); setMessage('Action enregistrée sur le serveur.'); }
      catch { setMessage('Action enregistrée sur le serveur. Actualisez pour relire le résultat.'); }
    } catch { setMessage('Résultat non confirmé. Votre demande est conservée ; utilisez Reprendre la demande.'); }
    finally { lock.current=false; setBusy(false); }
  }
  function captureSelection(el: HTMLTextAreaElement) {
    const start=Array.from(el.value.slice(0,el.selectionStart)).length;
    const end=Array.from(el.value.slice(0,el.selectionEnd)).length;
    if(end>start)setSelection({start,end,quote:el.value.slice(el.selectionStart,el.selectionEnd)});
  }
  function detail(value:string) { try { const c=JSON.parse(value).command; return c.reason || c.text || 'Action explicite enregistrée'; } catch { return value; } }
  function command(extra: Record<string,unknown>, thread?: Thread) {
    if(!chapter || busy || pending) return;
    const body={mutationId:crypto.randomUUID(),expectedRevision:chapter.revision,expectedStateVersion:chapter.editorial.stateVersion,
      expectedReviewVersion:chapter.editorial.reviewVersion,...(thread?{threadId:thread.id,expectedThreadVersion:thread.version}:{}),...extra} as Command;
    void send({chapterId:chapter.chapterId,body});
  }
  return <>
    <p role="status" className="notice">{message}</p>
    {!userId && <a href="/compte">Se connecter</a>}
    {pending && <button disabled={busy} onClick={()=>send(pending)}>Reprendre la demande</button>}
    <button disabled={busy} onClick={()=>refreshProjects().catch(e=>setMessage(e.message))}>Actualiser le tableau de bord</button>
    <section aria-label="Tableau de bord éditorial"><h2>Projets et prochaines actions</h2>
      {projects.map(p=>{ const total=p.chapters.reduce((n,c)=>n+c.words,0), target=p.targetWords ?? p.chapters.reduce((n,c)=>n+(c.targetWords??0),0);
        const completed=p.chapters.filter(c=>['Écrit','À relire par l’auteur','À analyser par l’éditeur','Corrigé','Validé','Prêt pour publication'].includes(c.editorial.status)).length;
        const inReview=p.chapters.filter(c=>c.editorial.status==='À analyser par l’éditeur').length;
        const threads=p.chapters.flatMap(c=>c.editorial.threads);
        return <article key={p.spaceId}><h3>{p.project || 'Livre sans titre'} · {p.author || 'Auteur'}</h3>
          <p>{total} mots enregistrés · {completed} chapitres terminés · {inReview} en validation</p>
          {target>0 ? <><progress max={target} value={Math.min(total,target)} aria-label="Progression en mots"/><p>{dailyGoal(target,total,0).remainingWords} mots restants sur {target} mots ciblés. Calendrier non renseigné ici.</p></> : <p>Objectif de volume non défini.</p>}
          <p>Dernière connexion : {date(p.lastLogin)}<br/>Dernière écriture effective : {date(p.lastWriting)}<br/>
            Jours calendaires écoulés sans écrire : {p.lastWriting ? Math.max(0,Math.round((Date.parse(localDateAt(new Date(),p.timeZone))-Date.parse(localDateAt(new Date(p.lastWriting),p.timeZone)))/86400000)) : 'Aucune écriture enregistrée'}</p>
          <p>Chapitre actif (dernière écriture) : {p.chapters.find(c=>c.chapterId===p.activeChapterId)?.title || 'Aucun'}<br/>{threads.length} fils · {threads.filter(t=>t.state!=='Traité').length} à examiner</p>
          <ul>{p.chapters.map(c=><li key={c.chapterId}><strong>{c.title || 'Chapitre sans titre'}</strong> — {c.editorial.status}<br/>
            Prochaine action : {c.editorial.status==='À analyser par l’éditeur' ? 'Examiner les fils puis décider' : c.editorial.status==='Correction demandée' ? 'Répondre aux demandes puis déclarer Corrigé' : c.editorial.status==='Corrigé' ? 'Soumettre à nouveau' : 'Ouvrir le chapitre pour continuer'}<br/>
            <button disabled={busy || !!pending} onClick={()=>open(c.chapterId).catch(e=>setMessage(e.message))}>Ouvrir la revue : {c.title || 'Chapitre sans titre'}</button></li>)}</ul>
        </article>;
      })}
    </section>
    {chapter && <section aria-label="Revue du chapitre"><h2>{chapter.title || 'Chapitre sans titre'}</h2>
      <p>Votre rôle : {chapter.role==='author'?'Auteur':'Éditeur affecté'} · Révision {chapter.revision}</p>
      <p><strong>{chapter.editorial.status}</strong></p>
      {chapter.editorial.validation && <p className="notice">{chapter.editorial.validation.obsolete ? 'Validation obsolète' : 'Bravo, validation éditoriale confirmée'} — révision {chapter.editorial.validation.revision}, {date(chapter.editorial.validation.at)}, par {chapter.editorial.validation.actorId}.</p>}
      {dirty && <p className="notice">Un texte local reste non confirmé. Retournez à Mon compte pour enregistrer ou résoudre le conflit avant de soumettre.</p>}
      <button disabled={busy} onClick={()=>open(chapter.chapterId).catch(e=>setMessage(e.message))}>Actualiser le chapitre sans effacer ma saisie</button>
      <label>Texte enregistré — sélectionnez un passage<textarea aria-label="Texte enregistré" readOnly rows={12} value={chapter.content} onSelect={e=>captureSelection(e.currentTarget)} onKeyUp={e=>captureSelection(e.currentTarget)} onMouseUp={e=>captureSelection(e.currentTarget)} onTouchEnd={e=>captureSelection(e.currentTarget)} onBlur={e=>captureSelection(e.currentTarget)}/></label>
      <label>Motif, réponse de traitement ou constat<textarea value={reason} onChange={e=>setReason(e.target.value)}/></label>
      <div className="actions">{destinations(chapter.editorial.status,chapter.role).map((to:Status)=><button key={to} disabled={busy || !!pending || (dirty && to==='À analyser par l’éditeur')}
        onClick={()=>command({action:'transition',to,reason})}>{to==='En cours' && chapter.editorial.status!=='À écrire'?'Retirer et revenir En cours':`Passer à ${to}`}</button>)}</div>
      <p>Une reformulation est une proposition. Seul l’auteur modifie son texte depuis Mon compte.</p>
      <label>Type de retour<select value={kind} onChange={e=>setKind(e.target.value as typeof kind)}>{kinds.map(k=><option key={k}>{k}</option>)}</select></label>
      <label>Commentaire ou réponse<textarea value={text} onChange={e=>setText(e.target.value)}/></label>
      <p>Passage sélectionné : {selection?.quote || 'Sélectionnez un passage dans le texte enregistré.'}</p>
      <button disabled={busy || !!pending || !selection || !text.trim()} onClick={()=>command({action:'create-thread',kind,text,anchor:selection})}>Publier un fil sur la sélection</button>
      {chapter.editorial.threads.map(t=><article key={t.id} aria-label={`Fil : ${t.text}`}><h3>{t.kind} · {t.state==='Traité'?'Traité par l’éditeur':t.state}</h3>
        <p>{t.text}</p><blockquote>{t.anchor.quote}</blockquote><p>{anchorStatus(t,chapter)}{t.anchor.verification && ` · Examinée : ${t.anchor.verification.reason}`}</p>
        <p>Publié par {t.created.actorId}, {date(t.created.at)}, révision {t.created.revision}</p>
        {t.replies.map((r,i)=><p key={i}>{r.role==='author'?'Auteur':'Éditeur'} : {r.text} · {date(r.at)} · révision {r.revision}</p>)}
        {t.signals.map((s,i)=><p key={i}>Signalé comme traité — {t.state==='Traité'?'examiné':'à examiner'} · {date(s.at)} · révision {s.revision}{s.revision!==chapter.revision?' (ancienne révision)':''}</p>)}
        {t.closures.map((s,i)=><p key={i}>Clôture par {s.actorId} : {s.reason} · {date(s.at)} · révision {s.revision}</p>)}
        <div className="actions">
          {t.state!=='Traité' && <><button disabled={busy || !!pending || !text.trim()} onClick={()=>command({action:'reply',text},t)}>Répondre au fil</button>
            {chapter.role==='author' ? <button disabled={busy || !!pending} onClick={()=>command({action:'signal-treated'},t)}>Signaler comme traité</button>
              : <button disabled={busy || !!pending || !reason.trim()} onClick={()=>command({action:'close',reason},t)}>Clôturer le fil</button>}</>}
          {t.state==='Traité' && <button disabled={busy || !!pending || !reason.trim()} onClick={()=>command({action:'reopen',reason},t)}>Rouvrir le fil avec motif</button>}
          {chapter.role==='editor' && <><button disabled={busy || !!pending || !reason.trim()} onClick={()=>command({action:'verify-anchor',reason},t)}>Confirmer l’ancre examinée</button>
            <button disabled={busy || !!pending || !reason.trim() || !selection} onClick={()=>command({action:'verify-anchor',reason,anchor:selection},t)}>Réancrer sur la sélection</button></>}
        </div></article>)}
      <details><summary>Historique acteur, date et révision</summary><ol>{history.map((h,i)=><li key={i}>{date(h.at)} · {h.actorId} · révision {h.revision} · {h.action} → {h.editorial.status}<p>{detail(h.detail)}</p></li>)}</ol></details>
    </section>}
  </>;
}
