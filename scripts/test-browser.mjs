// Requires the local Next build and Worker/D1 to be running with fictitious data.
import {execFileSync} from 'node:child_process';
for(const script of ['test-account-browser.mjs','test-project-browser.mjs','test-profile-browser.mjs','test-chapter-browser.mjs','test-dossier-browser.mjs','test-editorial-browser.mjs','test-go-browser.mjs']) {
  execFileSync(process.execPath,['scripts/'+script],{stdio:'inherit',env:process.env});
}
