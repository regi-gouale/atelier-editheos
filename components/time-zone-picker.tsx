'use client';
import {useEffect,useState} from 'react';
import {Button} from '@/components/ui/button';
import {Popover,PopoverContent,PopoverTrigger} from '@/components/ui/popover';
export function TimeZonePicker({value,onChange,disabled}:{value:string;onChange:(value:string)=>void;disabled?:boolean}){
 const [open,setOpen]=useState(false),[search,setSearch]=useState(''),[zones,setZones]=useState<string[]>([]);
 useEffect(()=>{setZones(Intl.supportedValuesOf('timeZone'));},[]);
 const label=(zone:string)=>zone.replaceAll('_',' ').replaceAll('/',' — ');
 const matches=[...new Set([value,...zones])].filter(zone=>label(zone).toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr')));
 return <div className="date-field"><span>Fuseau horaire de vos séances</span><Popover open={open} onOpenChange={setOpen}><PopoverTrigger asChild><Button variant="outline" disabled={disabled} aria-label={`Fuseau horaire : ${label(value)}`}>{label(value)}</Button></PopoverTrigger><PopoverContent className="w-72 max-w-[90vw] p-3"><label className="text-sm">Rechercher une ville<input className="my-2 w-full rounded border p-2" value={search} onChange={e=>setSearch(e.target.value)}/></label><div className="max-h-64 overflow-auto" aria-label="Fuseaux horaires">{matches.map(zone=><Button className="w-full justify-start" variant="ghost" aria-pressed={zone===value} key={zone} onClick={()=>{onChange(zone);setOpen(false);setSearch('');}}>{label(zone)}</Button>)}{!matches.length&&<p>Aucune ville trouvée.</p>}</div></PopoverContent></Popover><small>La valeur initiale suit votre appareil. Elle détermine les jours de votre planning.</small></div>;
}
