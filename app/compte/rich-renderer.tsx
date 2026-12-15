import {createElement,type ReactNode} from 'react';
import {parseRichDocument,type RichNode,type RichDocument} from '../../src/domain/rich-document';
export function RichRenderer({document,content}:{document?:RichDocument|null;content:string}){
 if(!document)return <div className="rich-prose">{content}</div>;
 let parsed:RichDocument;try{parsed=parseRichDocument(document);}catch{return <div className="rich-prose">{content}<p>Formats indisponibles. Le texte reste lisible.</p></div>;}
 const render=(n:RichNode,key:number):ReactNode=>{
  if(n.type==='text'){let result:ReactNode=n.text;for(const m of n.marks??[])result=createElement(m.type==='link'?'a':({bold:'strong',italic:'em',underline:'u'}[m.type]!),m.type==='link'?{href:String(m.attrs!.href),rel:'noopener noreferrer nofollow'}:{},result);return <span key={key}>{result}</span>;}
  if(n.type==='hardBreak')return <br key={key}/>;
  const tag=({doc:'div',paragraph:'p',heading:`h${n.attrs?.level}`,bulletList:'ul',orderedList:'ol',listItem:'li',blockquote:'blockquote'})[n.type]!;
  return createElement(tag,{key,...(n.attrs?.textAlign?{style:{textAlign:n.attrs.textAlign}}:{}),...(n.type==='orderedList'?{start:n.attrs?.start}: {})},n.content?.map(render));
 };
 return <div className="rich-prose rich-reading">{render(parsed.doc,0)}</div>;
}
