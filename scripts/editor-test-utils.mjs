import {expect} from '@playwright/test';
// Canonical DOM text, including empty paragraphs and hard breaks, without list markers.
export async function expectEditorText(locator,expected){
 await expect(locator).toHaveAttribute('contenteditable','true');
 await expect.poll(()=>locator.evaluate(root=>{
  const read=node=>{if(node.nodeType===Node.TEXT_NODE)return node.textContent;if(!(node instanceof Element))return '';if(node.tagName==='BR')return node.classList.contains('ProseMirror-trailingBreak')?'':'\n';
   return Array.from(node.childNodes).map(read).join(['DIV','UL','OL','LI','BLOCKQUOTE'].includes(node.tagName)?'\n':'');};
  return read(root);
 })).toBe(expected);
}
// Use real editor keyboard selection. DOM-only fill on a blurred ProseMirror view
// can replace a different range from the editor's logical selection.
export async function fillEditor(locator,text){
 await expect(locator).toHaveAttribute('contenteditable','true');
 await locator.focus();await locator.press('ControlOrMeta+a');await locator.page().keyboard.insertText(text);
}
