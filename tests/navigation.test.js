import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir, stat} from 'node:fs/promises';
import path from 'node:path';
const read=p=>readFile(p,'utf8');
async function walk(dir){const all=[];for(const entry of await readdir(dir,{withFileTypes:true})){const name=path.join(dir,entry.name);if(entry.isDirectory())all.push(...await walk(name));else all.push(name);}return all;}
test('every new page has valid local links, assets and fragment targets',async()=>{
 const files=['index.html','profesor.html','profili.html',...await walk('lendet'),...await walk('vitet')].filter(p=>p.endsWith('.html'));
 for(const file of files){const html=await read(file);for(const match of html.matchAll(/(?:href|src)="([^"]+)"/g)){
  const url=new URL(match[1].replaceAll('&amp;','&'),'https://arbenl.github.io/'+file);
  if(url.origin!=='https://arbenl.github.io'||url.pathname.startsWith('/arbenl-mobile-assignments-2026-2027/'))continue;
  let target=decodeURIComponent(url.pathname).slice(1)||'index.html';
  let info;try{info=await stat(target);}catch{assert.fail(`${file}: missing ${target}`);}
  if(info.isDirectory())target=path.join(target,'index.html');
  if(url.hash&&target.endsWith('.html')){const body=await read(target);assert.ok(body.includes(`id="${url.hash.slice(1)}"`),`${file}: missing anchor ${url.href}`);}
 }
 }
});
test('week 2 old links redirect to Mobile and current materials stay out of MCC',async()=>{
 const old=await read('materials/java-02/prezantimi-ushtrimeve.html');
 assert.ok(old.includes('/lendet/2026-2027/mobile/java-02/prezantimi-ushtrimeve.html'));
 assert.ok((await read('lendet/2026-2027/mobile/java-02/prezantimi-ushtrimeve.html')).includes('Ushtrimet 2 · RideShare'));
 const mcc=await read('lendet/2026-2027/mccc/index.html');assert.ok(mcc.includes('ende nuk janë publikuar'));assert.ok(!mcc.includes('.pptx'));
});
test('professor landing links to authenticated staff tools without exposing QR links',async()=>{
 const html=await read('profesor.html');
 assert.ok(html.includes('https://aab-mobile-attendance.vercel.app/staff'));
 assert.ok(!html.includes('/staff/qr?'));
 const home=await read('index.html');
 assert.match(home, /<a href="\/profesor.html"[^>]*>.*?Profesor<\/a>/);
 assert.ok(html.includes('href="https://aab-mobile-attendance.vercel.app/staff/piket"'));
 assert.ok(!home.includes('/staff/qr?'));
 assert.ok(! (await read('lendet/2026-2027/mobile/index.html')).includes('/staff/qr'));
});

