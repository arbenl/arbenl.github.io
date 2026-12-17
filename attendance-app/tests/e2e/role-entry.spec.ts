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
