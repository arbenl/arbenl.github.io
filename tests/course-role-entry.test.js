import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
test('course landing page stays visible for professor and students, with or without a material anchor', async () => {
 const script=await readFile(new URL('../assets/mobile-course-entry.js',import.meta.url),'utf8');
 for(const hash of ['', '#javet']) {
  const destinations=[];
  vm.runInNewContext(script,{window:{location:{hash,replace:target=>destinations.push(target),assign:target=>destinations.push(target)}}});
  assert.deepEqual(destinations,[],'the course must not silently send every visitor into a student card');
 }
 const html=await readFile(new URL('../lendet/2026-2027/mobile/index.html',import.meta.url),'utf8');
 assert.match(html,/Jam student/);
 assert.match(html,/Jam profesor/);
 assert.match(html,/href="https:\/\/aab-mobile-attendance.vercel.app\/staff"/);
});

test('course hub exposes staff grades, grading weeks and only published material links', async () => {
 const read = file => readFile(new URL('../'+file,import.meta.url),'utf8');
 const html=await read('lendet/2026-2027/mobile/index.html');
 const plan=JSON.parse(await read('grading/course-plan.json'));
 const calendar=JSON.parse(await read('assets/course-schedule.json'));
 assert.ok(html.includes('href="https://aab-mobile-attendance.vercel.app/staff/piket"'));
 assert.equal(html.match(/class="lab-badge">3 pikë/g).length,10);
 for (const w of calendar.weeks) {
  const card=html.split(`id="week-${w.week}"`)[1].split('</article>')[0];
  assert.ok(card.includes(`data-graded="${plan.weeks[w.week-1].graded}"`));
  for (const url of [w.lectureUrl,w.labUrl].filter(Boolean)) assert.ok(card.includes(`href="${url}"`));
  if(!w.lectureUrl) assert.ok(!card.includes('>Ligjërata</a>'));
  if(!w.labUrl) assert.ok(!card.includes('>Ushtrimet</a>'));
 }
});
