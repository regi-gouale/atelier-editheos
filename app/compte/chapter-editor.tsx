'use client';
import {Maximize2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { z } from 'zod';
import type {Editor} from '@tiptap/react';
import {RichEditor} from './rich-editor';
import {RichRenderer} from './rich-renderer';
import {fromPlainText,parseRichDocument,plainText,type RichDocument} from '../../src/domain/rich-document';
const richSchema=z.unknown().transform((value,ctx)=>{try{return parseRichDocument(value);}catch{ctx.addIssue({code:'custom',message:'Document invalide'});return z.NEVER;}});
// pendingContent preserves the exact in-flight command while content keeps newer typing.
const recoverySchema = z.object({ content: z.string(), revision: z.number().int().nonnegative().nullable(), mutationId: z.string().uuid().nullable(), pendingContent: z.string().optional(), richDocument: richSchema.nullable().optional(), pendingRichDocument: richSchema.nullable().optional() }).strict().refine(v => !v.mutationId || v.revision !== null).refine(v=>(!v.richDocument||plainText(v.richDocument)===v.content)&&(!v.pendingRichDocument||plainText(v.pendingRichDocument)===v.pendingContent));
type Draft = z.infer<typeof recoverySchema>;
const localMessage = 'Brouillon sur cet appareil — à enregistrer';
const storageMessage = 'Copie locale indisponible. Gardez cet onglet ouvert.';
export default function ChapterEditor({ userId, spaceId, chapterId, title, active = false, focusOnLoad = false, onSaved }: { userId: string; spaceId: string; chapterId: string; title: string; active?: boolean; focusOnLoad?: boolean; onSaved?: () => void }) {
  const key = `atelier.chapter.${userId}.${spaceId}.${chapterId}`;
  const url = `/api/v1/projects/${spaceId}/chapters/${chapterId}`;
  const [draft, setDraft] = useState<Draft>({ content: '', revision: null, mutationId: null });
  const latest = useRef(draft);
  const [resetKey,setResetKey]=useState(0);
  const changed = useRef(false);
  const field = useRef<HTMLElement|null>(null);
  const editorRef=useRef<Editor|null>(null);
  const [concentrated,setConcentrated]=useState(false);
  const concentrationButton=useRef<HTMLButtonElement>(null);
  const [current, setCurrent] = useState<{ content: string; revision: number; richDocument?:RichDocument|null } | null>(null);
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [local, setLocal] = useState(true);
  const [blockedRecovery,setBlockedRecovery]=useState<string|null>(null);
  const [recoveryExported,setRecoveryExported]=useState(false);
  const [message, setMessage] = useState('Chargement du texte…');
  const lock = useRef(false);
  function update(next: Draft, reset=false) { latest.current = next; setDraft(next); if(reset)setResetKey(v=>v+1); }
  function remember(next: Draft, reset=false) {
    update(next,reset); changed.current=true; setDirty(true);
    // Keep this tab's copy before updating the shared fallback: another tab may write later.
    try { sessionStorage.setItem(key, JSON.stringify(next)); localStorage.setItem(key, JSON.stringify(next)); setLocal(true); return true; }
    catch { setLocal(false); return false; }
  }
  useEffect(() => {
    let saved:string|null=null;
    try {
      saved = sessionStorage.getItem(key) ?? localStorage.getItem(key);
      if (saved) { const restored = recoverySchema.parse(JSON.parse(saved)); setOpen(true); const protectedCopy = remember(restored,true); setMessage(restored.mutationId ? 'Confirmation de l’enregistrement indisponible. Votre saisie est conservée.' : protectedCopy ? localMessage : storageMessage); }
    } catch { if(saved){changed.current=true;setDirty(true);setOpen(true);setBlockedRecovery(saved);setMessage('Brouillon incompatible. Exportez la copie de récupération avant de choisir la version enregistrée.');}else{setLocal(false);setMessage(storageMessage);} }
  }, [key]);
  useEffect(() => {
    if (!dirty) return;
    const protect = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', protect);
    return () => window.removeEventListener('beforeunload', protect);
  }, [dirty]);
  useEffect(() => { if (active && !open && !latest.current.mutationId && !changed.current) void load(); }, [active, key]);
  useEffect(() => {
    const viewport = window.visualViewport;
    const fit = () => {
      const element = field.current;
      if (!element || !active) return;
      const height = viewport?.height ?? window.innerHeight;
      if(document.activeElement===element && element.getBoundingClientRect().top+94>height)element.closest('.writing-surface')?.scrollIntoView({block:'start'});
      const top = element.getBoundingClientRect().top;
      element.style.height = `${Math.max(94, height - Math.max(0, top) - 16)}px`;
      if(document.activeElement===element)requestAnimationFrame(()=>{const editor=editorRef.current;if(editor&&!editor.isDestroyed&&document.activeElement===element)editor.view.dispatch(editor.state.tr.scrollIntoView());});

    };
    fit(); viewport?.addEventListener('resize', fit); window.addEventListener('resize', fit);
    return () => {viewport?.removeEventListener('resize', fit);window.removeEventListener('resize', fit);};
  }, [active, open, message]);
  useEffect(()=>{
    if(!concentrated)return;
    const nodes:{el:HTMLElement;inert:boolean}[]=[];
    let branch:HTMLElement|null|undefined=concentrationButton.current?.closest('form');
    while(branch&&branch.parentElement){for(const sibling of Array.from(branch.parentElement.children))if(sibling!==branch&&sibling instanceof HTMLElement){nodes.push({el:sibling,inert:sibling.inert});sibling.inert=true;}if(branch.parentElement===document.body)break;branch=branch.parentElement;}
    const overflow=document.body.style.overflow;document.body.style.overflow='hidden';
    return ()=>{nodes.forEach(({el,inert})=>el.inert=inert);document.body.style.overflow=overflow;};
  },[concentrated]);
  async function load(compare = false) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setOpen(true);
    try {
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) throw new Error();
      const value = z.object({ content: z.string(), revision: z.number().int().nonnegative(), richDocument:richSchema.nullable().optional() }).parse(await response.json());
      if (compare) { setCurrent(value); setMessage('Comparez les deux textes avant de choisir.'); }
      else if (!changed.current && !latest.current.mutationId) { update({ ...value, mutationId: null },true); setMessage('Enregistré en ligne'); }
    } catch { setMessage('Texte indisponible. Vérifiez votre session et réessayez.'); }
    finally { lock.current = false; setBusy(false); }
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (lock.current || latest.current.revision === null) return;
    lock.current = true; setBusy(true); setSaving(true); setCurrent(null);
    const next = { ...latest.current, mutationId: latest.current.mutationId ?? crypto.randomUUID(), pendingContent: latest.current.pendingContent ?? latest.current.content, pendingRichDocument: latest.current.mutationId ? latest.current.pendingRichDocument : (latest.current.richDocument ?? fromPlainText(latest.current.content)) };
    remember(next); setMessage('Enregistrement en cours…');
    try {
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mutationId: next.mutationId, expectedRevision: next.revision, content: next.pendingContent, ...(next.pendingRichDocument?{richDocument:next.pendingRichDocument}:{}) }) });
      if (!response.ok) {
        if ([400, 409, 412, 413, 422].includes(response.status)) {
          remember({ content: latest.current.content, richDocument:latest.current.richDocument, revision: null, mutationId: null });
          setMessage([413,422].includes(response.status) ? 'Le texte dépasse la limite autorisée. Votre saisie est conservée. Copiez le texte ou comparez avant de le réduire.' : 'Enregistrement refusé ou version périmée. Votre texte est conservé. Comparez la version enregistrée.');
        } else setMessage(response.status === 401 ? 'Session expirée. Reconnectez-vous pour reprendre.' : 'Confirmation de l’enregistrement indisponible. Votre saisie est conservée.');
        return;
      }
      const receipt = z.object({revision:z.number().int().nonnegative()}).parse(await response.json());
      const confirmed = { content: latest.current.content, richDocument:latest.current.richDocument, revision: receipt.revision, mutationId: null };
      if (confirmed.content !== next.pendingContent || JSON.stringify(confirmed.richDocument??fromPlainText(confirmed.content))!==JSON.stringify(next.pendingRichDocument??fromPlainText(next.pendingContent))) { setMessage(remember(confirmed) ? localMessage : storageMessage); }
      else {
        update(confirmed); changed.current=false; setDirty(false); setMessage('Enregistré en ligne');
        try { if(localStorage.getItem(key)===JSON.stringify(next))localStorage.removeItem(key); sessionStorage.removeItem(key); } catch { setLocal(false); }
      }
      onSaved?.();
    } catch { setMessage('Confirmation de l’enregistrement indisponible. Votre saisie est conservée.'); }
    finally { lock.current = false; setBusy(false); setSaving(false); }
  }
  function choose(server: boolean) {
    if (!current || (blockedRecovery&&!recoveryExported)) return;
    setBlockedRecovery(null);
    const protectedCopy = remember({ content: server ? current.content : latest.current.content, richDocument:server?current.richDocument:latest.current.richDocument, revision: current.revision, mutationId: null },true); setCurrent(null); setMessage(protectedCopy ? localMessage : storageMessage);requestAnimationFrame(()=>field.current?.focus({preventScroll:true}));
  }
  function download(rich=false) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([rich?JSON.stringify(latest.current.richDocument??fromPlainText(latest.current.content),null,2):latest.current.content], { type: rich?'application/json':'text/plain;charset=utf-8' }));
    link.download = rich?'chapitre-riche-v1.json':'chapitre-brouillon.txt'; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  if (!open) return <Button variant="outline" type="button" onClick={() => load()}>Écrire : {title || 'Chapitre sans titre'}</Button>;
  return <form className={`manuscript ${concentrated?'is-concentrated':''}`} onKeyDown={e=>{if(e.key==='Escape'&&concentrated){setConcentrated(false);requestAnimationFrame(()=>concentrationButton.current?.focus());}}} onSubmit={save} aria-label={`Texte : ${title || 'Chapitre sans titre'}`}>
    <div className="concentration-heading" hidden={!concentrated}><span>{title||'Chapitre sans titre'}</span><Button ref={concentrated?concentrationButton:undefined} variant="outline" type="button" aria-pressed={concentrated} onClick={()=>{setConcentrated(!concentrated);requestAnimationFrame(()=>concentrationButton.current?.focus());}}>{concentrated?'Quitter la concentration':'Concentration'}</Button></div>
    <div className="writing-surface" hidden={!!current}>
      <div className="save-bar">{!concentrated&&<Button ref={concentrationButton} variant="outline" type="button" className="focus-entry" aria-label="Concentration" title="Concentration" onClick={()=>{setConcentrated(true);requestAnimationFrame(()=>concentrationButton.current?.focus());}}><Maximize2 aria-hidden="true"/></Button>}<p role="status">{message}</p><Button disabled={busy || draft.revision === null || !!blockedRecovery} type="submit">{saving ? 'Enregistrement…' : draft.mutationId ? 'Reprendre la sauvegarde' : 'Enregistrer'}</Button></div>
      <RichEditor autoFocus={focusOnLoad} resetKey={resetKey} chapterId={chapterId} pending={!!draft.mutationId} content={draft.content} document={draft.richDocument} readOnly={!!blockedRecovery||(busy&&!saving)} onReady={editor=>{editorRef.current=editor;field.current=editor.view.dom;}} onChange={(content,richDocument)=>{
        const protectedCopy=remember({...latest.current,content,richDocument});
        if(!latest.current.mutationId)setMessage(protectedCopy?localMessage:storageMessage);
      }}/>

    </div>
    {blockedRecovery&&<Button variant="outline" type="button" onClick={()=>{const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([blockedRecovery],{type:'application/json'}));link.download='chapitre-copie-incompatible.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);setRecoveryExported(true);}}>Exporter la copie de récupération</Button>}
    {!local && dirty && message!==storageMessage && <p role="alert">{storageMessage}</p>}
    <details hidden={!!current}><summary>Copies et aide à la sauvegarde</summary><p>Le quota découverte de 2 000 mots est partagé entre les chapitres. Seul le texte confirmé est compté dans la progression.</p><p>Chaque onglet conserve sa saisie au rechargement. Avant de fermer des onglets contenant des textes différents, exportez chaque texte.</p><div className="action-row">
      <Button variant="outline" type="button" onClick={()=>download()}>Exporter le texte</Button><Button variant="outline" type="button" onClick={()=>download(true)}>Exporter le document riche</Button>
      <Button variant="outline" type="button" onClick={async()=>{try{await navigator.clipboard.writeText(latest.current.content);}catch{setMessage('Copie impossible. Sélectionnez le texte ou exportez-le.');}}}>Copier le texte</Button>
      {!draft.mutationId && <Button variant="outline" type="button" disabled={busy} onClick={() => load(true)}>Comparer la version enregistrée</Button>}
    </div></details>
    {draft.revision===null&&!busy&&!current&&<Button variant="outline" type="button" onClick={()=>load(true)}>Comparer la version enregistrée</Button>}
    {current && <div><h5>Version enregistrée à comparer</h5><RichRenderer content={current.content} document={current.richDocument}/><Button variant="outline" type="button" disabled={!!blockedRecovery} onClick={() => choose(false)}>Conserver mon texte sur cette version</Button><Button variant="outline" type="button" disabled={!!blockedRecovery&&!recoveryExported} onClick={() => choose(true)}>Utiliser le texte enregistré</Button></div>}
  </form>;
}
