import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
const sql=postgres(process.env.DATABASE_URL!,{max:1,onnotice:()=>{}});
async function api(page:Page,path:string,method='GET',data?:unknown){return page.evaluate(async({path,method,data})=>{const r=await fetch(path,{method,headers:data===undefined?undefined:{'content-type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)});return {status:r.status,body:await r.json()};},{path,method,data});}
async function login(page:Page,persona:'professor'|'studentOne'|'studentTwo'){
 await page.goto('/');expect((await api(page,'/api/test/session','POST',{persona})).status).toBe(200);
}
async function setup(page:Page){
 await login(page,'professor');expect((await api(page,'/api/admin/bootstrap','POST')).status).toBe(201);
 expect((await api(page,'/api/admin/course-setup','POST')).status).toBe(200);
 const [semester]=await sql`select id from semesters where status='active'`;
 for(const [id,login,name,index] of [['900000002','e2e-arta','Arta Kola','ROLE-001'],['900000003','e2e-besa','Besa Duka','ROLE-002']]){
  const [user]=await sql`insert into users(github_id,github_username,name) values (${id},${login},${name}) returning id`;
  await sql`insert into roster(semester_id,student_id,full_name,email,group_name,user_id,activated_at) values (${semester.id},${index},${name},${index.toLowerCase()+'@example.test'},'G1',${user.id},now())`;
 }
}
test.beforeEach(async()=>{await sql`truncate users, semesters, request_limits restart identity cascade`;});
test.afterAll(async()=>{await sql.end();});
test('anonymous professor OAuth entrance preserves week, type and group instead of showing a student card',async({page})=>{
 const target='/staff/qr?week=10&kind=lab&group=G2';
 await page.goto(target);await page.getByRole('link',{name:'Hyr me GitHub',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Hyrja e profesorit'})).toBeVisible();
 expect(new URL(page.url()).searchParams.get('callbackUrl')).toContain(target);
 await expect(page.getByRole('button',{name:'Hyr me GitHub'})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Karta e studentit',exact:true})).toHaveCount(0);
 await page.goto('/progress?callbackUrl='+encodeURIComponent(target));
 await expect(page.getByRole('heading',{name:'Hyrja e profesorit'})).toBeVisible();
});
for(const width of [320,375,1280]){
 test(`professor/student routes and account switching remain separate at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:900});await setup(page);
  for(const route of ['/','/student','/student/activate','/check-in','/colloquium']){
   await page.goto(route);await expect(page).toHaveURL(route==='/colloquium'?/\/staff\/colloquium$/:/\/staff$/);
   await expect(page.getByText('Profili i studentit',{exact:true})).toHaveCount(0);
  }
  await page.goto('/progress');await expect(page.getByRole('heading',{name:'Regjistri i studentëve · Profesori Arben'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Arta Kola',exact:true})).toHaveCount(0);
  for(const [persona,name,other] of [['studentOne','Arta Kola','Besa Duka'],['studentTwo','Besa Duka','Arta Kola']] as const){
   await login(page,persona);await page.goto('/progress');
   await expect(page.getByRole('heading',{name,exact:true})).toBeVisible();
   await expect(page.getByRole('heading',{name:other,exact:true})).toHaveCount(0);
   await expect(page.getByText('Karta jote',{exact:true})).toBeVisible();
   await page.reload();await expect(page.getByRole('heading',{name,exact:true})).toBeVisible();
   await page.goto('/student');await expect(page.getByText('Profili i studentit',{exact:true})).toBeVisible();
   await page.goto('/staff');await expect(page.getByRole('heading',{name:'Kërkohet hyrja e profesorit'})).toBeVisible();
   expect((await api(page,'/api/course/launch','POST',{week:10,kind:'lab',group:'G1'})).status).toBe(403);
   await page.getByRole('link',{name:'Hyr me GitHub',exact:true}).click();
   await expect(page.getByText(/Kjo llogari nuk ka qasje si profesor/)).toBeVisible();
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
   await page.getByRole('button',{name:'Dil / Ndërro llogarinë'}).click();
   await expect(page.getByRole('heading',{name:'Hyrja e profesorit'})).toBeVisible();
   await expect(page.getByText(/Aktualisht je i kyçur/)).toHaveCount(0);
  }
  await login(page,'professor');await page.goto('/signin?callbackUrl=%2Fstaff%2Freport%3Fweek%3D7');await expect(page).toHaveURL(/\/staff\/report\?week=7$/);
 });
}

test('GitHub authorization requests an account choice rather than silently reusing a student account',async({page})=>{
 await page.route('https://github.com/login/oauth/authorize**',route=>route.fulfill({status:200,contentType:'text/html',body:'<h1>Isolated GitHub authorization boundary</h1>'}));
 await page.goto('/signin?callbackUrl=%2Fstaff');
 await page.getByRole('button',{name:'Hyr me GitHub',exact:true}).click();
 await expect(page).toHaveURL(/^https:\/\/github.com\/login\/oauth\/authorize/);
 const target=new URL(page.url());
 expect(target.searchParams.get('prompt')).toBe('select_account');
 expect(target.searchParams.get('state')).toBeTruthy();
 expect(target.searchParams.get('scope')).toContain('read:user');
});
test('role navigation fits narrow phones with larger browser fonts',async({page})=>{
 await page.setViewportSize({width:320,height:850});
 for(const path of ['/','/student','/signin?callbackUrl=%2Fstaff']){
  await page.goto(path);
  await page.evaluate(()=>{document.documentElement.style.fontFamily='Arial, sans-serif';document.documentElement.style.fontSize='18px';});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await expect(page.getByRole('navigation',{name:'Navigimi kryesor'}).getByRole('link',{name:'Profesori · Paneli'})).toBeVisible();
 }
});

test('the student dashboard displays only the current student’s latest marks',async({page},info)=>{
 await setup(page)
 const [first]=await sql`select id from roster where student_id='ROLE-001'`
 for(const [version,mark] of [32,38].entries()){
  expect((await api(page,'/api/staff/piket','POST',{id:first.id,version,marks:[8,9,7,mark]})).status).toBe(200)
 }
 await page.route('**/api/staff/piket?source=github',route=>route.fulfill({json:[]}))
 await page.goto('/staff/piket')
 const row=page.getByRole('row').filter({hasText:'Arta Kola'})
 await expect(row.locator('td[data-label="Totali /100"]')).toHaveText('62')
 for(const width of [390,1366]){
  await page.setViewportSize({width,height:900})
  await expect(page.locator('.faculty-nav')).toHaveCount(1)
  await page.evaluate(()=>document.fonts.ready)
  await page.screenshot({path:info.outputPath('same-state-'+width+'.png'),fullPage:width===390})
 }
 for(const persona of ['studentOne','studentTwo'] as const){
  await login(page,persona)
  await page.goto('/progress')
  if(persona==='studentOne'){
   await expect(page.locator('.metrics')).toContainText('62')
   await expect(page.locator('.marks')).toContainText('Vlerësim nga profesori')
  }
  const presentation=page.locator('.marks .line').last()
  await expect(presentation).toContainText(persona==='studentOne'?'38 / 40':'Në pritje')
  for(const width of [390,1366]){
   await page.setViewportSize({width,height:850})
   await expect(page.locator('.a2')).toBeVisible()
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
   if(persona==='studentOne')await page.screenshot({path:info.outputPath('a2-'+width+'.png'),fullPage:true})
  }
  for(const label of ['Pikët','Detyrat','Vijueshmëria','Karta ime']){
   await page.locator('.tab').getByText(label,{exact:true}).click()
   await expect(page.locator('.tab [aria-current]')).toHaveText(label)
  }
 }
})

test('faculty shortcuts, group filtering, editing and mobile marks',async({page},info)=>{
 await setup(page)
 let reads=0
 await page.route('**/api/staff/piket?source=github',route=>{
  reads++
  return route.fulfill({json:[]})
 })
 await sql`update roster set group_name='G2' where student_id='ROLE-002'`
 for (const width of [390,1366]){
  await page.setViewportSize({width,height:910})
  await page.goto('/staff')
  await expect(page.locator('#course-qr-title')).toBeVisible()
  await expect(page.getByText('Duke ngarkuar panelin…')).toHaveCount(0)
  await page.evaluate(()=>document.fonts.ready)
  await page.screenshot({path:info.outputPath('faculty'+width+'.png')})
  await page.locator('.faculty-nav a[href="/staff/piket"]').click()
  await expect(page.getByRole('rowheader',{name:/Arta Kola/})).toBeVisible()
  await expect(page.getByRole('button',{name:'Rifresko pikët'})).toBeEnabled({timeout:40000})
  const initialReads=reads
  await page.getByRole('button',{name:'Rifresko pikët'}).click()
  await expect.poll(()=>reads).toBeGreaterThan(initialReads)
  await expect(page.getByRole('button',{name:'Rifresko pikët'})).toBeEnabled()
  await page.screenshot({path:info.outputPath('points'+width+'.png')})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  await page.getByLabel('Grupi',{exact:true}).selectOption('G1')
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await page.getByRole('button',{name:'Pikët dhe javët'}).click()
  await expect(page.getByRole('dialog')).toContainText('Arta Kola')
  await page.screenshot({path:info.outputPath('edit'+width+'.png')})
  await page.locator('dialog input[name="3"]').fill('35')
  await page.getByRole('button',{name:'Ruaj pikët'}).click()
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await expect(page.locator('tbody tr')).toContainText('35')
  await page.getByRole('button',{name:'Pastro filtrat'}).click()
  await expect(page.locator('tbody tr')).toHaveCount(2)
  await page.locator('.faculty-nav a[href="/staff/report"]').click()
  await expect(page.locator('.report-filters')).toBeVisible()
  await page.screenshot({path:info.outputPath('presence'+width+'.png')})
 }
})

test('direct student links preserve the chosen section across refresh and history',async({page},info)=>{
 await page.goto('/progress?view=vijueshmeria')
 await expect(page.locator('.entry-target')).toContainText('Vijueshmëria ime')
 await page.screenshot({path:info.outputPath('entry.png')})
 await setup(page)
 await login(page,'studentOne')
 for(const width of [390,1366,320]){
  await page.setViewportSize({width,height:860})
  for(const [key,title] of [['piket','Pikët'],['detyrat','Detyrat'],['vijueshmeria','Vijueshmëria']]){
   await page.goto('/progress?view='+key)
   await expect(page.locator('.tab [aria-current]')).toHaveText(title)
   await expect(page.getByRole('heading',{name:title,exact:true,level:1})).toBeVisible()
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
   await page.screenshot({path:info.outputPath(key+width+'.png')})
  }
  await page.locator('.tab').getByText('Karta ime').click()
  await page.locator('.summary-strip').getByText(/Pa dorëzuar/).click()
  await expect(page.locator('.filters [aria-pressed=true]')).toHaveText('Pa dorëzuar')
  await expect(page).toHaveURL(/view=detyrat/)
  await page.goBack()
  await expect(page.locator('.summary-strip')).toBeVisible()
  await page.goForward()
  await page.reload()
  await expect(page.locator('.tab [aria-current]')).toHaveText('Detyrat')
 }
})

test('four digits register lecture and lab separately, only once and before the deadline',async({page,browser},info)=>{
 test.setTimeout(180_000)
 await setup(page)
 const student=await browser.newPage({viewport:{width:375,height:840}})
 try {
  await login(student,'studentOne')
  const codes:string[]=[]
  for(const kind of ['lecture','lab']){
   await page.goto('/staff/qr?week=3&kind='+kind+'&group=G1')
   const pin=page.locator('.pin-display strong')
   await expect(pin).toHaveText(/^[0-9]{4}$/)
   const code=await pin.innerText()
   expect(codes).not.toContain(code)
   codes.push(code)
   await page.reload()
   await expect(pin).toHaveText(code)
   await page.screenshot({path:info.outputPath(kind+'.png')})
   await student.goto('/progress?view=vijueshmeria')
   await student.locator('.pin-link').click()
   const input=student.getByLabel('Kodi 4-shifror i profesorit')
   const send=student.getByRole('button',{name:'Konfirmo praninë'})
   if(kind==='lecture'){
    await input.fill('000')
    await expect(send).toBeDisabled()
    await input.fill(code==='0000'?'0001':'0000')
    await send.click()
    await expect(student.locator('main [role=alert]')).toContainText('gabuar')
    await student.getByText('Shkruaj kod tjetër').click()
   }
   await input.fill(code)
   await student.screenshot({path:info.outputPath('student.png')})
   await send.click()
   await expect(student.getByText('Vijueshmëria u konfirmua')).toBeVisible()
   await expect(page.getByText('Arta Kola',{exact:true})).toBeVisible()
   const again=await api(student,'/api/check-in','POST',{token:code})
   expect(again.body.duplicate).toBe(true)
   const rows=await sql`select cs.kind,extract(epoch from cs.checkin_ends_at-cs.updated_at) as lifetime from attendance_records ar join class_sessions cs on cs.id=ar.session_id`
   expect(rows).toHaveLength(codes.length)
   expect(Number(rows.find(r=>r.kind===kind)?.lifetime)).toBe(120)
  }
  if(process.env.WAIT_FOR_PIN_EXPIRY){
   await expect(page.locator('.pin-display')).toHaveCount(0,{timeout:125_000})
   await page.waitForTimeout(500)
  }else{
   await sql`update class_sessions set checkin_ends_at=clock_timestamp()-interval '1 second' where state='open'`
  }
  await login(student,'studentTwo')
  for(const token of codes){
   const result=await api(student,'/api/check-in','POST',{token})
   expect(result.status).toBe(409)
  }
  expect(await sql`select id from attendance_records`).toHaveLength(2)
 }finally{await student.close()}
})

test('private printable list includes only confirmed students and retains visiting groups',async({page,browser},info)=>{
 await setup(page)
 const student=await browser.newPage()
 try{
  await page.goto('/staff/qr?week=3&kind=lab&group=G2')
  const pin=await page.locator('.pin-display strong').innerText()
  await login(student,'studentOne')
  expect((await api(student,'/api/check-in','POST',{token:pin})).status).toBe(200)
  await page.getByText('Lista për printim →').click()
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await expect(page.locator('tbody')).toContainText('Arta Kola')
  await expect(page.locator('tbody')).toContainText('G1')
  await expect(page.locator('tbody')).not.toContainText('Besa Duka')
  await student.goto(page.url())
  await expect(student.locator('.presence')).toHaveCount(0)
  await page.setViewportSize({width:320,height:820})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await page.emulateMedia({media:'print'})
  await expect(page.locator('.presence nav')).toBeHidden()
  await expect(page.locator('tbody')).toBeVisible()
  await page.pdf({format:'A4',path:info.outputPath('private.pdf')})
 }finally{await student.close()}
})

test('professor opens all four class slots from the weekly calendar and returns to a chosen list after login',async({page,browser},info)=>{
 await setup(page)
 await page.goto('/staff')
 await expect(page.getByText('Duke ngarkuar panelin…')).toHaveCount(0)
 await page.locator('.hour-weeks a[href="#ora-14"]').click()
 const week=page.locator('#ora-14')
 await expect(week.locator('.hour-slot')).toHaveCount(4)
 await expect(week).toContainText('18:15')
 await week.locator('[data-group="G2"] a[href*="kind=lab"]').click()
 await expect(page.locator('#projector-title')).toContainText('Java 14 · Ushtrime · G2')
 await page.locator('.all-hours').click()
 await expect(page).toHaveURL(/\/staff\/oret$/)
 await page.locator('.hour-weeks a[href="/staff/oret?week=14"]').click()
 const labList=page.locator('[data-current-qr-week="14"] [data-group="G2"] .hour-slot').filter({hasText:'Ushtrime'}).locator('.hour-list')
 await expect(labList).toBeVisible()
 await labList.click()
 await expect(page.locator('.presence h1')).toHaveText('Lista e të pranishmëve')
 const path=page.url().replace(process.env.E2E_BASE_URL!,'')
 const guest=await browser.newPage()
 try{
  await guest.goto(path)
  await expect(guest.getByText('Hyrja e profesorit',{exact:true})).toBeVisible()
  const signin=guest.url()
  expect(new URL(signin).searchParams.get('callbackUrl')).toBe(path)
  await login(guest,'professor')
  await guest.goto(signin)
  await expect(guest).toHaveURL(page.url())
  await expect(guest.locator('.presence article')).toContainText('Ushtrime 14 · G2')
  await guest.goto('/staff')
  await guest.getByText('Të pranishmit · Printo listën').click()
  await expect(guest.locator('.presence h1')).toBeVisible()
  await guest.screenshot({path:info.outputPath('list.png')})
 }finally{await guest.close()}
})

test('staff recovery window keeps the original register and admits missing students exactly once',async({page,browser})=>{
 await setup(page)
 const student=await browser.newPage()
 try{
  await page.goto('/staff/qr?week=14&kind=lab&group=G1')
  const old=await page.locator('.pin-display strong').innerText()
  const [hour]=await sql`select id from class_sessions where state='open'`
  const path='/api/class-sessions/'+hour.id+'/state'
  await login(student,'studentOne')
  expect((await api(student,'/api/check-in','POST',{token:old,week:14})).status).toBe(200)
  expect((await api(page,path,'PATCH',{state:'closed',reason:'End initial window'})).status).toBe(200)
  const action={state:'open',reopen:true,reason:'Recovery window'}
  expect((await api(student,path,'PATCH',action)).status).toBe(403)
  expect((await student.request.get('/api/staff/attendance-review?week=14')).status()).toBe(403)
  await page.goto('/staff/prania?sessionId='+hour.id)
  page.once('dialog',dialog=>dialog.accept())
  await page.getByRole('button',{name:'Rihap praninë për 2 minuta'}).click()
  const code=await page.locator('.pin-display strong').innerText()
  expect(code).not.toBe(old)
  expect((await api(student,'/api/check-in','POST',{token:code})).body.duplicate).toBe(true)
  await login(student,'studentTwo')
  expect((await api(student,'/api/check-in','POST',{token:old})).status).toBe(409)
  expect((await api(student,'/api/check-in','POST',{token:code})).status).toBe(200)
  const report=await api(page,'/api/staff/attendance-review?week=14')
  expect(report.status).toBe(200)
  expect(Number(report.body[0].confirmed)).toBe(2)
  expect(report.body[0].unconfirmed).toEqual([])
  expect(await sql`select id from attendance_records where session_id=${hour.id}`).toHaveLength(2)
  expect(await sql`select id from class_sessions where week_number=14 and kind='lab' and group_name='G1'`).toHaveLength(1)
 }finally{await student.close()}
})

test('dedicated hours replaces the legacy fragment and opens a PIN from the right group',async({page})=>{
 await setup(page)
 await page.goto('/staff#course-qr-title')
 await expect(page).toHaveURL(/\/staff\/oret$/)
 for (const width of [390,1280]) {
  await page.setViewportSize({width,height:844})
  await page.goto('/staff/oret?week=14')
  await expect(page.locator('.hour-slot')).toHaveCount(4)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  await expect(page.locator('.hour-weeks a')).toHaveCount(15)
 }
 await page.locator('[data-group="G1"] .hour-slot').filter({hasText:"Ligjëratë"}).getByText("Hap kodin").click()
 await expect(page.locator('.pin-display strong')).toHaveText(/^[0-9]{4}$/)
 await expect(page).toHaveURL(/week=14&kind=lecture&group=G1/)
})

test("professor corrects two records without merging profiles or repeating the transfer", async({page,browser})=>{
 await setup(page)
 await page.goto('/staff/qr?week=14&kind=lab&group=G1')
 await expect(page.locator('.pin-display strong')).toBeVisible()
 const [hour]=await sql`select id,semester_id from class_sessions where state='open'`
 const [target,manual]=await sql`select id from roster where student_id in ('ROLE-001','ROLE-002') order by student_id`
 const [source]=await sql`insert into roster(semester_id,student_id,full_name,group_name) values(${hour.semester_id},'RE-ROLE-001','Arta Kola','G1') returning id`
 await sql`insert into attendance_records(session_id,roster_id,scanned_at) values(${hour.id},${source.id},now())`
 expect((await api(page,'/api/class-sessions/'+hour.id+'/state','PATCH',{state:'closed',reason:'End initial window'})).status).toBe(200)
 const url='/staff/prania/korrigjo?'+new URLSearchParams({hour:hour.id,source:source.id,target:target.id,manual:manual.id})
 const student=await browser.newPage()
 await login(student,'studentOne')
 await student.goto(url)
 await expect(student.locator('#institution')).toHaveCount(0)
 await student.close()
 await page.goto(url)
 await page.locator('#institution').fill('test@universitetiaab.com')
 await page.getByRole('button',{name:'Ruaj korrigjimet e verifikuara'}).click()
 await expect(page.locator('tbody tr')).toHaveCount(2)
 await page.goto(url)
 await expect(page.locator('#institution')).toHaveCount(0)
 const rows=await sql`select r.id,r.email,a.scanned_at from roster r join attendance_records a on a.roster_id=r.id where session_id=${hour.id}`
 expect(rows.find(r=>r.id===target.id)?.scanned_at).toBeTruthy()
 expect(rows.find(r=>r.id===manual.id)?.email).toBe('test@universitetiaab.com')
 expect((await sql`select id from roster where id=${source.id}`).length).toBe(1)
})

test('RideShare admits registered email and GitHub after attendance expiry and isolates five personal marks',async({page,browser},info)=>{
 test.setTimeout(95000)
 await setup(page)
 await page.goto('/staff/qr?week=15&kind=lab&group=G1')
 await expect(page.locator('.pin-display strong')).toHaveText(/^\d{4}$/)
 await sql`update qr_challenges set expires_at=now()-interval '1 second'`
 await sql`update class_sessions set checkin_ends_at=now()-interval '1 second' where state='open'`
 const start=await api(page,'/api/ride','POST',{action:'start',scope:'both'})
 expect(start.status).toBe(200)
 const {id:round,invite:code}=start.body.round
 const mail=await browser.newPage({viewport:{width:390,height:844}})
 const gh=await browser.newPage({viewport:{width:390,height:844}})
 const other=await browser.newPage()
 try{
 await mail.goto('/rideshare')
 await mail.getByText('Hyr me emailin e regjistruar').click()
 await mail.screenshot({path:info.outputPath('email.png'),fullPage:true})
 await mail.locator('form:has([name=code]) [name=email]').fill('ROLE-002@example.test')
 await mail.locator('form:has([name=code]) [name=index]').fill('ROLE-001')
 await mail.locator('form:has([name=code]) [name=code]').fill(code)
 await mail.getByText('Hyr në udhëtim →').click()
 await expect(mail.locator('.rd-error')).toContainText('Kontrollo emailin')
 await mail.locator('form:has([name=code]) [name=index]').fill('ROLE-002')
 await mail.getByText('Hyr në udhëtim →').click()
 await expect(mail.locator('h1')).toHaveText('Besa Duka')
 await mail.getByText(/Kërko vend →/).click()
 await expect(mail.getByText(/Shoferë me vende/)).toBeVisible()
 expect((await api(mail,'/api/ride/points')).status).toBe(401)
 await gh.goto('/rideshare')
 await gh.getByText('Hyr me GitHub').click()
 expect(new URL(gh.url()).searchParams.get('callbackUrl')).toBe('/rideshare')
 await gh.route('https://github.com/login/oauth/authorize**',r=>r.fulfill({body:'GitHub'}))
 await gh.getByRole('button',{name:'Hyr me GitHub'}).click()
 await expect(gh).toHaveURL(/^https:\/\/github.com\/login\/oauth\/authorize/)
 await login(gh,'studentOne')
 await gh.goto('/rideshare')
 await expect(gh.locator('h1')).toHaveText('Arta Kola')
 await gh.getByRole('button',{name:'Shofer',exact:true}).click()
 await gh.getByText(/Ofro vende →/).click()
 await mail.getByRole('button',{name:'Kërko',exact:true}).click()
 await gh.getByRole('button',{name:'Prano'}).click()
 await expect(mail.getByText('Vendi është i yti.')).toBeVisible()
 expect(await sql`select id from attendance_records`).toHaveLength(0)
 await page.route('**/api/staff/piket?source=github',r=>r.fulfill({json:[]}))
 await page.goto('/staff/piket')
 const row=page.getByRole('row').filter({hasText:'Arta Kola'})
 await row.getByText('Pikët dhe javët').click()
 const marks=[8,9,7.5,38,26]
 for(const [i,v] of marks.entries())await page.locator('dialog input[name="'+i+'"]').fill(String(v))
 await page.screenshot({path:info.outputPath('editor.png')})
 await page.getByRole('button',{name:'Ruaj pikët'}).click()
 await expect(row.locator('td[data-label="Totali /100"]')).toHaveText('88.5')
 await gh.reload()
 await gh.locator('.rd-score summary').click()
 await expect(gh.locator('.rd-score')).toContainText('88.5 / 100',{timeout:35000})
 await gh.screenshot({path:info.outputPath('score.png'),fullPage:true})
 expect((await api(gh,'/api/ride/points')).body.marks).toEqual([26,8,9,7.5,38])
 await login(other,'studentTwo')
 expect((await api(other,'/api/ride/points')).body.marks).not.toEqual([26,8,9,7.5,38])
 await gh.goto('/progress?view=piket')
 await expect(gh.locator('.marks')).toContainText('26 / 30')
 await page.reload()
 await row.getByText('Pikët dhe javët').click()
 const field=page.locator('dialog input[name="4"]')
 await expect(field).toHaveValue('26')
 await field.fill('0')
 await page.getByRole('button',{name:'Ruaj pikët'}).click()
 await expect(row.locator('td[data-label="Totali /100"]')).toHaveText('62.5')
 expect((await api(gh,'/api/ride/points')).body.marks[0]).toBe(0)
 await row.getByText('Pikët dhe javët').click()
 await field.fill('')
 await page.getByRole('button',{name:'Ruaj pikët'}).click()
 await expect(page.getByRole('dialog')).not.toBeVisible()
 const [last]=await sql`select marks from course_grade_entries order by revision desc limit 1`
 expect(last.marks).toEqual([8,9,7.5,38,null])
 await login(mail,'studentTwo')
 await mail.goto('/rideshare')
 await expect(mail.locator('.rd-score summary')).toContainText('Pikët e mia')
 expect((await api(page,'/api/ride','POST',{action:'stop',round})).status).toBe(200)
 }finally{await mail.close();await gh.close();await other.close()}
})
