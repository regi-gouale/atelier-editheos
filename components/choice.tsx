'use client';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
export function Choice({label,value,onChange,options,disabled}:{label:string;value:string;onChange:(value:string)=>void;options:string[];disabled?:boolean}) {
 return <Select value={value||'__unset'} onValueChange={v=>onChange(v==='__unset'?'':v)} disabled={disabled}><SelectTrigger aria-label={label} className="w-full"><SelectValue placeholder="À définir"/></SelectTrigger><SelectContent><SelectItem value="__unset">À définir</SelectItem>{[...new Set([...options,...(value?[value]:[])])].map(option=><SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent></Select>;
}
