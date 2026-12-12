import {chromium,request} from 'playwright';
import {expect} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
const base=process.env.TEST_BASE_URL||'http://localhost:3000';const browser=await chromium.launch({headless:true});
async function post(context,path,data){const r=await context.post(base+path,{headers:{Origin:base},data});assert.equal(r.status(),200,await r.text());return r.json();}
try{for(const width of (process.env.TEST_WIDTH?[Number(process.env.TEST_WIDTH)]:[320,390,1280])){
 await delay(11000);const author=await request.newContext(),editor=await request.newContext();
 const a=await post(author,'/api/auth/sign-up/email',{email:`author-review-${width}-${Date.now()}@example.test`,password:'Fictitious-password-123!',name:'Auteur fictif'});await delay(11000);
 const e=await post(editor,'/api/auth/sign-up/email',{email:`editor-review-${width}-${Date.now()}@example.test`,password:'Fictitious-password-123!',name:'Éditeur fictif'});
 const project=await post(author,'/api/v1/projects',{mutationId:crypto.randomUUID(),title:'Livre de revue',timeZone:'Europe/Paris'});const root=`/api/v1/projects/${project.spaceId}`;
 let profile=await (await author.get(base+root)).json();await post(author,root+'/profile',{mutationId:crypto.randomUUID(),expectedRevision:0,profile:{...profile.profile,targetWords:1000,format:'A5'}});
 const chapter=await post(author,root+'/chapters',{mutationId:crypto.randomUUID(),expectedRevision:1,title:'Chapitre de revue',objective:'Objectif',ideas:['Un','Deux'],targetWords:1000});const path=root+'/chapters/'+chapter.chapterId;
 await post(author,path,{mutationId:crypto.randomUUID(),expectedRevision:0,content:'Texte fictif à examiner.'});
 assert.match(project.spaceId,/^[a-f0-9-]+$/);assert.match(e.user.id,/^[A-Za-z0-9_-]+$/);
 execFileSync('node',['node_modules/wrangler/bin/wrangler.js','d1','execute','atelier','--local','--command',`INSERT INTO editorial_assignments(space_id,editor_id,can_decide) VALUES('${project.spaceId}','${e.user.id}',1)`],{stdio:'pipe'});
 const authorContext=await browser.newContext({storageState:await author.storageState(),viewport:{width,height:900}}),editorContext=await browser.newContext({storageState:await editor.storageState(),viewport:{width,height:900}});
 const pa=await authorContext.newPage(),pe=await editorContext.newPage();pa.setDefaultTimeout(15000);pe.setDefaultTimeout(15000);
 await pa.goto(base+'/compte');await pa.getByRole('button',{name:'Mes chapitres',exact:true}).click();const ar=pa.getByRole('region',{name:`Revue du chapitre ${chapter.chapterId}`,exact:true});await ar.getByRole('button',{name:'Ouvrir ou actualiser la revue',exact:true}).click();await ar.getByRole('heading',{name:'En cours',exact:true}).waitFor();
 const act=async(region,name)=>{await region.getByRole('button',{name,exact:true}).click();await region.getByRole('status').filter({hasText:'Action enregistrée.'}).waitFor();};
 await act(ar,'Passer à « Écrit »');await act(ar,'Passer à « À relire par l’auteur »');await act(ar,'Soumettre à l’éditeur');
 await pe.goto(base+'/compte');await pe.getByRole('button',{name:'Charger mes affectations',exact:true}).click();const er=pe.getByRole('region',{name:`Revue du chapitre ${chapter.chapterId}`,exact:true});await er.getByRole('button',{name:'Ouvrir ou actualiser la revue',exact:true}).click();await er.getByRole('heading',{name:'À analyser par l’éditeur',exact:true}).waitFor();
 await er.getByLabel('Motif, réponse ou commentaire').fill('Question éditoriale fictive');
 const text=er.getByLabel('Texte examiné — sélectionnez un passage');await text.evaluate(el=>{el.focus();el.setSelectionRange(0,5);el.dispatchEvent(new KeyboardEvent('keyup',{key:'ArrowRight',bubbles:true}));});
 await expect(er).toContainText('Passage sélectionné : Texte');
 await act(er,'Ajouter un commentaire ancré');await act(er,'Passer à « Correction demandée »');
 await ar.getByRole('button',{name:'Ouvrir ou actualiser la revue',exact:true}).click();await ar.getByRole('heading',{name:'Correction demandée',exact:true}).waitFor();assert.equal(await ar.getByRole('button',{name:'Clôturer le fil',exact:true}).count(),0);
 await ar.getByLabel('Motif, réponse ou commentaire').fill('Traitement fictif expliqué');await act(ar,'Répondre au fil');await act(ar,'Signaler comme traité');await act(ar,'Passer à « Corrigé »');await act(ar,'Soumettre à l’éditeur');
 await er.getByRole('button',{name:'Ouvrir ou actualiser la revue',exact:true}).click();await er.getByRole('status').filter({hasText:'Revue chargée.'}).waitFor();await er.getByLabel('Motif, réponse ou commentaire').fill('Résolution examinée');await act(er,'Clôturer le fil');await act(er,'Passer à « Validé »');await act(er,'Passer à « Prêt pour publication »');
 await pa.reload();await pa.getByRole('button',{name:'Actualiser les chapitres',exact:true}).click();await ar.getByRole('button',{name:'Ouvrir ou actualiser la revue',exact:true}).click();await ar.getByRole('heading',{name:'Prêt pour publication',exact:true}).waitFor();
 await ar.getByLabel('Motif, réponse ou commentaire').fill('Retrait explicite fictif');await act(ar,'Retirer ou rouvrir vers En cours');
 const progression=pa.getByRole('region',{name:'Votre livre avance',exact:true});await progression.getByRole('button',{name:'Actualiser la progression',exact:true}).click();await progression.getByRole('status').filter({hasText:'Progression chargée'}).waitFor();await expect(progression).toContainText('4 mots / objectif personnel 1000');
 const d=await (await author.get(base+root+'/progress')).json();await progression.getByLabel('Fin d’écriture').fill(d.today);await progression.getByRole('button',{name:'Enregistrer le planning',exact:true}).click();await progression.getByRole('status').filter({hasText:'Planning enregistré'}).waitFor();await progression.getByRole('button',{name:'Actualiser la progression',exact:true}).click();await expect(progression).toContainText('Estimation indicative : 1 pages');
 assert.equal(await pa.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.equal(await pe.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 if(process.env.TEST_SCREENSHOTS_DIR){mkdirSync(process.env.TEST_SCREENSHOTS_DIR,{recursive:true});await pa.screenshot({path:join(process.env.TEST_SCREENSHOTS_DIR,`auteur-${width}.png`),fullPage:true});await pe.screenshot({path:join(process.env.TEST_SCREENSHOTS_DIR,`editeur-${width}.png`),fullPage:true});}
 await authorContext.close();await editorContext.close();await author.dispose();await editor.dispose();console.log(`Workflow et progression Chromium ${width}: OK`);
}}finally{await browser.close();}
