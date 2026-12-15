export type RichNode = { type: string; text?: string; attrs?: Record<string, unknown>; marks?: {type:string;attrs?:Record<string,unknown>}[]; content?: RichNode[] };
export type RichDocument = {version:1;doc:RichNode};
export function safeLink(url:string):boolean {
  if (!url || url.length>2048 || /[\s\u0000-\u001f\u007f]/u.test(url)) return false;
  try { const u=new URL(url); return (['http:','https:'].includes(u.protocol)&&!!u.hostname) || (u.protocol==='mailto:'&&!!u.pathname); } catch {return false;}
}
// One paragraph per LF preserves empty lines and CR characters in historical text.
export function fromPlainText(text:string):RichDocument {
  return {version:1,doc:{type:'doc',content:text.split('\n').map(line=>({type:'paragraph',...(line?{content:[{type:'text',text:line}]}:{})}))}};
}
export function plainText(value:RichDocument):string {
  const visit=(n:RichNode):string=> n.type==='text'?n.text!:n.type==='hardBreak'?'\n':
    (n.content??[]).map(visit).join(['paragraph','heading'].includes(n.type)?'':'\n');
  return visit(value.doc);
}
export function parseRichDocument(value:unknown):RichDocument {
  const fail=():never=>{throw new Error('INVALID_RICH_DOCUMENT');};
  const object=(v:unknown):Record<string,any>=> v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,any>:fail();
  const keys=(v:Record<string,any>,allowed:string[])=>{if(Object.keys(v).some(k=>!allowed.includes(k)))fail();};
  const root=object(value);keys(root,['version','doc']);if(root.version!==1)fail();
  let count=0;
  const walk=(raw:unknown,depth:number,parent:string,listDepth=0):RichNode=>{
    if(depth>12||++count>50000)fail();
    const n=object(raw);keys(n,['type','text','attrs','marks','content']);
    const inline=['text','hardBreak'];const blocks=['paragraph','heading','blockquote','bulletList','orderedList'];
    const allowed=parent==='root'?['doc']:['paragraph','heading'].includes(parent)?inline:['bulletList','orderedList'].includes(parent)?['listItem']:blocks;
    if(!allowed.includes(n.type))fail();
    if(['bulletList','orderedList'].includes(n.type)&&++listDepth>3)fail();
    const attrs=object(n.attrs??{});
    if(n.type==='heading'){keys(attrs,['level','textAlign']);if(![1,2,3].includes(attrs.level))fail();}
    else if(n.type==='paragraph')keys(attrs,['textAlign']);
    else if(n.type==='orderedList'){keys(attrs,['start','type']);if(attrs.start!==undefined&&(!Number.isSafeInteger(attrs.start)||attrs.start<1||attrs.start>1000000))fail();if(attrs.type!=null&&attrs.type!=='1')fail();}
    else keys(attrs,[]);
    if(attrs.textAlign!=null&&!['left','center','right','justify'].includes(attrs.textAlign))fail();
    if(n.type==='text'){if(typeof n.text!=='string'||!n.text||n.content!==undefined)fail();}
    else if(n.text!==undefined)fail();
    if(n.marks!==undefined){
      if(n.type!=='text'||!Array.isArray(n.marks)||n.marks.length>4)fail();
      const used=new Set();
      for(const m0 of n.marks){const m=object(m0);keys(m,['type','attrs']);if(!['bold','italic','underline','link'].includes(m.type)||used.has(m.type))fail();used.add(m.type);
        const a=object(m.attrs??{});if(m.type==='link'){keys(a,['href','target','rel','class','title']);if(typeof a.href!=='string'||!safeLink(a.href))fail();if(a.target!=null&&!['_blank','_self'].includes(a.target))fail();if(a.rel!=null&&a.rel!=='noopener noreferrer nofollow')fail();if(a.class!=null||(a.title!=null&&(typeof a.title!=='string'||a.title.length>500)))fail();}else keys(a,[]);
      }
    }
    if(inline.includes(n.type)){if(n.content!==undefined)fail();}
    else {if(n.content!==undefined&&!Array.isArray(n.content))fail();const children=n.content??[];
      if(!['paragraph','heading'].includes(n.type)&&!children.length)fail();
      if(n.type==='listItem'&&children[0]?.type!=='paragraph')fail();
      children.forEach((c:unknown)=>walk(c,depth+1,n.type,listDepth));
    }
    return n as RichNode;
  };
  const result={version:1 as const,doc:walk(root.doc,0,'root')};
  if(plainText(result).length>500000||JSON.stringify(result).length>1500000)fail();
  return result;
}
