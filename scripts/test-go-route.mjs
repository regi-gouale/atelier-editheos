import assert from 'node:assert/strict';
import { dailyGoal } from '../src/domain/progress.ts';
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const url = `${base}/api/daily-goal`;
let cases = 0;
for (const [target, currentWords, remainingScheduledDays] of [[10000,540,20],[10,0,3],[10,10,0],[10,20,5],[10,0,0],[0,0,0],[9007199254740991,0,7]]) {
  const response = await fetch(url, {method:'POST', body:JSON.stringify({target,currentWords,remainingScheduledDays})});
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.deepEqual(await response.json(),dailyGoal(target,currentWords,remainingScheduledDays)); cases++;
}
for (const body of ['{}','null','{','{"target":-1,"currentWords":0,"remainingScheduledDays":2}', '{"target":2.5,"currentWords":0,"remainingScheduledDays":2}', '{"target":9007199254740992,"currentWords":0,"remainingScheduledDays":2}', '{"target":2,"currentWords":0,"remainingScheduledDays":null}', '{"target":2,"currentWords":0,"remainingScheduledDays":2,"ownerId":"other"}', '{"target":2,"currentWords":0,"remainingScheduledDays":2} {}', ' '.repeat(5000)]) {
  const response = await fetch(url,{method:'POST',body});
  assert.equal(response.status,400,body.slice(0,100));
  assert.deepEqual(await response.json(),{error:'INVALID_INPUT'}); cases++;
}
assert.equal((await fetch(url)).status,405); cases++;
assert.equal((await fetch(url,{method:'OPTIONS'})).status,204); cases++;
console.log(`${cases} HTTP checks passed against ${base}`);
