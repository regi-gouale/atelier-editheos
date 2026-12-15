import {expectEditorText,fillEditor} from './editor-test-utils.mjs';
import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';

async function pane(page,name){const select=page.getByLabel('Rubrique',{exact:true});if(await select.isVisible()){await select.selectOption({label:name});}else await page.getByRole('tab',{name,exact:true}).click();}
async function addChapter(page){const manage=page.locator('.chapter-picker:visible > details');if(await manage.getAttribute('open')===null)await manage.locator('summary').click();await page.getByRole('button',{name:'+ Ajouter un chapitre',exact:true}).click();}
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:3010';
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const failures=[];
try { for(const scenario of ['creation','progress','dossier','planning','profile','review','creation-conflict','progress-unavailable','planning-refusal','review-refresh','create-from-review','profile-storage-failure','planning-start-error','planning-both-errors']) {
 const context=await browser.newContext({viewport:{width:390,height:844}});
 let bookRevision=1,content='ancien texte',revision=1,words=2,creates=0,planningPosts=0,profilePosts=0,failProgress=false,rejectPlanning=true;
 const chapters=[{chapterId:'one',title:'Premier',objective:'',ideas:[],targetWords:100}];
 const profile={subtitle:'Sous-titre conservé',genreCode:'Roman',genrePrecision:'',genreVersion:'',legacyGenre:'',subject:'Sujet confirmé',summary:'Résumé conservé',targetReader:'Lecteur confirmé',problem:'',transformation:'',message:'',tone:'',style:'',format:'',targetWords:200,desiredPages:null,targetDate:''};
 const progress=()=>({bookRevision,today:'2026-12-14',timeZone:'UTC',words,targetWords:200,percent:words/2,calendar:null,pendingCalendar:null,writtenDays:1,weekWrittenDays:1,writtenToday:words,completedChapters:0,lastWritten:'2026-12-14',daysWithoutWriting:0,remainingScheduledDays:0,plannedToday:false,dayGoal:null,remainingGoal:null,baselineDifference:null,estimatedPages:null,format:'',chapters:[],milestones:[]});
 await context.route('**/api/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;let body={};
  const reply=(status,body)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
  if(req.method()==='POST') {
   const c=req.postDataJSON();
   if(path.endsWith('/one')){content=c.content;words=69;body={revision:++revision,bookRevision:++bookRevision};}
   else if(path.endsWith('/chapters')){if(c.expectedRevision!==bookRevision)return reply(412,{error:'REVISION_CONFLICT'});creates++;chapters.push({chapterId:'two',title:c.title,objective:'',ideas:[],targetWords:null});body={chapterId:'two',bookRevision:++bookRevision};}
   else if(path.endsWith('/profile')){assert.equal(c.profile.subtitle,'Sous-titre conservé');assert.equal(c.profile.summary,'Résumé conservé');profilePosts++;Object.assign(profile,c.profile);body={bookRevision:++bookRevision};}
   else if(path.endsWith('/progress')){planningPosts++;if(scenario==='planning-refusal'&&rejectPlanning){rejectPlanning=false;bookRevision++;return reply(412,{error:'REVISION_CONFLICT'});}if(!c.endDate)return reply(400,{error:'INVALID_COMMAND'});if(c.expectedRevision!==bookRevision)return reply(412,{error:'REVISION_CONFLICT'});body={effectiveDate:'2026-12-14'};}
  } else if(path==='/api/v1/me')body={userId:'usage',name:'Test',email:'usage@example.test'};
  else if(path==='/api/v1/projects')body={projects:[{spaceId:'book',title:'Livre test',timeZone:'UTC'}]};
  else if(path.endsWith('/chapters'))body={chapters,bookRevision};
  else if(path.endsWith('/one')||path.endsWith('/two'))body={content,revision};
  else if(path.endsWith('/progress')){if(failProgress)return reply(503,{error:'SERVICE_UNAVAILABLE'});body=progress();}
  else if(path.endsWith('/review'))body={content,title:'Premier',revision,version:0,role:'author',document:{state:'En cours',submittedRevision:null,validatedRevision:null,history:[],threads:[]}};
  else if(path.endsWith('/dossier'))body={bookRevision,history:[],draft:{}};
  else if(path==='/api/v1/projects/book')body={profile,bookRevision};
  return reply(200,body);
 });
 const page=await context.newPage();page.setDefaultTimeout(5000);page.on('dialog',d=>d.accept());
 try {
  await page.goto(base+'/compte?project=book&pane=chapters');
  const field=page.getByRole('textbox',{name:'Texte du chapitre',exact:true});await expectEditorText(field,content);
  if(scenario==='creation'||scenario==='progress'){
   await fillEditor(field,'Texte confirmé après modification');await page.getByRole('button',{name:'Enregistrer',exact:true}).click();await expect(page.getByText('Enregistré en ligne',{exact:true})).toBeVisible();
  }
  if(scenario==='creation'){
   await addChapter(page);await page.getByLabel('Titre du chapitre',{exact:true}).fill('Deuxième');await page.getByRole('button',{name:'Créer le chapitre',exact:true}).click();await expect(page.getByRole('form',{name:'Texte : Deuxième'})).toBeVisible();assert.equal(creates,1);
  }
  if(scenario==='progress'){
   await pane(page,'Planning et progression');await expect(page.getByText(/69 mots \/ objectif personnel 200/)).toBeVisible();
  }
  if(scenario==='dossier'){
   await pane(page,'Accompagnement');await expect(page.getByText('Sujet : Sujet confirmé',{exact:true})).toBeVisible();await expect(page.getByText('Lecteur cible : Lecteur confirmé',{exact:true})).toBeVisible();
  }
  if(scenario==='planning'){
   await pane(page,'Planning et progression');await page.getByRole('button',{name:'Enregistrer le planning',exact:true}).click();await expect(page.getByText('Choisissez une date de fin',{exact:true})).toBeVisible();assert.equal(planningPosts,0);await page.getByRole('button',{name:'Fin d’écriture : aucune date choisie',exact:true}).click();await page.locator('[data-slot="popover-content"][data-state="open"]').getByRole('button',{name:/28 décembre 2026/}).click();await expect(page.getByRole('button',{name:'Enregistrer le planning',exact:true})).toBeEnabled();await page.getByRole('button',{name:'Enregistrer le planning',exact:true}).click();await expect(page.getByText(/Planning enregistré, applicable/)).toBeVisible();assert.equal(planningPosts,1);
  }
  if(scenario==='profile-storage-failure'){
   await pane(page,'Fiche du livre');
   const subject=page.getByLabel('Sujet du livre',{exact:true});
   await expect(subject).toHaveValue('Sujet confirmé');
   await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Quota full','QuotaExceededError');};});
   await subject.fill('Brouillon uniquement en mémoire');
   await expect(page.getByText('Copie locale indisponible. Exportez votre saisie avant de quitter.',{exact:true})).toBeVisible();
   await pane(page,'Écrire');
   await pane(page,'Fiche du livre');
   await expect(subject).toHaveValue('Brouillon uniquement en mémoire');
   await page.getByRole('button',{name:'Voir la version enregistrée',exact:true}).click();
   await expect(page.getByRole('heading',{name:'Version enregistrée à comparer'})).toBeVisible();
   await expect(subject).toHaveValue('Brouillon uniquement en mémoire');
  }
  if(scenario==='planning-start-error'||scenario==='planning-both-errors'){
   await pane(page,'Planning et progression');
   const start=page.getByRole('button',{name:/^Début d’écriture :/});
   const end=page.getByRole('button',{name:/^Fin d’écriture :/});
   if(scenario==='planning-start-error'){
    await end.click();await page.locator('[data-slot="popover-content"][data-state="open"]').getByRole('button',{name:/28 décembre 2026/}).click();
   }
   await start.click();await page.locator('[data-slot="popover-content"][data-state="open"]').getByRole('button',{name:'Effacer la date',exact:true}).click();
   await page.getByRole('button',{name:'Enregistrer le planning',exact:true}).click();
   await expect(start).toHaveAttribute('aria-invalid','true');
   await expect(start).toHaveAccessibleDescription('Choisissez une date de début');
   await expect(end).toHaveAttribute('aria-invalid',scenario==='planning-both-errors'?'true':'false');
   if(scenario==='planning-both-errors')await expect(end).toHaveAccessibleDescription('Choisissez une date de fin');
   else await expect(end).not.toHaveAttribute('aria-describedby',/.+/);
   assert.equal(planningPosts,0);
   await start.click();await page.locator('[data-slot="popover-content"][data-state="open"]').getByRole('button',{name:/14 décembre 2026/}).click();
   await expect(start).toHaveAttribute('aria-invalid','false');
   if(scenario==='planning-both-errors'){
    await end.click();await page.locator('[data-slot="popover-content"][data-state="open"]').getByRole('button',{name:/28 décembre 2026/}).click();
   }
   await page.getByRole('button',{name:'Enregistrer le planning',exact:true}).click();
   await expect(page.getByText(/Planning enregistré, applicable/)).toBeVisible();
   assert.equal(planningPosts,1);
  }
  if(scenario==='profile'){
   await pane(page,'Fiche du livre');await expect(page.getByLabel('Sujet du livre',{exact:true})).toHaveValue('Sujet confirmé');await page.getByLabel('Sujet du livre',{exact:true}).fill('Sujet modifié');await page.getByRole('button',{name:'Enregistrer la fiche du livre',exact:true}).click();await expect(page.getByText('Fiche du livre enregistrée en ligne.',{exact:true})).toBeVisible();assert.equal(profilePosts,1);await page.getByLabel('Objectif personnel en mots',{exact:true}).fill('0');await page.getByRole('button',{name:'Enregistrer la fiche du livre',exact:true}).click();assert.equal(profilePosts,1);
  }
  if(scenario==='review'){
   await fillEditor(field,'Brouillon préservé');await page.getByRole('button',{name:'Voir la version enregistrée',exact:true}).click();await expect(field).not.toBeVisible();await page.getByRole('button',{name:'Ouvrir ou actualiser la revue',exact:true}).click();await expect(page.getByLabel('Texte examiné — sélectionnez un passage',{exact:true})).toHaveValue('ancien texte');await page.getByRole('button',{name:'Revenir à l’écriture',exact:true}).click();await expectEditorText(field,'Brouillon préservé');
  }
  if(scenario==='creation-conflict'){
   await addChapter(page);await page.getByLabel('Titre du chapitre',{exact:true}).fill('Deuxième');bookRevision++;await page.getByRole('button',{name:'Créer le chapitre',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'Création refusée'})).toBeVisible();await page.getByRole('button',{name:'Recharger la version du livre',exact:true}).click();await expect(page.getByLabel('Titre du chapitre',{exact:true})).toHaveValue('Deuxième');await page.getByRole('button',{name:'Créer le chapitre',exact:true}).click();await expect(page.getByRole('form',{name:'Texte : Deuxième'})).toBeVisible();assert.equal(creates,1);
  }
  if(scenario==='progress-unavailable'){
   await pane(page,'Planning et progression');await expect(page.getByText(/2 mots \/ objectif personnel 200/)).toBeVisible();await pane(page,'Écrire');await fillEditor(field,'Texte confirmé');await page.getByRole('button',{name:'Enregistrer',exact:true}).click();await expect(page.getByText('Enregistré en ligne',{exact:true})).toBeVisible();failProgress=true;await pane(page,'Planning et progression');await expect(page.getByRole('tabpanel',{name:'Planning et progression'}).getByText(/Progression non actualisée/)).toBeVisible();await expect(page.getByText(/2 mots \/ objectif personnel 200/)).toBeVisible();failProgress=false;await page.getByRole('button',{name:'Actualiser la progression',exact:true}).click();await expect(page.getByText(/69 mots \/ objectif personnel 200/)).toBeVisible();
  }
  if(scenario==='planning-refusal'){
   await pane(page,'Planning et progression');await page.getByRole('button',{name:'Fin d’écriture : aucune date choisie',exact:true}).click();await page.locator('[data-slot="popover-content"][data-state="open"]').getByRole('button',{name:/28 décembre 2026/}).click();await page.getByRole('button',{name:'Enregistrer le planning',exact:true}).click();await expect(page.getByText(/Planning refusé/)).toBeVisible();await page.getByRole('button',{name:'Enregistrer le planning',exact:true}).click();await expect(page.getByText(/Planning enregistré, applicable/)).toBeVisible();assert.equal(planningPosts,2);
  }
  if(scenario==='review-refresh'||scenario==='create-from-review'){
   await page.getByRole('button',{name:'Voir la version enregistrée',exact:true}).click();await page.getByRole('button',{name:'Ouvrir ou actualiser la revue',exact:true}).click();await expect(page.getByLabel('Texte examiné — sélectionnez un passage',{exact:true})).toHaveValue('ancien texte');
   if(scenario==='review-refresh'){
    await page.getByRole('button',{name:'Revenir à l’écriture',exact:true}).click();await fillEditor(field,'Révision suivante');await page.getByRole('button',{name:'Enregistrer',exact:true}).click();await expect(page.getByText('Enregistré en ligne',{exact:true})).toBeVisible();await page.getByRole('button',{name:'Voir la version enregistrée',exact:true}).click();await expect(page.getByLabel('Texte examiné — sélectionnez un passage',{exact:true})).toHaveValue('Révision suivante');
   }else{
    await addChapter(page);await page.getByLabel('Titre du chapitre',{exact:true}).fill('Deuxième');await page.getByRole('button',{name:'Créer le chapitre',exact:true}).click();await expect(page.getByRole('form',{name:'Texte : Deuxième'})).toBeVisible();
   }
  }
  console.log('PASS',scenario);
 }catch(e){failures.push(scenario+': '+e.message);console.error('FAIL',scenario,e.message);}
 await context.close();
} } finally {await browser.close();}
assert.deepEqual(failures,[]);
