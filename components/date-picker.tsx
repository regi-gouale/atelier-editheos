'use client';
import { useState } from 'react';
import { format, isValid, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { CalendarIcon } from 'lucide-react';
import { Calendar } from '@/components/ui/calendar';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { displayDate } from '@/lib/dates';
export function DatePicker({ label, value, onChange, disabled }: {label: string; value: string; onChange: (value: string) => void; disabled?: boolean}) {
 const [open,setOpen]=useState(false);
 const parsed = value ? parseISO(value) : undefined;
 return <div className="date-field"><span>{label}</span><Popover open={open} onOpenChange={setOpen}>
 <PopoverTrigger asChild><Button type="button" variant="outline" disabled={disabled} aria-label={`${label} : ${value ? displayDate(value) : 'aucune date choisie'}`} className="w-full justify-between">{value ? displayDate(value) : 'Choisir une date'}<CalendarIcon className="size-4"/></Button></PopoverTrigger>
 <PopoverContent className="w-auto p-0" align="start"><Calendar mode="single" locale={fr} weekStartsOn={1} selected={parsed && isValid(parsed) ? parsed : undefined} defaultMonth={parsed && isValid(parsed) ? parsed : undefined} onSelect={date=>{onChange(date?format(date,'yyyy-MM-dd'):'');setOpen(false);}}/><Button type="button" variant="ghost" className="m-2" onClick={()=>{onChange('');setOpen(false);}}>Effacer la date</Button></PopoverContent>
 </Popover></div>;
}
