import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read=p=>readFile(p,'utf8');
test('the course hub describes published week 6–10 presentations truthfully',async()=>{
 const html=await read('lendet/2026-2027/mobile/index.html');
 for(const week of [6,7,8,9,10]){
  const article=html.split(`id="week-${week}"`)[1].split('</article>')[0];
  assert.ok(!article.includes('prezantimi do të shtohet'),`Week ${week}: published presentation described as missing`);
 }
 assert.ok(!html.includes('Prezantime: javët 1–5'));
});
test('first entry instructions distinguish in-class QR registration from optional GitHub setup',async()=>{
 const html=await read('lendet/2026-2027/mobile/index.html');
 assert.ok(!html.includes('student/activate">Si regjistrohem me QR?'),'QR instructions must not lead into the GitHub-only form');
});
test('publicly served authoring pages resolve links against their published course location',async()=>{
 const {readdir}=await import('node:fs/promises');
 for(const directory of await readdir('materials',{withFileTypes:true})){
  if(!directory.isDirectory()||!/^week-\d{2}$/.test(directory.name))continue;
  for(const file of await readdir('materials/'+directory.name)){
   if(!file.endsWith('.html'))continue;
   const html=await read('materials/'+directory.name+'/'+file);
   if(!/<head[\s>]/i.test(html))continue;
   const week=directory.name.slice(-2);
   if(Number(week)>=3 && Number(week)<=8) {
    const path=`/lendet/2026-2027/mobile/java-${week}/${file}`;
    assert.ok(html.includes('src="/assets/legacy-navigation.js"'));
    assert.ok(html.includes('href="https://arbenl.github.io'+path+'"'));
    assert.ok(html.includes('content="0;url='+path+'"'));
    assert.ok(html.includes('href="'+path+'"'));
    const target=await read(path.slice(1));
    assert.ok(target.length>900 && !target.includes('legacy-navigation.js'));
    continue;
   }
   assert.ok(html.includes(`<base href="/lendet/2026-2027/mobile/java-${week}/`),`Direct source page ${directory.name}/${file} has broken relative resources`);
  }
 }
});
test('all complete site documents have valid resources, fragments and unique IDs',async()=>{
 const {execFileSync}=await import('node:child_process');
 const report=JSON.parse(execFileSync('python3',['scripts/audit-site-links.py'],{encoding:'utf8'}));
 assert.ok(report.pages>=100);
 assert.deepEqual(report.findings,[]);
});
test('week 12 publication matches both shared calendars and the course hub',async()=>{
 const {published}=JSON.parse(await read('materials/week-12/publication.json'));
 const base='/lendet/2026-2027/mobile/java-12/';
 for(const file of ['assets/course-schedule.json','attendance-app/lib/attendance/course-schedule.json']){
  const week=JSON.parse(await read(file)).weeks.find(w=>w.week===12);
  assert.equal(week.published!==false,published);
  assert.equal(week.lectureUrl,published?base+'prezantimi-ligjerates.html':null);
  assert.equal(week.labUrl,published?base+'ushtrimet.html':null);
 }
 const article=(await read('lendet/2026-2027/mobile/index.html')).split('id="week-12"')[1].split('</article>')[0];
 assert.ok(article.includes(published?'Prezantimi dhe ushtrimet janë publikuar.':'Materialet ende nuk janë publikuar.'));
});
test('weekly submission links select their own GitHub dropdown option',async()=>{
 const {readdir}=await import('node:fs/promises');
 for(let week=1;week<=15;week++){
  const dir='lendet/2026-2027/mobile/java-'+String(week).padStart(2,'0');
  let found=0;
  for(const file of await readdir(dir,{recursive:true})){
   if(!file.endsWith('.html'))continue;
   for(const [,href] of (await read(dir+'/'+file)).matchAll(/href="([^"]*template=mobile-submission.yml[^"]*)"/g)){
    assert.equal(new URL(href.replaceAll('&amp;','&')).searchParams.get('week'),'Java '+week,file);
    found++;
   }
  }
  assert.ok(found>0,dir);
 }
});
