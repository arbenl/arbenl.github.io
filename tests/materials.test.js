import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

const execFileAsync=promisify(execFile);
const legacyLectureFile='Jave1_Hyrje_Nextjs_PWA_Copilot_2026.pptx';
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');

test('every lecture download points to the validated current presentation',async()=>{
 const html=await readFile('lendet/2026-2027/mobile/syllabus.html','utf8');
 const {lecture1}=JSON.parse(await readFile('materials/manifest.json','utf8'));
 const links=[...html.matchAll(/href="([^"]+\.pptx)"/g)].map(m=>m[1].replace(/^\//,''));
 const canonicalBytes=await readFile(lecture1.file);
 const legacyBytes=await readFile(legacyLectureFile);
 assert.equal(links.filter(p=>p===lecture1.file).length,2);
 const {lecture2}=JSON.parse(await readFile('materials/manifest.json','utf8'));
 assert.ok(links.every(p=>p===lecture1.file||p===lecture2.file));
 assert.equal(sha256(await readFile(lecture2.file)),lecture2.sha256);
 assert.equal(sha256(canonicalBytes),lecture1.sha256);
 assert.equal(sha256(legacyBytes),lecture1.sha256);
 assert.equal(lecture1.slides,29);
 assert.equal(lecture1.audience,'student');
 assert.equal(lecture1.speakerNotes,false);
 assert.ok(!html.includes('21 Slajde'));
});
test('the canonical student lecture package contains no speaker-note parts',async()=>{
 const {lecture1}=JSON.parse(await readFile('materials/manifest.json','utf8'));
 const {stdout}=await execFileAsync('unzip',['-Z1',lecture1.file]);
 const packagePaths=stdout.split('\n').filter(Boolean);
 assert.ok(!packagePaths.some(path=>/^ppt\/notes(?:Slides|Masters)\//.test(path)));
});
test('week 3 lecture and lab decks are linked to the correct student materials',async()=>{
 const {lecture3}=JSON.parse(await readFile('materials/manifest.json','utf8'));
 const week=await readFile('lendet/2026-2027/mobile/java-03/index.html','utf8');
 assert.ok(week.includes('prezantimi-ligjerates.html'));
 assert.ok(week.includes('prezantimi-ushtrimeve.html'));
 assert.ok(week.includes(lecture3.file.split('/').at(-1)));
 assert.equal(sha256(await readFile(lecture3.file)),lecture3.sha256);
 const {stdout}=await execFileAsync('unzip',['-Z1',lecture3.file]);
 const packagePaths=stdout.split('\n').filter(Boolean);
 assert.equal(packagePaths.filter(path=>/^ppt\/slides\/slide\d+\.xml$/.test(path)).length,18);
 assert.ok(!packagePaths.some(path=>/^ppt\/notes(?:Slides|Masters)\//.test(path)));
});
test('week 3 has its own professor demo while week 2 keeps the original prototype',async()=>{
 const base='lendet/2026-2027/mobile/';
 const lecture=await readFile(`${base}java-03/prezantimi-ligjerates.html`,'utf8');
 const lab=await readFile(`${base}java-03/prezantimi-ushtrimeve.html`,'utf8');
 const demo=await readFile(`${base}java-03/demo/index.html`,'utf8');
 const old=await readFile(`${base}demo/rideshare/index.html`,'utf8');
 assert.ok(lecture.includes('href="demo/"'));
 assert.ok(lab.includes('href="demo/"'));
 assert.ok(demo.includes('Java 3') && demo.includes('route-input'));
 assert.ok(old.includes('← Java 2'));
});
test('the semester has fifteen Thursdays and ten graded labs after the first week',async()=>{
 const plan=JSON.parse(await readFile('grading/course-plan.json','utf8'));
 assert.equal(plan.weeks.length,15);
 assert.equal(plan.weeks.filter(w=>w.graded).length*3,30);
 assert.equal(plan.weeks.reduce((n,w)=>n+w.labHours,0),28);
 assert.equal(plan.weeks[0].graded,false);
 for(const w of plan.weeks)assert.equal(new Date(w.date+'T12:00:00Z').getUTCDay(),4);
});
test('submission guide distinguishes all weekly uploads from graded labs',async()=>{
 const plan=JSON.parse(await readFile('grading/course-plan.json','utf8'));
 const html=await readFile('lendet/2026-2027/mobile/dorezimet.html','utf8');
 const graded=plan.weeks.filter(w=>w.graded).map(w=>w.week);
 const formative=plan.weeks.filter(w=>!w.graded).map(w=>w.week);
 assert.ok(html.includes('15 javë pune · 15 dorëzime · 10 me pikë'));
 assert.deepEqual(graded,[2,3,4,5,6,8,9,10,12,14]);
 assert.deepEqual(formative,[1,7,11,13,15]);
 assert.ok(html.includes('2–6, 8–10, 12 dhe 14'));
 assert.ok(html.includes('1, 7, 11, 13 dhe 15'));
});
test('the restaurant demo discloses its purpose and exposes the complete order flow',async()=>{
 const html=await readFile('lendet/2026-2027/mobile/demo/restaurant/index.html','utf8');
 assert.ok(html.includes('Demo — nuk regjistron pjesëmarrjen'));
 for(const state of ['menu','cart','order','ready']){
  assert.ok(html.includes(`data-flow-state="${state}"`),`missing ${state} flow state`);
 }
});

test('week 4 browser slides, student downloads and copied examples stay consistent',async()=>{
 const manifest=JSON.parse(await readFile('materials/manifest.json','utf8'));
 for(const [key,kind,count] of [['lecture4','ligjerates',19],['lab4','ushtrimeve',13]]){
  const entry=manifest[key];assert.equal(entry.slides,count);assert.equal(entry.speakerNotes,false);
  assert.equal(sha256(await readFile(entry.file)),entry.sha256);
  const {stdout}=await execFileAsync('unzip',['-Z1',entry.file]);const parts=stdout.split('\n');
  assert.equal(parts.filter(p=>/^ppt\/slides\/slide\d+\.xml$/.test(p)).length,count);
  assert.ok(!parts.some(p=>/^ppt\/notes(?:Slides|Masters)\//.test(p)));
  const html=await readFile(`lendet/2026-2027/mobile/java-04/prezantimi-${kind}.html`,'utf8');
  assert.equal((html.match(/class="step"/g)||[]).length,count);
  assert.ok(html.includes(`week04-${key==='lecture4'?'lecture':'lab'}-infrastructure.png`));
  const sections=html.match(/<section class="step"[\s\S]*?<\/section>/g);
  assert.ok(sections[0].includes('class="quiz"'),'start with a prediction and student vote');
  assert.ok(!sections[0].includes('opening-illustration'),'introduce the problem before the architecture');
  assert.ok(sections[1].includes(key==='lecture4'?'class="quiz"':'class="readiness"'),'recall or verify the previous week');
  assert.ok(sections[2].includes('opening-illustration'),'show the infrastructure after the problem and recall');
  assert.ok(sections[0].includes('disabled>Zbulo përgjigjen pas diskutimit'));
  assert.ok(sections[0].includes('class="quiz-answer"')&&sections[0].includes(' hidden>'));
 }
 const guide=await readFile('lendet/2026-2027/mobile/java-04/ushtrimet.html','utf8');
 assert.equal((guide.match(/data-example-file=/g)||[]).length,6);
 assert.ok(guide.includes('server-only')&&guide.includes('DATABASE_URL')&&guide.includes('5/5'));
 const plan=JSON.parse(await readFile('grading/course-plan.json','utf8'));
 assert.match(plan.weeks[3].title,/Neon/);assert.match(plan.database.primary,/Neon/);assert.match(plan.database.secondary,/Supabase/);
});

test('week 5 continues week 4 with verified decks, exact code and five-check instructions',async()=>{
 const manifest=JSON.parse(await readFile('materials/manifest.json','utf8'));const base='lendet/2026-2027/mobile/java-05/';
 for(const [key,count]of [['lecture5',20],['lab5',14]]){const item=manifest[key];assert.equal(sha256(await readFile(item.file)),item.sha256);const {stdout}=await execFileAsync('unzip',['-Z1',item.file]);const parts=stdout.split('\n');assert.equal(parts.filter(p=>/^ppt\/slides\/slide\d+\.xml$/.test(p)).length,count);assert.ok(!parts.some(p=>/^ppt\/notes(?:Slides|Masters)\//.test(p)));}
 const guide=await readFile(base+'ushtrimet.html','utf8');assert.equal([...guide.matchAll(/data-example-file=/g)].length,8);assert.ok(guide.includes('next-auth@4.24.15'));assert.ok(guide.includes('5/5 kontrolle teknike'));assert.ok(guide.includes('schema-java05.sql'));assert.ok(guide.includes('rikontrollo'));
 const examples=JSON.parse(await readFile('materials/week-05/example-files.json','utf8'));const decode=s=>s.replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&quot;','"').replaceAll('&#x27;',"'").replaceAll('&amp;','&');for(const [,file,code]of guide.matchAll(/data-example-file="([^"]+)"[\s\S]*?<pre><code>([\s\S]*?)<\/code>/g))assert.equal(decode(code),examples[file]);
 for(const name of ['prezantimi-ligjerates.html','prezantimi-ushtrimeve.html']){const deck=await readFile(base+name,'utf8');assert.ok(deck.includes('data-week="5"'));assert.ok(deck.includes('concept-flow'));}
});
test('each week keeps numbered navigation with a distinct accessible accent',async()=>{
 const colors=await readFile('assets/week-colors.css','utf8');const values=[...colors.matchAll(/--week-accent:(#[a-f0-9]+)/g)].map(m=>m[1]);assert.equal(new Set(values).size,15);
 const hub=await readFile('lendet/2026-2027/mobile/index.html','utf8');assert.equal([...hub.matchAll(/class="week" data-week=/g)].length,15);assert.ok(hub.includes('data-publication-status'));
 for(let n=1;n<=15;n++){const page=await readFile(`lendet/2026-2027/mobile/java-${String(n).padStart(2,'0')}/index.html`,'utf8');assert.ok(page.includes(`data-week="${n}"`));assert.ok(page.includes('/assets/week-colors.css'));assert.ok(page.includes('1. Ligjërata'));}
});

test('week 5 lecture and lab always show questions before answer reveals',async()=>{
 const {validateSlideQuestions}=await import('../scripts/week05-slide-contract.mjs');
 assert.throws(()=>validateSlideQuestions([{answer:'Një përgjigje pa pyetje'}],'lab'),/question/);
 assert.throws(()=>validateSlideQuestions([{quiz:{question:'Voto'}}],'lecture'),/question/);
 for(const [kind,name]of [['lecture','ligjerates'],['lab','ushtrimeve']]){
  const slides=JSON.parse(await readFile(`materials/week-05/${kind}-slides.json`,'utf8'));const html=await readFile(`lendet/2026-2027/mobile/java-05/prezantimi-${name}.html`,'utf8');
  validateSlideQuestions(slides,kind);
  for(const [i,slide]of slides.entries()){
   if(slide.answer){const question=`id="question-${i}">${slide.question}</p><button class="reveal" aria-describedby="question-${i}"`;assert.ok(html.includes(question),`${kind} slide ${i+1}: question must immediately precede its associated button`);}
   if(slide.quiz){const question=`id="quiz-question-${i}">${slide.quiz.question}</p><div class="quiz-actions"><button class="quiz-reveal" aria-describedby="quiz-question-${i}"`;assert.ok(html.includes(question),`${kind} slide ${i+1}: quiz question must precede the reveal controls`);}
  }
 }
});

test('week 6 delivers matching guided examples, valid student decks and animation links',async()=>{
 const base='lendet/2026-2027/mobile/java-06/';
 const story=JSON.parse(await readFile('materials/week-06/lecture-slides.json','utf8'));
 assert.equal(story.filter(slide=>slide.quiz).length,3);
 assert.ok(story[0].body.join(' ').includes('Dritoni'));
 assert.ok(!JSON.stringify(story).includes('autobus'));
 for(const slide of story)for(const cue of slide.visual||[]){assert.ok(cue.label&&cue.note);assert.ok((await readFile('assets/week06-icons/'+cue.icon+'.svg','utf8')).includes('<svg'));}

 const manifest=JSON.parse(await readFile('materials/manifest.json','utf8'));
 const guide=await readFile(base+'ushtrimet.html','utf8');
 const examples=JSON.parse(await readFile('materials/week-06/example-files.json','utf8'));
 const decode=s=>s.replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&quot;','"').replaceAll('&amp;','&');
 const copied=[...guide.matchAll(/data-example-file="([^"]+)"[\s\S]*?<pre><code>([\s\S]*?)<\/code>/g)];
 assert.equal(copied.length,6);
 for(const [,file,code]of copied)assert.equal(decode(code),examples[file]);
 for(const [key,count]of [['lecture6',20],['lab6',14]]){
  const entry=manifest[key];assert.equal(sha256(await readFile(entry.file)),entry.sha256);
  const {stdout}=await execFileAsync('unzip',['-Z1',entry.file]);const paths=stdout.split('\n');
  assert.equal(paths.filter(p=>/^ppt\/slides\/slide\d+\.xml$/.test(p)).length,count);
  assert.ok(!paths.some(p=>/^ppt\/notes(?:Slides|Masters)\//.test(p)));
  const {stdout:rels}=await execFileAsync('unzip',['-p',entry.file,'ppt/slides/_rels/*.rels']);
  assert.ok(rels.includes('java-06/infrastructure.html'));
 }
 for(const file of ['index.html','ushtrimet.html','prezantimi-ligjerates.html','prezantimi-ushtrimeve.html','infrastructure.html','infrastructure.js','infrastructure.svg','week-06.js','week-06.css','icon-192.png','icon-512.png','java-06-model.md']){
  if(file.endsWith('.html')){
   assert.ok((await readFile('materials/week-06/'+file,'utf8')).includes('href="/'+base+file+'"'));
  }else assert.deepEqual(await readFile(base+file),await readFile('materials/week-06/'+file));
 }
});
