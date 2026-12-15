import {expect,it} from 'vitest';
import {fromPlainText, plainText, parseRichDocument, safeLink} from '../src/domain/rich-document';
it('imports historical text without interpreting markup or losing whitespace and Unicode',()=>{
 for(const text of ['', '  Été 🌍\r\n\n# Titre\t  ', 'a\n\n\nb\n'])expect(plainText(fromPlainText(text))).toBe(text);
});
it('projects nested lists and quotes once without counting markup or URLs',()=>{
 const doc={version:1,doc:{type:'doc',content:[{type:'heading',attrs:{level:2},content:[{type:'text',text:'Titre'}]},{type:'bulletList',content:[{type:'listItem',content:[{type:'paragraph',content:[{type:'text',text:'Un',marks:[{type:'link',attrs:{href:'https://example.test',title:null}}]}]}]}]},{type:'blockquote',content:[{type:'paragraph',content:[{type:'text',text:'Deux'},{type:'hardBreak'},{type:'text',text:'Trois'}]}]}]}};
 expect(plainText(parseRichDocument(doc))).toBe('Titre\nUn\nDeux\nTrois');
});
it('rejects executable links, attributes, unknown nodes, excessive depth and text mismatch inputs',()=>{
 for(const url of ['javascript:alert(1)','data:text/html,x','//evil.test','https:\n//evil.test',' mailto:x@y.test'])expect(safeLink(url)).toBe(false);
 for(const url of ['https://example.test/a','http://example.test','mailto:a@example.test'])expect(safeLink(url)).toBe(true);
 const doc=fromPlainText('x');
 for(const node of [{type:'image',attrs:{src:'x'}},{type:'paragraph',attrs:{onclick:'x'}},{type:'text',text:'x',marks:[{type:'link',attrs:{href:'javascript:alert(1)'}}]}])expect(()=>parseRichDocument({version:1,doc:{type:'doc',content:[node]}})).toThrow();
 expect(()=>parseRichDocument({...doc,version:2})).toThrow();
 let node:any={type:'paragraph'};for(let i=0;i<30;i++)node={type:'blockquote',content:[node]};
 expect(()=>parseRichDocument({version:1,doc:{type:'doc',content:[node]}})).toThrow();
});

it('bounds list nesting without rejecting three valid levels',()=>{
 let item:any={type:'listItem',content:[{type:'paragraph',content:[{type:'text',text:'x'}]}]};
 for(let level=1;level<=4;level++){
  const list={type:'bulletList',content:[item]},doc={version:1,doc:{type:'doc',content:[list]}};
  if(level<=3)expect(()=>parseRichDocument(doc)).not.toThrow();else expect(()=>parseRichDocument(doc)).toThrow();
  item={type:'listItem',content:[{type:'paragraph'},list]};
 }
});
