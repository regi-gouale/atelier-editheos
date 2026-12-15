'use client';
import {useEffect,useState} from 'react';
import {Button} from '@/components/ui/button';
import type {ProgressStore} from '../../src/server/progress';
type Progress=Awaited<ReturnType<ProgressStore['read']>>;
export default function WritingProgress({spaceId,active,version,onProgress}:{spaceId:string;active:boolean;version:number;onProgress?:()=>void}){
 const [data,setData]=useState<Progress|null>(null);
 const [state,setState]=useState('loading');
 const [retry,setRetry]=useState(0);
 useEffect(()=>{
  if(!active)return;
  let ignore=false;setState('loading');
  fetch(`/api/v1/projects/${spaceId}/progress`,{cache:'no-store'}).then(async response=>{if(!response.ok)throw new Error();return response.json();}).then(value=>{if(!ignore){setData(value);setState('ready');}}).catch(()=>{if(!ignore)setState('failed');});
  return()=>{ignore=true;};
 },[spaceId,active,version,retry]);
 return <aside className="writing-progress" aria-label="Progression enregistrée">
  {state==='loading'&&!data&&<p role="status">Chargement de la progression…</p>}
  {state==='failed'&&<><p role="status">{data?'Progression non actualisée':'Progression indisponible'}</p><Button variant="outline" onClick={()=>setRetry(v=>v+1)}>Actualiser le résumé</Button></>}
  {data&&<><p>{data.words} mots enregistrés{data.targetWords?` / objectif ${data.targetWords} mots · ${(100*data.words/data.targetWords).toFixed(1).replace('.',',')} %`:' · Aucun objectif défini'}</p><p>Premier texte enregistré — {data.milestones?.firstTextAt?'Acquis':'À venir'}</p><p>Premier chapitre déclaré écrit — {data.milestones?.firstChapterAt?'Acquis':'À venir'}</p></>}
  <p className="writing-welcome">Votre livre vous attend. Reprenez à votre rythme.</p>
  <button type="button" className="progress-link" onClick={onProgress}>Voir la progression</button>
 </aside>;
}
