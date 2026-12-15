import {expectEditorText,fillEditor} from './editor-test-utils.mjs';
import {chromium} from 'playwright';
import {expect} from '@playwright/test';
import assert from 'node:assert/strict';
expect.setTimeout?.(20000);

async function pane(page,name){const select=page.getByLabel('Rubrique',{exact:true});if(await select.isVisible()){await select.selectOption({label:name});}else await page.getByRole('tab',{name,exact:true}).click();}
async function addChapter(page){const manage=page.locator('.chapter-picker:visible > details');if(await manage.getAttribute('open')===null)await manage.locator('summary').click();await page.getByRole('button',{name:'+ Ajouter un chapitre',exact:true}).click();}
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:3010';
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
const calendar={startDate:'2026-12-01',endDate:'2027-01-31',weekdays:[1,3],wordsPerPage:300,frontPages:8,targetWords:1000,baselineWords:0};
const profile={subtitle:'',genreCode:'',genrePrecision:'',genreVersion:'',legacyGenre:'',subject:'',summary:'',targetReader:'',problem:'',transformation:'',message:'',tone:'',style:'',format:'',targetWords:1000,desiredPages:null,targetDate:''};
try{for(const width of [320,390,1280]){
 const context=await browser.newContext({viewport:{width,height:900}});let content='Texte enregistré',revision=1,failSave=true,conflictSave=false,rejectReply=true;const posts=[],errors=[];
 const chapters=[{chapterId:'chapter-one',title:'Le commencement',objective:'',ideas:[],targetWords:1000}];
 const progress={bookRevision:1,today:'2026-12-12',timeZone:'Europe/Paris',words:2,targetWords:1000,percent:0.2,calendar,pendingCalendar:null,writtenDays:1,weekWrittenDays:1,writtenToday:2,completedChapters:0,lastWritten:'2026-12-12',daysWithoutWriting:0,remainingScheduledDays:10,plannedToday:false,dayGoal:null,remainingGoal:{wordsPerDay:100},baselineDifference:0,estimatedPages:9,format:'A5',chapters:[]};
 const review={content:'Texte enregistré',title:'Le commencement',revision:1,version:1,role:'editor',document:{state:'À analyser par l’éditeur',submittedRevision:1,validatedRevision:null,history:[],threads:['Premier','Second'].map((quote,i)=>({id:`thread-${i}`,kind:'Question',start:0,end:5,quote,anchorRevision:1,anchorVerifiedRevision:1,status:'Ouvert',version:1,messages:[],signals:[]}))}};
 await context.route('**/api/**',async route=>{const req=route.request(),path=new URL(req.url()).pathname;let body={};if(req.method()==='POST'){const c=req.postDataJSON();posts.push({path,...c});if(path.endsWith('/chapter-one')){if(conflictSave){conflictSave=false;return route.fulfill({status:412,body:'{}'});}if(failSave){failSave=false;return route.abort();}content=c.content;body={revision:++revision};}else if(path.endsWith('/review')){if(c.action==='reply'&&rejectReply){rejectReply=false;return route.fulfill({status:412,body:JSON.stringify({error:'REVISION_CONFLICT'})});}if(c.action==='reply')review.document.threads.find(t=>t.id===c.threadId).messages.push({text:c.text,at:'2026-12-12T10:00:00Z'});body={};}else if(path.endsWith('/chapters')){chapters.push({chapterId:'chapter-two',title:c.title,objective:'',ideas:[],targetWords:null});body={chapterId:'chapter-two'};}else if(path.endsWith('/progress'))body={effectiveDate:'2026-12-13'};
 }else if(path==='/api/v1/me')body={userId:'ux-user',name:'Camille',email:'camille@example.test'};
 else if(path==='/api/v1/projects')body={projects:[{spaceId:'ux-book',title:'Mon livre',timeZone:'Europe/Paris'}]};
 else if(path.endsWith('/chapters'))body={chapters,bookRevision:1};
 else if(path.endsWith('/chapter-one')||path.endsWith('/chapter-two'))body={content,revision};
 else if(path.endsWith('/progress'))body=progress;
 else if(path.endsWith('/review'))body=review;
 else if(path==='/api/v1/editorial')body={projects:[{spaceId:'ux-book',title:'Mon livre',author:'Camille',pendingThreads:2,lastSession:null,activeChapter:'chapter-one',chapters:[{id:'chapter-one',title:'Le commencement',wordCount:2,state:'À analyser par l’éditeur'}]}]};
 else if(path==='/api/v1/projects/ux-book')body={bookRevision:1,profile};
 await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});});
 let page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto(base+'/compte?project=ux-book&pane=chapters');
 const field=()=>page.getByRole('textbox',{name:'Texte du chapitre',exact:true});await expectEditorText(field(),content);await fillEditor(field(),'Mon brouillon durable');
 await pane(page,'Planning et progression');
 await expect(page.getByRole('button',{name:'Fin d’écriture : 31 janvier 2027'})).toBeVisible();await expect(page.getByLabel('Densité indicative en mots par page')).toHaveValue('300');await expect(page.getByLabel('Lundi',{exact:true})).toBeChecked();await expect(page.getByLabel('Mardi',{exact:true})).not.toBeChecked();
 await page.reload();await expect(page.getByRole('tab',{name:'Planning et progression',includeHidden:true})).toHaveAttribute('data-state','active');
 await pane(page,'Écrire');await expectEditorText(field(),'Mon brouillon durable');
 // A new tab has no sessionStorage; the unsaved manuscript must still be recovered.
 const newPage=await context.newPage();newPage.on('dialog',d=>d.accept());await newPage.goto(base+'/compte?project=ux-book&pane=chapters');await expectEditorText(newPage.getByRole('textbox',{name:'Texte du chapitre',exact:true}),'Mon brouillon durable');await page.close();page=newPage;
 await page.getByRole('button',{name:'Enregistrer',exact:true}).click();await expect(page.getByRole('button',{name:'Reprendre la sauvegarde'})).toBeVisible();await page.getByRole('button',{name:'Reprendre la sauvegarde'}).click();await expect(page.getByText('Enregistré en ligne',{exact:true})).toBeVisible();assert.deepEqual(posts[0],posts[1]);
 conflictSave=true;await fillEditor(field(),'Mon texte en conflit');await page.getByRole('button',{name:'Enregistrer',exact:true}).click();await expect(page.getByText('Enregistrement refusé ou version périmée.',{exact:false})).toBeVisible();await expectEditorText(field(),'Mon texte en conflit');await page.getByRole('button',{name:'Comparer la version enregistrée'}).click();await page.getByRole('button',{name:'Conserver mon texte sur cette version'}).click();await page.getByRole('button',{name:'Enregistrer',exact:true}).click();await expect(page.getByText('Enregistré en ligne',{exact:true})).toBeVisible();
 await addChapter(page);await page.getByRole('form',{name:'Créer un chapitre'}).getByLabel('Titre du chapitre',{exact:true}).fill('La suite');await page.getByRole('button',{name:'Créer le chapitre',exact:true}).click();await expect(page.getByRole('form',{name:'Texte : La suite'})).toBeVisible();
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'author overflow');
 await page.evaluate(()=>window.scrollTo(0,0));if(process.env.TEST_SCREENSHOTS_DIR)await page.screenshot({path:`${process.env.TEST_SCREENSHOTS_DIR}/author-${width}.png`,fullPage:false});
 await page.goto(base+'/editeur');await page.getByRole('button',{name:'Le commencement — À analyser par l’éditeur',exact:true}).click();
 const first=page.getByLabel('Réponse au fil : Premier',{exact:true}),second=page.getByLabel('Réponse au fil : Second',{exact:true});await first.fill('Réponse A');await second.fill('Réponse B');await page.getByLabel('Motif du changement de statut').fill('Motif indépendant');await page.getByLabel('Nouveau commentaire sur le passage sélectionné').fill('Commentaire indépendant');await first.locator('xpath=ancestor::article[1]').getByRole('button',{name:'Répondre au fil',exact:true}).click();await expect(first).toHaveValue('Réponse A');await expect(page.getByText('Action refusée :',{exact:false})).toBeVisible();await first.locator('xpath=ancestor::article[1]').getByRole('button',{name:'Répondre au fil',exact:true}).click();await expect(first).toHaveValue('');await expect(second).toHaveValue('Réponse B');await expect(page.getByLabel('Motif du changement de statut')).toHaveValue('Motif indépendant');assert.equal(posts.at(-1).threadId,'thread-0');assert.equal(posts.at(-1).text,'Réponse A');
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'editor overflow');await page.evaluate(()=>window.scrollTo(0,0));if(process.env.TEST_SCREENSHOTS_DIR)await page.screenshot({path:`${process.env.TEST_SCREENSHOTS_DIR}/editor-${width}.png`,fullPage:false});assert.deepEqual(errors,[]);await context.close();console.log(`PASS ${width}: URL, planning, durable draft, exact retry, chapter creation, separate editorial replies, layout`);
}}finally{await browser.close();}