test('each of fifteen weeks has a home and a consistent submission path',async()=>{
 const hub=await read('lendet/2026-2027/mobile/index.html');
 for(let week=1;week<=15;week++){
  const n=String(week).padStart(2,'0');
  assert.ok(hub.includes(`/java-${n}/`));
  const page=await read(`lendet/2026-2027/mobile/java-${n}/index.html`);
  if(week===12 && !JSON.parse(await read('materials/week-12/publication.json')).published){assert.ok(page.includes('data-publication="unpublished"'));assert.ok(!page.includes('issues/new?'));continue;}
  assert.ok(page.includes('Dorëzo edhe gjatë javës.'),`week ${week}: weekly submission policy missing`);
  assert.ok(page.includes('dorezimet.html'));
  if(week===7 && !JSON.parse(await read('materials/week-07/publication.json')).labsPublished){assert.ok(page.includes('29.10.2026, ora 14:40'));continue;}
  if(week===12){
   for(const path of ['prezantimi-ligjerates.html','ushtrimet.html','prezantimi-ushtrimeve.html','demo/']){
    assert.ok(page.includes(`href="${path}"`),`week 12: missing ${path}`);
    assert.ok((await read('profesor.html')).includes(`/java-12/${path}`),`professor: missing ${path}`);
   }
   const exercises=await read('lendet/2026-2027/mobile/java-12/ushtrimet.html');
   assert.match(exercises,/id="dorezimi"/);
   assert.match(exercises,/issues\/new\?template=mobile-submission\.yml&amp;week=Java%2012/);
   continue;
  }
  if(week===11){
   for(const path of ['prezantimi-ligjerates.html','ushtrimet.html','prezantimi-ushtrimeve.html','demo.html','ushtrimet.html#dorezimi']){
    assert.ok(page.includes(`href="${path}"`),`week 11: missing ${path}`);
   }
   const exercises=await read('lendet/2026-2027/mobile/java-11/ushtrimet.html');
   assert.match(exercises,/id="dorezimi"/);
   assert.match(exercises,/issues\/new\?template=mobile-submission\.yml&amp;week=Java%2011/);
   assert.match(await read('lendet/2026-2027/mobile/java-11/java-11-model.md'),/### Prova 1: Rasti 1/);
   continue;
  }
  if(week===14){
   for(const path of ['prezantimi-ligjerates.html','ushtrimet.html','prezantimi-ushtrimeve.html','ushtrimet.html#dorezimi','demo.html','Ligjerata-14.pdf','Ushtrimet-14.pdf','java-14-model.md']){
    assert.ok(page.includes(`href="${path}"`),`week 14: missing ${path}`);
   }
   const exercises=await read('lendet/2026-2027/mobile/java-14/ushtrimet.html');
   for(const text of ['id="dorezimi"','week=Java%2014','rikontrollo','java-14.md','Rasti 1','Rasti 2','Rasti 3'])assert.ok(exercises.includes(text),text);
   const schedule=JSON.parse(await read('assets/course-schedule.json')).weeks[13];
   assert.equal(schedule.lectureUrl,'/lendet/2026-2027/mobile/java-14/prezantimi-ligjerates.html');
   assert.equal(schedule.labUrl,'/lendet/2026-2027/mobile/java-14/ushtrimet.html');
   continue;
  }
  if(week===13){
   for(const path of ['prezantimi-ligjerates.html','ushtrimet.html','prezantimi-ushtrimeve.html','ushtrimet.html#dorezimi']){
    assert.ok(page.includes(`href="${path}"`),`week 13: missing ${path}`);
   }
   const exercises=await read('lendet/2026-2027/mobile/java-13/ushtrimet.html');
   assert.match(exercises,/id="dorezimi"/);
   assert.match(exercises,/issues\/new\?template=mobile-submission\.yml/);
   continue;
  }
  if(week>=2){
   for(const heading of ['1. Ligjërata','2. Ushtrimet','3. Dorëzimi'])assert.ok(page.includes(heading),`week ${week}: missing ${heading}`);
   assert.ok(page.includes(week<=7 && week>=3?'href="ushtrimet.html"':'href="#hapat"'),`week ${week}: missing exercise entry`);
   assert.ok(page.includes('id="hapat"'),`week ${week}: missing exercise steps`);
   assert.ok(page.includes(week<=7 && week>=3?'4. Dorëzo dhe lexo përgjigjen':'4. Dorëzo detyrën'),`week ${week}: missing final step`);
   assert.ok(page.includes('issues/new?template=mobile-submission.yml'),`week ${week}: missing direct submission`);
  }
  if(week>=3){
   assert.ok(page.includes(`java-${n}.md`));
   assert.ok((await read(`lendet/2026-2027/mobile/java-${n}/java-${n}-model.md`)).includes('Provat që bëra'));
   const exercises=await read(`lendet/2026-2027/mobile/java-${n}/ushtrimet.html`);
   assert.ok(exercises.includes(week===10?'id="dorezimi"':week===9?'Ku e shoh përgjigjen dhe çfarë do të thotë?':week===8?'Hapi 6 · Lexo përgjigjen dhe korrigjo':week===6?'4. Dorëzo dhe lexo përgjigjen':week===4 || week===5 || week===7?'6. Dorëzo dhe lexo përgjigjen':week===3?'5. Merr përgjigjen e GitHub-it':'4. Dorëzo detyrën'),`week ${week}: exercise link stopped working`);
  }
 }
});

test('course abbreviations are explained in student pages and projector slides',async()=>{
 const checks={
  'java-01/index.html':['PWA (Progressive Web App','PRD-në (Product Requirements Document','MVP-së (Minimum Viable Product'],
  'java-02/prezantimi-ligjerates.html':['MVP-së (Minimum Viable Product','PRD (Product Requirements Document'],
  'java-02/prezantimi-ushtrimeve.html':['QR (Quick Response','AI (Artificial Intelligence'],
  'java-04/index.html':['DB (Database','SQL (Structured Query Language'],
  'java-14/index.html':['CI/CD (Continuous Integration / Continuous Delivery']
 };
 for(const [file,terms] of Object.entries(checks)){
  const html=await read(`lendet/2026-2027/mobile/${file}`);
  for(const term of terms)assert.ok(html.includes(term),`${file}: missing ${term}`);
 }
});


test('current Mobile course submission links use the 2026-2027 repository',async()=>{
 const files=(await walk('lendet/2026-2027/mobile')).filter(p=>/\.(html|js|md)$/.test(p));
 for(const file of files){
  const text=await read(file);
  assert.ok(!text.includes('arbenl-mobile-assignments-2025'),`${file}: outdated repository name`);
 }
 const guide=await read('lendet/2026-2027/mobile/dorezimet.html');
 assert.ok(guide.includes('https://github.com/arbenl/arbenl-mobile-assignments-2026-2027/issues/new?template=mobile-submission.yml'));
 const week6=await read('lendet/2026-2027/mobile/java-06/ushtrimet.html');
 assert.ok(week6.includes('arbenl-mobile-assignments-2026-2027/issues/new?template=mobile-submission.yml&amp;week=Java%206'));
});
test('Week 14 keeps Arta as passenger and Dritoni as driver of U7',async()=>{
 const week='lendet/2026-2027/mobile/java-14/';
 for(const file of ['prezantimi-ligjerates.html','prezantimi-ushtrimeve.html','ushtrimet.html','demo.html']){
  const page=await read(week+file);
  assert.match(page,/Arta · K2 · Në pritje|Arta kërkon vend në U7/,file);
  assert.match(page,/Dritoni · (?:vozitës i )?U7/,file);
  assert.doesNotMatch(page,/Arta (?:pranon|ofron)|Beni kërkon vend/,file);
 }
});
test('home views follow the shared schedule and separate submission from classroom tools',async()=>{
 const {weeks}=JSON.parse(await read('assets/course-schedule.json'));
 for(const [file,prof] of [['index.html',false],['profesor.html',true]]){
  const page=await read(file);
  const blocks=[...page.matchAll(/<template data-week="(\d+)" data-date="([^"]+)">([\s\S]*?)<\/template>/g)];
  assert.equal(blocks.length,weeks.length);
  for(const [index,w] of weeks.entries()){
   const [,number,date,html]=blocks[index];
   assert.equal(+number,w.week);
   assert.equal(date,w.date);
   if(w.lectureUrl)assert.ok(html.includes(w.lectureUrl));
   if(w.labUrl)assert.ok(html.includes(prof?w.weekUrl+'prezantimi-ushtrimeve.html':w.labUrl));
   assert.equal(html.includes('issues/new?'),!prof&&w.published!==false);
   if(!prof&&w.published!==false)assert.ok(html.includes('week=Java%20'+w.week+'"'));
  }
 }
 const catalog=await read('lendet/index.html');
 for(const year of ['2025-2026','2026-2027'])assert.ok(catalog.includes('<option value="'+year+'">'));
});

test('weekly menus keep each existing guide, projector and GitHub submission in its own week',async()=>{
 const {weeks}=JSON.parse(await read('assets/course-schedule.json'));
 for(const w of weeks){
  const folder=w.weekUrl.slice(1);
  const files=await readdir(folder);
  for(const file of files.filter(name=>['index.html','ushtrimet.html'].includes(name))){
   const html=await read(folder+file);
   const menus=[...html.matchAll(/<div class="course-strip"[^>]*><div>(.*?)<\/div><\/div>/g)];
   assert.equal(menus.length,1,folder+file);
   const menu=menus[0][1];
   assert.equal((menu.match(/aria-current="page"/g)||[]).length,1,folder+file);
   if(w.published===false){assert.ok(!menu.includes('issues/new'));continue;}
   assert.ok(menu.includes('week=Java%20'+w.week+'"'));
   if(w.lectureUrl)assert.ok(menu.includes(w.lectureUrl));
   if(w.labUrl)assert.ok(menu.includes(w.labUrl)&&menu.includes(w.weekUrl+'prezantimi-ushtrimeve.html'));
  }
 }
});

test('catalogue, archive and profile share the portal navigation and current section',async()=>{
 const pages=[
  ['lendet/index.html','Lëndët'],['profili.html','Profili'],
  ['vitet/2025-2026/index.html','Arkiva'],['vitet/2026-2027/index.html','Lëndët'],
  ['lendet/2026-2027/mccc/index.html','Lëndët'],
  ...['mobile','mccc'].flatMap(course=>['index.html','udhezim-provim.html'].map(file=>['lendet/2025-2026/'+course+'/'+file,'Arkiva']))
 ];
 for(const [file,section] of pages){
  const html=await read(file);
  for(const asset of ['home.css','directory.css','catalog.js'])assert.ok(html.includes('/assets/'+asset+'?v='),file);
  const nav=html.match(/<nav aria-label="Navigimi kryesor">([\s\S]*?)<\/nav>/)[1];
  assert.deepEqual([...nav.matchAll(/aria-current="page">([^<]+)/g)].map(m=>m[1]),[section],file);
  for(const url of ['/','/profesor.html','/lendet/','/vitet/2025-2026/','/profili.html'])assert.ok(nav.includes('href="'+url+'"'),file);
  assert.ok(!html.includes('/assets/catalog.css'),file);
 }
 assert.ok((await read('profili.html')).includes('href="/lendet/">Shfleto lëndët'));
});

test('students can reach all three private views from home, the course and every week',async()=>{
 const root='lendet/2026-2027/mobile';
 for(const file of ['index.html',root+'/index.html',...Array.from({length:15},(_,i)=>root+'/java-'+String(i+1).padStart(2,'0')+'/index.html')]){
  const html=await read(file);
  for(const view of ['piket','detyrat','vijueshmeria']){
   assert.ok(html.includes('href="https://aab-mobile-attendance.vercel.app/progress?view='+view+'"'),file+' → '+view);
  }
  if(file!=='index.html')assert.equal(html.match(/class="study-nav"/g)?.length,1,file);
 }
});

test('each week has one attendance form bound to its own week, with a private code field',async()=>{
 for(let week=1;week<=15;week++){
  const html=await read('lendet/2026-2027/mobile/java-'+String(week).padStart(2,'0')+'/index.html');
  const forms=html.match(/<form id="prania".*?<\/form>/g);
  assert.equal(forms?.length,1);
  assert.ok(forms[0].includes('data-week="'+week+'"'));
  assert.ok(forms[0].includes('check-in#week='+week+'"'));
  assert.ok(!forms[0].includes(' name='));
  assert.ok(html.includes('/assets/weekly-attendance.js?v='));
 }
});
