'use client';
import {useEffect,useRef,useState} from 'react';
import {EditorContent,useEditor,type Editor} from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {Extension} from '@tiptap/core';
import {Plugin,TextSelection} from '@tiptap/pm/state';
import {closeHistory} from '@tiptap/pm/history';
import TextAlign from '@tiptap/extension-text-align';
import {Button} from '@/components/ui/button';
import {fromPlainText,parseRichDocument,plainText,safeLink,type RichDocument} from '../../src/domain/rich-document';

// Parse pasted HTML inertly, then let the editor's closed schema interpret formatting.
function cleanPaste(html:string):string {
 const doc=new DOMParser().parseFromString(html,'text/html');
 doc.querySelectorAll('script,style,iframe,object,embed,svg,math,template,form,input,button,img,video,audio').forEach(n=>n.remove());
 doc.body.querySelectorAll('*').forEach(el=>{for(const a of Array.from(el.attributes)){
  if(a.name==='href'&&el.tagName==='A'&&safeLink(a.value))continue;
  if(a.name==='style'){const align=(el as HTMLElement).style.textAlign;el.removeAttribute('style');if(['left','center','right','justify'].includes(align))el.setAttribute('style',`text-align:${align}`);continue;}
  if(a.name==='start'&&el.tagName==='OL'&&/^[1-9]\d{0,5}$/.test(a.value))continue;
  el.removeAttribute(a.name);
 }});
 return doc.body.innerHTML;
}
export function RichEditor({autoFocus=false,resetKey,content,document:richDocument,onChange,readOnly,chapterId,pending,onReady}:{autoFocus?:boolean;resetKey:number;content:string;document?:RichDocument|null;onChange:(text:string,document:RichDocument)=>void;readOnly:boolean;chapterId:string;pending:boolean;onReady?:(editor:Editor)=>void}){
 const change=useRef(onChange);change.current=onChange;
 const [more,setMore]=useState(false),[error,setError]=useState('');
 const [href,setHref]=useState(''),[linkText,setLinkText]=useState('');
 const dialog=useRef<HTMLDialogElement>(null),linkButton=useRef<HTMLButtonElement>(null);
 const toolbar=useRef<HTMLDivElement>(null);
 const incoming=JSON.stringify(richDocument??fromPlainText(content));
 const appliedReset=useRef(-1);
 const focusedOnce=useRef(false);
 const editor=useEditor({immediatelyRender:false,shouldRerenderOnTransaction:true,
  extensions:[Extension.create({name:'documentBoundary',addProseMirrorPlugins(){return [new Plugin({filterTransaction:tr=>{
   if(!tr.docChanged)return true;
   try{parseRichDocument({version:1,doc:tr.doc.toJSON()});return true;}catch{queueMicrotask(()=>setError('Cette action dépasse les limites du document. Votre texte précédent est conservé.'));return false;}
  }})];}}),StarterKit.configure({heading:{levels:[1,2,3]},trailingNode:false,code:false,codeBlock:false,strike:false,horizontalRule:false,
   link:{openOnClick:false,autolink:false,linkOnPaste:false,isAllowedUri:url=>safeLink(url)}}),TextAlign.configure({types:['heading','paragraph']})],
  content:(richDocument??fromPlainText(content)).doc,
  enableInputRules:false,
  editorProps:{handleKeyDown:(view,event)=>{
   if((event.ctrlKey||event.metaKey)&&['Home','End'].includes(event.key)){
    const {doc,selection}=view.state;const edge=event.key==='Home'?TextSelection.atStart(doc):TextSelection.atEnd(doc);
    view.dispatch(view.state.tr.setSelection(event.shiftKey?TextSelection.create(doc,selection.anchor,edge.head):edge).scrollIntoView());return true;
   }return false;
  },scrollMargin:12,scrollThreshold:12,attributes:{role:'textbox','aria-label':'Texte du chapitre','aria-multiline':'true','data-editor-chapter':chapterId,class:'rich-prose'},transformPastedHTML:cleanPaste},
  onUpdate:({editor})=>{try {const next=parseRichDocument({version:1,doc:editor.getJSON()});change.current(plainText(next),next);setError('');}catch {setError('Document invalide. Exportez votre texte avant de recharger.');}},
 });
 useEffect(()=>{if(!editor)return;onReady?.(editor);},[editor]);
 useEffect(()=>{
  if(!editor)return;editor.setEditable(!readOnly,false);
  if(readOnly||!autoFocus||focusedOnce.current)return;
  const frame=requestAnimationFrame(()=>{if(!editor.isDestroyed){editor.view.focus();focusedOnce.current=true;}});
  return ()=>cancelAnimationFrame(frame);
 },[editor,readOnly,autoFocus]);
 useEffect(()=>{if(!editor)return;editor.view.dom.dataset.pending=String(pending);},[editor,pending]);
 useEffect(()=>{if(!editor||appliedReset.current===resetKey)return;appliedReset.current=resetKey;
  if(JSON.stringify({version:1,doc:editor.getJSON()})!==incoming)editor.chain().command(({tr})=>{tr.setMeta('addToHistory',false);closeHistory(tr);return true;}).setContent(JSON.parse(incoming).doc,{emitUpdate:false}).run();
 },[editor,resetKey]);
 if(!editor)return <p>Chargement de l’éditeur…</p>;
 const command=(fn:()=>void)=>{editor.view.dispatch(closeHistory(editor.state.tr));fn();editor.view.dispatch(closeHistory(editor.state.tr));editor.commands.focus();};
 const markState=(name:string):boolean|'mixed'=>{
  const {from,to,empty}=editor.state.selection;if(empty)return editor.isActive(name);
  let yes=false,no=false;editor.state.doc.nodesBetween(from,to,n=>{if(n.isText){if(n.marks.some(m=>m.type.name===name))yes=true;else no=true;}});
  return yes&&no?'mixed':yes;
 };
 const styles=new Set<string>(),aligns=new Set<string>();editor.state.doc.nodesBetween(editor.state.selection.from,editor.state.selection.to,n=>{if(n.isTextblock){styles.add(n.type.name==='heading'?String(n.attrs.level):'paragraph');aligns.add(n.attrs.textAlign??'left');}});
 const style=styles.size>1?'mixed':Array.from(styles)[0]??'paragraph';
 const align=aligns.size>1?'mixed':Array.from(aligns)[0]??'left';
 const openLink=()=>{setHref(editor.getAttributes('link').href??'');setLinkText(editor.state.doc.textBetween(editor.state.selection.from,editor.state.selection.to,'\n'));setError('');dialog.current?.showModal();};
 const closeLink=()=>{dialog.current?.close();linkButton.current?.focus();};
 const applyLink=()=>{if(!safeLink(href)||!linkText.trim()){setError('Saisissez un texte et une adresse http, https ou mailto valide.');return;}
  if(editor.state.selection.empty||linkText!==editor.state.doc.textBetween(editor.state.selection.from,editor.state.selection.to,'\n'))editor.chain().insertContentAt({from:editor.state.selection.from,to:editor.state.selection.to},{type:'text',text:linkText,marks:[...(editor.state.doc.nodeAt(editor.state.selection.from)?.marks??[]).filter(m=>m.type.name!=='link').map(m=>m.toJSON()),{type:'link',attrs:{href}}]}).run();
  else editor.chain().extendMarkRange('link').setLink({href}).run();
  dialog.current?.close();editor.commands.focus();setError('');
 };
 const action=(label:string,fn:()=>void,pressed?:boolean|'mixed',disabled=false)=><Button type="button" variant="outline" tabIndex={-1} aria-label={label} title={label} aria-pressed={pressed} disabled={readOnly||disabled} onMouseDown={e=>e.preventDefault()} onClick={()=>command(fn)}>{label}</Button>;
 return <div className="rich-editor">
 <div ref={toolbar} className="rich-toolbar" role="toolbar" aria-label="Mise en forme du manuscrit" onKeyDown={e=>{
  if(e.key==='Escape'&&more){e.preventDefault();e.stopPropagation();setMore(false);toolbar.current?.querySelector<HTMLButtonElement>('.rich-more-toggle')?.focus();return;}
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  const items=Array.from(toolbar.current!.querySelectorAll<HTMLButtonElement|HTMLSelectElement>('button:not(:disabled), select:not(:disabled)')).filter(el=>el.getClientRects().length);
  const at=items.indexOf(e.target as HTMLButtonElement);if(at<0)return;e.preventDefault();items[e.key==='Home'?0:e.key==='End'?items.length-1:(at+(e.key==='ArrowRight'?1:-1)+items.length)%items.length]?.focus();
 }}>
 <select aria-label="Style du texte" value={style} disabled={readOnly} onChange={e=>command(()=>{const value=e.target.value;if(value==='paragraph')editor.chain().setParagraph().run();else editor.chain().setHeading({level:Number(value) as 1|2|3}).run();})}>
 {style==='mixed'&&<option value="mixed">Styles variés</option>}<option value="paragraph">Texte</option><option value="1">Titre 1</option><option value="2">Titre 2</option><option value="3">Titre 3</option></select>
 <Button type="button" variant="outline" tabIndex={-1} aria-label="Gras" title="Gras (Ctrl/Cmd+B)" aria-pressed={markState('bold')} disabled={readOnly} onMouseDown={e=>e.preventDefault()} onClick={()=>command(()=>editor.chain().toggleBold().run())}><b>G</b></Button>
 <Button type="button" variant="outline" tabIndex={-1} aria-label="Italique" title="Italique (Ctrl/Cmd+I)" aria-pressed={markState('italic')} disabled={readOnly} onMouseDown={e=>e.preventDefault()} onClick={()=>command(()=>editor.chain().toggleItalic().run())}><i>I</i></Button>
 <Button type="button" variant="outline" tabIndex={-1} aria-label="Souligné" title="Souligné (Ctrl/Cmd+U)" aria-pressed={markState('underline')} disabled={readOnly} onMouseDown={e=>e.preventDefault()} onClick={()=>command(()=>editor.chain().toggleUnderline().run())}><u>S</u></Button>
 <Button type="button" variant="outline" className="rich-more-toggle" tabIndex={-1} aria-expanded={more} onClick={()=>setMore(!more)}>Plus</Button>
 <div className={`rich-secondary ${more?'is-open':''}`}>
 {action('Liste à puces',()=>editor.chain().toggleBulletList().run(),editor.isActive('bulletList'))}
 {action('Liste numérotée',()=>editor.chain().toggleOrderedList().run(),editor.isActive('orderedList'))}
 {action('Citation',()=>editor.chain().toggleBlockquote().run(),editor.isActive('blockquote'))}
 <Button ref={linkButton} type="button" variant="outline" tabIndex={-1} disabled={readOnly} onMouseDown={e=>e.preventDefault()} onClick={openLink}>Lien</Button>
 <select tabIndex={-1} aria-label="Alignement" value={align} disabled={readOnly} onChange={e=>command(()=>editor.chain().setTextAlign(e.target.value).run())}>
 {align==='mixed'&&<option value="mixed">Alignements variés</option>}{[['left','Gauche'],['center','Centré'],['right','Droite'],['justify','Justifié']].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>
 {action('Annuler',()=>editor.chain().undo().run(),undefined,!editor.can().undo())}{action('Rétablir',()=>editor.chain().redo().run(),undefined,!editor.can().redo())}
 </div></div>
 <EditorContent editor={editor} onClick={event=>{const target=event.target as HTMLElement;if(!readOnly&&target.closest('a')){event.preventDefault();const pos=editor.view.posAtCoords({left:event.clientX,top:event.clientY})?.pos;if(pos!==undefined)editor.chain().setTextSelection(pos).extendMarkRange('link').run();openLink();}}}/>
 {error&&!dialog.current?.open&&<p role="alert">{error}</p>}
 <dialog ref={dialog} className="rich-link-dialog" aria-label="Modifier le lien" onCancel={e=>{e.preventDefault();closeLink();}} onKeyDown={e=>{e.stopPropagation();if(e.key==='Enter'&&e.target instanceof HTMLInputElement&&!e.nativeEvent.isComposing){e.preventDefault();applyLink();}}}>
 <h4>Modifier le lien</h4><label>Texte du lien<input value={linkText} onChange={e=>setLinkText(e.target.value)}/></label>
 <label>Adresse du lien<input autoFocus type="text" inputMode="url" value={href} onChange={e=>setHref(e.target.value)}/></label>
 {error&&<p role="alert">{error}</p>}
 <div className="action-row"><Button type="button" onClick={applyLink}>Appliquer le lien</Button><Button type="button" variant="outline" onClick={()=>{editor.chain().extendMarkRange('link').unsetLink().run();dialog.current?.close();editor.commands.focus();}}>Retirer le lien</Button><Button type="button" variant="outline" onClick={closeLink}>Annuler le lien</Button></div>
 </dialog></div>;
}
