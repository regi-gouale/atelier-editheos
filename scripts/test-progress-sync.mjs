import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const output=process.env.TEST_SCREENSHOTS_DIR;
if(output)await mkdir(output,{recursive:true});
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:3022';
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
try {
 for(const width of [320,390,1348]) {
  const context=await browser.newContext({viewport:{width,height:900}});
  let written=false,hold=false,fail=false;const pending=[];
  const progress=()=>({bookRevision:1,today:'2026-12-15',timeZone:'UTC',words:2,targetWords:200,percent:1,calendar:null,pendingCalendar:null,writtenDays:1,weekWrittenDays:1,writtenToday:2,completedChapters:written?1:0,lastWritten:'2026-12-15',daysWithoutWriting:0,remainingScheduledDays:0,plannedToday:false,dayGoal:null,remainingGoal:null,baselineDifference:null,estimatedPages:null,format:'',chapters:[],milestones:{firstTextAt:'2026-12-15',firstChapterAt:written?'2026-12-15':null}});
  await context.route('**/api/**',async route=>{
   const path=new URL(route.request().url()).pathname;
   const reply=(status,body)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
   if(path.endsWith('/review')){
    if(route.request().method()==='POST')written=true;
    return reply(200,{content:'Texte confirmé',title:'Premier',revision:1,version:written?1:0,role:'author',document:{state:written?'Écrit':'En cours',submittedRevision:null,validatedRevision:null,history:[],threads:[]}});
   }
   if(path.endsWith('/progress')){const body=progress();if(hold)await new Promise(resolve=>pending.push(resolve));return reply(fail?503:200,body);}
   if(path==='/api/v1/me')return reply(200,{userId:'sync',name:'Test',email:'sync@example.test'});
   if(path==='/api/v1/projects')return reply(200,{projects:[{spaceId:'book',title:'Livre',timeZone:'UTC'}]});
   if(path.endsWith('/chapters'))return reply(200,{bookRevision:1,chapters:[{chapterId:'one',title:'Premier',objective:'',ideas:[],targetWords:null}]});
   if(path.endsWith('/one'))return reply(200,{content:'Texte confirmé',revision:1});
   return reply(200,{});
  });
  const page=await context.newPage();
  const pane=async name=>{const select=page.getByLabel('Rubrique',{exact:true});if(await select.isVisible())await select.selectOption({label:name});else await page.getByRole('tab',{name,exact:true}).click();};
  const summary=page.getByRole('complementary',{name:'Progression enregistrée'});
  const field=p=>p.getByRole('textbox',{name:'Texte du chapitre',exact:true});
  await page.goto(base+'/compte?project=book');
  await expect(summary.getByText('Premier chapitre déclaré écrit — À venir',{exact:true})).toBeVisible();
  const other=await context.newPage();await other.goto(base+'/compte?project=book');await expect(field(other)).toHaveValue('Texte confirmé');
  await field(other).fill('Brouillon B\n\nÉléphant.  ');await field(page).fill('Brouillon A\n\nÉté.  ');
  hold=true;
  await page.getByRole('button',{name:'Voir la version enregistrée',exact:true}).click();
  await page.getByRole('button',{name:'Passer à « Écrit »',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Écrit',exact:true})).toBeVisible();
  await expect.poll(()=>pending.length).toBeGreaterThan(0);
  hold=false;
  await pane('Planning et progression');
  await expect(page.getByText('✓ Premier chapitre déclaré écrit',{exact:true})).toBeVisible();
  pending.splice(0).forEach(resolve=>resolve());
  hold=true;
  await pane('Écrire');await page.getByRole('button',{name:'Revenir à l’écriture',exact:true}).click();
  await expect.poll(()=>pending.length).toBeGreaterThan(0);
  // An old negative milestone must never masquerade as the current result while a refresh is pending.
  await expect(summary.getByText('Premier chapitre déclaré écrit — À venir',{exact:true})).not.toBeVisible();
  await expect(summary.getByText('Chargement de la progression…',{exact:true})).toBeVisible();
  await expect(summary.getByText(/2 mots enregistrés/)).toBeVisible();
  if(output)await page.screenshot({path:`${output}/loading-${width}.png`,fullPage:true});
  hold=false;pending.splice(0).forEach(resolve=>resolve());
  await expect(summary.getByText('Premier chapitre déclaré écrit — Acquis',{exact:true})).toBeVisible();
  await expect(summary.getByText('Premier texte enregistré — Acquis',{exact:true})).toBeVisible();
  if(output)await page.screenshot({path:`${output}/ready-${width}.png`,fullPage:true});
  await expect(field(page)).toHaveValue('Brouillon A\n\nÉté.  ');await expect(field(other)).toHaveValue('Brouillon B\n\nÉléphant.  ');
  await pane('Planning et progression');fail=true;await pane('Écrire');
  await expect(summary.getByText('Progression non actualisée',{exact:true})).toBeVisible();
  await expect(summary.getByText(/Premier chapitre déclaré écrit/)).not.toBeVisible();
  fail=false;await summary.getByRole('button',{name:'Actualiser le résumé'}).click();await expect(summary.getByText('Premier chapitre déclaré écrit — Acquis',{exact:true})).toBeVisible();
  await page.reload();await other.reload();await expect(field(page)).toHaveValue('Brouillon A\n\nÉté.  ');await expect(field(other)).toHaveValue('Brouillon B\n\nÉléphant.  ');
  await expect(summary.getByText('Premier chapitre déclaré écrit — Acquis',{exact:true})).toBeVisible();
  assert.equal(written,true);await context.close();console.log(`PASS ${width}: delayed refresh, milestones, retry, confirmed words, two drafts and reload`);
 }
}finally{await browser.close();}
