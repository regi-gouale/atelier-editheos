'use client';
import {Button} from '@/components/ui/button';
import {displayDate} from '@/lib/dates';
import {useEffect,useState} from 'react';
import ProjectProgress from './project-progress';
import ChapterReview from './chapter-review';
type Project={spaceId:string;title:string;author:string;lastSession:string|null;activeChapter:string|null;pendingThreads:number;chapters:{id:string;title:string;wordCount:number;state:string}[]};
export default function EditorialDashboard({userId}:{userId:string}){
 const [projects,setProjects]=useState<Project[]>([]),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[selected,setSelected]=useState<string|null>(null);
 async function load(){setBusy(true);try{const r=await fetch('/api/v1/editorial',{cache:'no-store'});if(!r.ok)throw new Error();const d=await r.json();setProjects(d.projects);setMessage(d.projects.length?'':'Aucune affectation éditoriale active.');}catch{setMessage('Affectations indisponibles. Réessayez.');}finally{setBusy(false);}}
 useEffect(()=>{void load();},[]);
 return <section aria-label="Espace éditeur"><div className="section-heading"><h2>À examiner</h2><Button variant="outline" disabled={busy} onClick={load}>Actualiser mes affectations</Button></div><p role="status">{message}</p>{projects.map(p=><article key={p.spaceId}><h3>{p.title} — {p.author}</h3><p>{p.pendingThreads} fils à examiner. Choisissez un chapitre pour consulter ses échanges.</p><div className="chapter-navigation">{[...p.chapters].sort((a,b)=>Number(b.state==='À analyser par l’éditeur')-Number(a.state==='À analyser par l’éditeur')).map(c=><Button key={c.id} variant={selected===c.id?'default':'outline'} aria-pressed={selected===c.id} onClick={()=>setSelected(c.id)}>{c.title||'Sans titre'} — {c.state}</Button>)}</div>{!p.chapters.length&&<p>L’auteur n’a pas encore créé de chapitre.</p>}{p.chapters.map(c=><div hidden={selected!==c.id} key={c.id}><h4>{c.title||'Sans titre'}</h4><ChapterReview active={selected===c.id} onUpdated={load} userId={userId} spaceId={p.spaceId} chapterId={c.id}/></div>)}<details><summary>Progression du livre et activité</summary><p>Dernière connexion : {p.lastSession?displayDate(p.lastSession,true):'inconnue'}. Une connexion ne compte pas comme écriture.</p><p>Dernier chapitre écrit : {p.chapters.find(c=>c.id===p.activeChapter)?.title??'aucun'}.</p><ProjectProgress userId={userId} spaceId={p.spaceId} readOnly/></details></article>)}</section>;
}
