import {expectEditorText,fillEditor} from './editor-test-utils.mjs';
import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
if(process.env.TEST_SCREENSHOTS_DIR)await mkdir(process.env.TEST_SCREENSHOTS_DIR,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const failures=[];
for(const scenario of ['layout-320','layout-390','layout-1440','focus','create','typing','progress','comparison','typing-lost','storage','create-service','short-height','other-tab']){
 if(process.env.TEST_SCENARIOS&&!process.env.TEST_SCENARIOS.split(',').includes(scenario))continue;
 const width=Number(scenario.split('-')[1])||390;
 const context=await browser.newContext({viewport:{width,height:width===320?740:844}});
 let content='Été\n\nLa mer.',revision=1,posts=0,release,failProgress=false;const commands=[];let projectFailure=scenario==='create-service',chapterFailure=scenario==='create-service';
 let projects=scenario.startsWith('create')?[]:[{spaceId:'book',title:'Livre test',timeZone:'UTC'}];
 const chapters=scenario.startsWith('create')?[]:[{chapterId:'one',title:'Un très long titre de chapitre sur deux lignes',objective:'',ideas:[],targetWords:null}];
 await context.route('**/api/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;
  const reply=(status,body)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
  if(req.method()==='POST'){
   const c=req.postDataJSON();posts++;commands.push(c);
   if(path==='/api/v1/projects'){if(projectFailure){projectFailure=false;return reply(503,{});}projects=[{spaceId:'book',title:c.title,timeZone:c.timeZone}];return reply(200,{spaceId:'book'});}
   if(path.endsWith('/chapters')){if(chapterFailure){chapterFailure=false;return reply(503,{});}chapters.push({chapterId:'one',title:c.title,objective:'',ideas:[],targetWords:null});return reply(200,{chapterId:'one',bookRevision:++revision});}
   if(path.endsWith('/one')){if((scenario.startsWith('typing')||scenario==='other-tab')&&posts===1){await new Promise(r=>release=r);if(scenario==='typing-lost')return route.abort();}content=c.content;return reply(200,{revision:++revision});}
  }
  if(path==='/api/v1/me')return reply(200,{userId:'ux111',name:'Auteur test',email:'ux111@example.test'});
  if(path==='/api/v1/projects')return reply(200,{projects});
  if(path.endsWith('/chapters'))return reply(200,{chapters,bookRevision:revision});
  if(path.endsWith('/progress'))return reply(failProgress?503:200,{words:revision===1?70:74,targetWords:200,percent:revision===1?35:37,milestones:{firstTextAt:'2026-12-14',firstChapterAt:'2026-12-14'}});
  if(path.endsWith('/review'))return reply(200,{content,title:chapters[0].title,revision,version:0,role:'author',document:{state:'En cours',submittedRevision:null,validatedRevision:null,history:[],threads:[]}});
  if(path.endsWith('/one'))return reply(200,{content,revision});
  return reply(200,{});
 });
 const page=await context.newPage();page.setDefaultTimeout(4000);page.on('dialog',d=>d.accept());
 try{
  await page.goto((process.env.TEST_BASE_URL||'http://127.0.0.1:3010')+'/compte'+(scenario.startsWith('create')?'':'?project=book'));
  const field=page.getByRole('textbox',{name:'Texte du chapitre',exact:true});
  if(!scenario.startsWith('create'))await expectEditorText(field,content);
  if(scenario.startsWith('layout')){
   await page.evaluate(()=>scrollTo(0,0));const box=await field.boundingBox();const save=await page.getByRole('button',{name:/^Enregistrer( le texte)?$/}).boundingBox();
   console.log('MEASURE',width,JSON.stringify({field:box,save}));assert(save.y+save.height<=box.y,'save must precede text');if(width<1024){assert(box.y<=400,`field begins at ${box.y}`);assert(box.height>=240);}
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));if(process.env.TEST_SCREENSHOTS_DIR)await page.screenshot({path:`${process.env.TEST_SCREENSHOTS_DIR}/ux-${width}.png`,fullPage:true});
  }
  if(scenario==='focus'){
   const trigger=page.getByRole('button',{name:'Ouvrir ou fermer la navigation'});await trigger.focus();await page.keyboard.press('Enter');await expect(page.getByRole('button',{name:'Ouvrir ou fermer la navigation',includeHidden:true})).toHaveAttribute('aria-expanded','true');await expect(page.getByRole('dialog')).toBeVisible();await page.keyboard.press('Escape');await expect(trigger).toBeFocused();
   await page.keyboard.press('Space');await page.getByRole('button',{name:'Fermer la navigation',exact:true}).click();await expect(trigger).toBeFocused();await trigger.click();await page.locator('[data-slot=sheet-overlay]').click({position:{x:385,y:800}});await expect(trigger).toBeFocused();
  }
  if(scenario==='create'){
   await page.getByRole('button',{name:'Créer mon livre',exact:true}).click();const title=page.getByLabel('Titre du livre',{exact:true});await expect(title).toBeFocused();
   await page.getByRole('button',{name:'Créer mon projet',exact:true}).click();await expect(title).toHaveAttribute('aria-invalid','true');assert.equal(posts,0);
   await title.fill('Un livre');await page.getByRole('button',{name:'Créer mon projet',exact:true}).dblclick();await page.getByRole('button',{name:'Créer mon premier chapitre',exact:true}).click();
   const chapter=page.getByLabel('Titre du chapitre',{exact:true});await expect(chapter).toBeFocused();await page.getByRole('button',{name:'Créer le chapitre',exact:true}).click();await expect(chapter).toHaveAttribute('aria-invalid','true');assert.equal(posts,1);await chapter.fill('Début');await page.getByRole('button',{name:'Créer le chapitre',exact:true}).click();await expect(field).toBeFocused();assert.equal(posts,2);
  }
  if(scenario.startsWith('typing')){
   await fillEditor(field,'Été\n\nTexte envoyé.');await page.getByRole('button',{name:/^Enregistrer( le texte)?$/}).click();await expect(field).toBeEditable();await fillEditor(field,'Été\n\nTexte envoyé.\nSuite récente.');const selection=await field.evaluate(()=>{const s=window.getSelection();return [s?.anchorOffset,s?.focusOffset,s?.toString()];});release();
   if(scenario==='typing-lost'){
    await expect(page.getByText('Confirmation de l’enregistrement indisponible. Votre saisie est conservée.',{exact:true})).toBeVisible();await page.reload();await expectEditorText(field,'Été\n\nTexte envoyé.\nSuite récente.');await page.getByRole('button',{name:'Reprendre la sauvegarde'}).click();await expect(page.getByText('Brouillon sur cet appareil — à enregistrer',{exact:true})).toBeVisible();assert.deepEqual(commands[0],commands[1]);
   }
   await expect(page.getByText('Brouillon sur cet appareil — à enregistrer',{exact:true})).toBeVisible();await expectEditorText(field,'Été\n\nTexte envoyé.\nSuite récente.');assert.equal(content,'Été\n\nTexte envoyé.');if(scenario==='typing')assert.deepEqual(await field.evaluate(()=>{const s=window.getSelection();return [s?.anchorOffset,s?.focusOffset,s?.toString()];}),selection);
  }
  if(scenario==='progress'){
   await expect(page.getByText('70 mots enregistrés / objectif 200 mots · 35,0 %',{exact:true})).toBeVisible();await fillEditor(field,'Une carte attend Nina.');await expect(page.getByText(/70 mots enregistrés/)).toBeVisible();
   await page.getByRole('button',{name:/^Enregistrer( le texte)?$/}).click();await expect(page.getByText(/74 mots enregistrés/)).toBeVisible();failProgress=true;await fillEditor(field,'Encore');await page.getByRole('button',{name:/^Enregistrer( le texte)?$/}).click();await expect(page.getByText('Progression non actualisée',{exact:true})).toBeVisible();await expect(page.getByText('Enregistré en ligne',{exact:true})).toBeVisible();
  }
  if(scenario==='comparison'){
   await fillEditor(field,'Brouillon\n\npréservé.');await page.getByRole('button',{name:'Voir la version enregistrée',exact:true}).click();await expect(page.getByLabel('Texte examiné — sélectionnez un passage',{exact:true})).toHaveValue(content);await page.getByRole('button',{name:'Revenir à l’écriture',exact:true}).click();await expectEditorText(field,'Brouillon\n\npréservé.');await expect(field).toBeFocused();
  }
  if(scenario==='storage'){
   await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError');};});await fillEditor(field,'Mémoire\n\nconservée.');await expect(page.getByText('Copie locale indisponible. Gardez cet onglet ouvert.',{exact:true})).toBeVisible();await page.getByRole('button',{name:'Enregistrer',exact:true}).click();await expect(page.getByText('Enregistré en ligne',{exact:true})).toBeVisible();assert.equal(content,'Mémoire\n\nconservée.');
  }
  if(scenario==='create-service'){
   await page.getByRole('button',{name:'Créer mon livre',exact:true}).click();const title=page.getByLabel('Titre du livre',{exact:true});await title.fill('Livre conservé');await page.getByRole('button',{name:'Créer mon projet',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'Création impossible pour le moment'})).toBeVisible();await expect(title).toHaveValue('Livre conservé');await expect(title).toHaveAttribute('aria-invalid','false');await page.getByRole('button',{name:'Reprendre la création',exact:true}).click();assert.deepEqual(commands[0],commands[1]);
   await page.getByRole('button',{name:'Créer mon premier chapitre',exact:true}).click();const chapter=page.getByLabel('Titre du chapitre',{exact:true});await chapter.fill('Chapitre conservé');await page.getByRole('button',{name:'Créer le chapitre',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'Création impossible pour le moment'})).toBeVisible();await expect(chapter).toHaveValue('Chapitre conservé');await expect(chapter).toHaveAttribute('aria-invalid','false');await page.getByRole('button',{name:'Reprendre le chapitre',exact:true}).click();await expect(field).toBeVisible();assert.deepEqual(commands[2],commands[3]);
  }
  if(scenario==='short-height'){
   await fillEditor(field,Array(100).fill('Une longue ligne de manuscrit.').join('\n'));await page.setViewportSize({width:390,height:340});await field.press('Control+End');await expect.poll(()=>field.evaluate(e=>{const selection=window.getSelection();const caret=selection.getRangeAt(0).getBoundingClientRect();const box=e.getBoundingClientRect();return caret.top>=box.top&&caret.bottom<=Math.min(box.bottom,innerHeight)-8;})).toBe(true);await field.press('Control+Home');await expect.poll(()=>field.evaluate(e=>e.scrollTop)).toBeLessThanOrEqual(12);for(let i=0;i<50;i++)await field.press('ArrowDown');assert(await field.evaluate(e=>e.contains(window.getSelection()?.focusNode)&&e.scrollTop>0));const box=await field.boundingBox();assert(box.y>=0&&box.y+94<=340,JSON.stringify(box));await expect(page.getByRole('button',{name:'Enregistrer',exact:true})).toBeInViewport();
  }
  if(scenario==='other-tab'){
   await fillEditor(field,'Texte de cet onglet');await page.getByRole('button',{name:'Enregistrer',exact:true}).click();await expect(page.getByRole('button',{name:'Enregistrement…',exact:true})).toBeDisabled();
   await page.evaluate(()=>localStorage.setItem('atelier.chapter.ux111.book.one',JSON.stringify({content:'Brouillon de l’autre onglet',revision:1,mutationId:null})));
   release();await expect(page.getByText('Enregistré en ligne',{exact:true})).toBeVisible();assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('atelier.chapter.ux111.book.one')??'null')?.content),'Brouillon de l’autre onglet');
  }
  console.log('PASS',scenario);
 }catch(e){failures.push(scenario);console.error('FAIL',scenario,e.message);}finally{release?.();await context.close();}
}
await browser.close();assert.deepEqual(failures,[]);
