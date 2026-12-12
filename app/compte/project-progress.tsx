'use client';
import {Button} from '@/components/ui/button';

import {DatePicker} from '@/components/date-picker';
import {displayDate} from '@/lib/dates';
import {explainError} from './errors';
import {useEffect,useRef,useState} from 'react';
import type {ProgressStore} from '../../src/server/progress';
type Progress=Awaited<ReturnType<ProgressStore['read']>>;
export default function ProjectProgress({userId,spaceId,readOnly=false}:{userId:string;spaceId:string;readOnly?:boolean}){
 const key=`atelier.calendar.${userId}.${spaceId}`,url=`/api/v1/projects/${spaceId}/progress`;
 const [data,setData]=useState<Progress|null>(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[pending,setPending]=useState<Record<string,unknown>|null>(null);
 const [start,setStart]=useState(''),[end,setEnd]=useState(''),[weekdays,setWeekdays]=useState([1,2,3,4,5]),[density,setDensity]=useState('250'),[front,setFront]=useState('0');const lock=useRef(false);
 useEffect(()=>{try{const p=sessionStorage.getItem(key);if(p)setPending(JSON.parse(p));}catch{setMessage('Copie de reprise illisible.');}},[key]);
 async function load(){if(lock.current)return;lock.current=true;setBusy(true);try{const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw new Error();const d:Progress=await r.json();setData(d);if(!start)setStart(d.today);setMessage('Progression chargée depuis les textes et activités enregistrés.');}catch{setMessage('Progression indisponible.');}finally{lock.current=false;setBusy(false);}}
 useEffect(()=>{void load();},[url]);
 async function save(){if(lock.current||(!data&&!pending))return;lock.current=true;setBusy(true);const c=pending??{mutationId:crypto.randomUUID(),expectedRevision:data!.bookRevision,startDate:start,endDate:end,weekdays,wordsPerPage:Number(density),frontPages:Number(front)};
 try{sessionStorage.setItem(key,JSON.stringify(c));setPending(c);const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(c)});if(!r.ok){const e=await r.json();if([400,404,409,412,422].includes(r.status)){sessionStorage.removeItem(key);setPending(null);setData(null);setMessage(`Planning refusé : ${explainError(e.error)} Vos réglages sont conservés.`);}else setMessage('Planning non confirmé. Reprenez la même demande.');return;}const d=await r.json();sessionStorage.removeItem(key);setPending(null);setMessage(`Planning enregistré, applicable le ${displayDate(d.effectiveDate)}. Actualisez la progression.`);}catch{setMessage('Planning non confirmé. Reprenez la même demande.');}finally{lock.current=false;setBusy(false);}}
 return <section aria-label="Votre livre avance"><h3>Votre livre avance</h3><Button variant="outline" type="button" disabled={busy||!!pending} onClick={load}>Actualiser la progression</Button><p role="status">{message}</p>
 {data&&<><p>{data.words} mots / objectif personnel {data.targetWords||'à définir'} — {data.percent===null?'Objectif à définir':`${data.percent.toFixed(2)} %`}</p>{data.percent!==null&&<progress aria-label="Progression globale" max="100" value={Math.min(100,data.percent)}/>}
 <p>{data.writtenDays} jours écrits ; {data.weekWrittenDays} cette semaine. Aujourd’hui : variation nette de rédaction {data.writtenToday} mots. Une correction sans ajout compte comme activité.</p>
 <p>{data.completedChapters} chapitres déclarés écrits ou au-delà ; {data.chapters.length-data.completedChapters} restants. Cela ne vaut pas validation ni publication.</p>
 <p>Dernière écriture : {data.lastWritten?displayDate(data.lastWritten):'aucune'} ; jours calendaires sans écrire : {data.daysWithoutWriting??'aucune activité enregistrée'}.</p>
 <p>{data.remainingScheduledDays} jours programmés restants, fuseau {data.timeZone}. {data.plannedToday?'Aujourd’hui est programmé.':'Aujourd’hui est un repos ou hors planning.'}</p>
 <p>Objectif retenu par le planning : {data.calendar?.targetWords??'à définir'} mots. Si vous modifiez l’objectif du livre, enregistrez aussi un nouveau planning.</p><p>Objectif du jour stable : {data.plannedToday?(data.dayGoal?.wordsPerDay??'à replanifier'):'repos'}. Reste moyen par journée : {data.remainingGoal?.wordsPerDay??'planning à définir ou prolonger'} mots.</p>
 <p>Écart au planning initial à la fin d’hier : {data.baselineDifference===null?'référence à définir':`${data.baselineDifference} mots`}. Ce repère est conservé après replanification.</p>
 <p>Estimation indicative : {data.estimatedPages??'paramètres à définir'} pages, format {data.format||'à définir'}. Hypothèse : {data.calendar?.wordsPerPage??density} mots/page et {data.calendar?.frontPages??front} pages liminaires. Titres, blancs, illustrations, police et marges peuvent modifier le résultat ; ce n’est pas une pagination fidèle.</p>
 {data.pendingCalendar&&<p>Nouveau planning applicable le {displayDate(data.pendingCalendar.effectiveDate)}.</p>}
 <ul>{data.chapters.map(c=><li key={c.id}>{c.title||'Sans titre'} : {c.words} / {c.target??'objectif à définir'} mots — {c.percent===null?'Objectif à définir':`${c.percent.toFixed(2)} %`} {c.percent!==null&&<progress aria-label={`Progression de ${c.title}`} max="100" value={Math.min(100,c.percent)}/>}</li>)}</ul></>}
 {!readOnly&&<><fieldset disabled={busy||!!pending}><legend>Planning d’écriture et estimation</legend><p>Le planning reprend l’objectif personnel enregistré dans Mon livre. Le premier planning s’applique aujourd’hui ; les changements s’appliquent demain et ne réécrivent pas les jours passés.</p>
 <div className="form-grid"><DatePicker label="Début d’écriture" value={start} onChange={setStart} disabled={busy||!!pending}/><DatePicker label="Fin d’écriture" value={end} onChange={setEnd} disabled={busy||!!pending}/></div>
 <div className="weekday-grid">{['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'].map((day,i)=><label key={day}><input type="checkbox" checked={weekdays.includes(i)} onChange={e=>setWeekdays(e.target.checked?[...weekdays,i].sort():weekdays.filter(v=>v!==i))}/>{day}</label>)}</div>
 <label>Densité indicative en mots par page<input type="number" min="100" max="1000" value={density} onChange={e=>setDensity(e.target.value)}/></label><label>Pages liminaires estimées<input type="number" min="0" max="100" value={front} onChange={e=>setFront(e.target.value)}/></label></fieldset>
 <Button variant="outline" type="button" disabled={busy||(!data&&!pending)} onClick={save}>{pending?'Reprendre le planning':'Enregistrer le planning'}</Button></>}
 </section>;
}
