'use client';
import { useId, useState } from 'react';
import { format, isValid, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { CalendarIcon } from 'lucide-react';
import { Calendar } from '@/components/ui/calendar';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { displayDate } from '@/lib/dates';
export function DatePicker({ label, value, onChange, disabled, error }: {label: string; value: string; onChange: (value: string) => void; disabled?: boolean; error?: string}) {
 const errorId=useId();
 const [open,setOpen]=useState(false);
 const parsed = value ? parseISO(value) : undefined;
 return <div className="date-field"><span>{label}</span><Popover open={open} onOpenChange={setOpen}>
 <PopoverTrigger asChild><Button type="button" variant="outline" disabled={disabled} aria-invalid={!!error} aria-describedby={error?errorId:undefined} aria-label={`${label} : ${value ? displayDate(value) : 'aucune date choisie'}`} className="w-full justify-between">{value ? displayDate(value) : 'Choisir une date'}<CalendarIcon className="size-4"/></Button></PopoverTrigger>
 <PopoverContent className="w-auto p-0" align="start"><Calendar mode="single" locale={fr} labels={{labelNext:()=>'Mois suivant',labelPrevious:()=>'Mois précédent',labelDayButton:(date,modifiers)=>`${format(date,'EEEE d MMMM yyyy',{locale:fr})}${modifiers.today?', aujourd’hui':''}${modifiers.selected?', sélectionné':''}`}} weekStartsOn={1} selected={parsed && isValid(parsed) ? parsed : undefined} defaultMonth={parsed && isValid(parsed) ? parsed : undefined} onSelect={date=>{onChange(date?format(date,'yyyy-MM-dd'):'');setOpen(false);}}/><Button type="button" variant="ghost" className="m-2" onClick={()=>{onChange('');setOpen(false);}}>Effacer la date</Button></PopoverContent>
 </Popover>{error&&<p id={errorId} role="alert">{error}</p>}</div>;
}
