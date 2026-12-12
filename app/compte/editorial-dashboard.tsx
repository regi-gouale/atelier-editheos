'use client';
import {Button} from '@/components/ui/button';

import {displayDate} from '@/lib/dates';
import {useEffect,useState} from 'react';
import ProjectProgress from './project-progress';
import ChapterReview from './chapter-review';
type Project={spaceId:string;title:string;author:string;lastSession:string|null;activeChapter:string|null;pendingThreads:number;chapters:{id:string;title:string;wordCount:number;state:string}[]};
export default function EditorialDashboard({userId}:{userId:string}){
 const [projects,setProjects]=useState<Project[]>([]),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 async function load(){setBusy(true);try{const r=await fetch('/api/v1/editorial',{cache:'no-store'});if(!r.ok)throw new Error();const d=await r.json();setProjects(d.projects);setMessage(d.projects.length?'Affectations chargées.':'Aucune affectation éditoriale active.');}catch{setMessage('Affectations indisponibles.');}finally{setBusy(false);}}
 useEffect(()=>{void load();},[]);
 return <section aria-label="Espace éditeur"><h2>Espace éditeur</h2><Button variant="outline" type="button" disabled={busy} onClick={load}>Actualiser mes affectations</Button><p role="status">{message}</p>{projects.map(p=><article key={p.spaceId}><h3>{p.title} — {p.author}</h3><p>Dernière ouverture de session : {p.lastSession?displayDate(p.lastSession,true):'inconnue'}. Une connexion ne compte pas comme écriture.</p><p>Dernier chapitre écrit : {p.chapters.find(c=>c.id===p.activeChapter)?.title??'aucun'} ; {p.pendingThreads} fils à examiner.</p><ProjectProgress userId={userId} spaceId={p.spaceId} readOnly/><p>{p.chapters.reduce((n,c)=>n+c.wordCount,0)} mots enregistrés</p>{p.chapters.map(c=><div key={c.id}><h4>{c.title} — {c.state}</h4><p>{c.wordCount} mots</p><ChapterReview onUpdated={load} userId={userId} spaceId={p.spaceId} chapterId={c.id}/></div>)}</article>)}</section>;
}
