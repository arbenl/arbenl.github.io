import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
async function api(page: Page, path: string, data?: unknown) {
 return page.evaluate(async ({ path, data }) => { const response = await fetch(path, { method: data === undefined ? 'GET' : 'POST', headers: data === undefined ? undefined : { 'content-type': 'application/json' }, body: data === undefined ? undefined : JSON.stringify(data) }); return { status: response.status, body: await response.json() }; }, { path, data });
}
async function noOverflow(page: Page) { expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width); }
async function register(page: Page, link: string, firstName: string, lastName: string, id: string, screenshot?: string) {
 await page.goto(link);
 await expect(page.getByRole('form', { name: 'Hyr në kolokvium' })).toBeVisible();
 await expect(page).toHaveURL(url => url.pathname === '/colloquium' && url.search === new URL(link).search && !url.hash);
 if (screenshot) await page.screenshot({ path: screenshot, fullPage: true });
 await page.getByLabel('Emri', { exact: true }).fill(firstName);
 await page.getByLabel('Mbiemri', { exact: true }).fill(lastName);
 await page.getByLabel('Indeksi', { exact: true }).fill(id);
 await page.getByLabel('Emaili i fakultetit ose privat', { exact: true }).fill(`${id}@example.com`);
 await page.getByRole('button', { name: 'Hyr në grup', exact: true }).click();
 await expect(page.getByRole('heading', { name: 'Je në pritje të profesorit' })).toBeVisible();
}
async function setup(professor: Page) {
 await professor.goto('/');
 expect((await api(professor, '/api/test/session', { persona: 'professor' })).status).toBe(200);
 expect((await api(professor, '/api/admin/bootstrap', {})).status).toBe(201);
 expect((await api(professor, '/api/admin/course-setup', {})).status).toBe(200);
 await professor.goto('/staff/colloquium');
 const opened = professor.waitForResponse(response => response.url().endsWith('/api/staff/colloquium') && response.request().method() === 'POST');
 await professor.getByRole('button', { name: 'Hap pritjen për G1' }).click();
 const openResponse = await opened;
 expect(await openResponse.json()).toMatchObject({ rooms: expect.any(Array) });
 expect(openResponse.status()).toBe(200);
 const link = await professor.getByLabel('Lidhja për studentët').inputValue();
 expect(link).toContain('#room=');
 await professor.getByRole('button', { name: 'Hap pritjen për G2' }).click();
 await professor.reload();
 await expect(professor.getByLabel('Lidhja për studentët').first()).toHaveValue(link);
 await expect(professor.getByRole('img', { name: 'QR-ja e grupit për kolokviumin' })).toHaveCount(2);
 return link;
}
test.beforeEach(async () => { await sql`truncate users, semesters, request_limits restart identity cascade`; });
test.afterAll(async () => { await sql.end(); });
for (const width of [320, 375, 430]) {
 test(`registration, shared start, durable answers, early submit and deadline results at ${width}px`, async ({ browser, page: professor }, info) => {
  await professor.setViewportSize({ width, height: 900 });
  const link = await setup(professor);
  await noOverflow(professor);
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const student = await context.newPage();
  try {
   await register(student, link, 'Test', 'Student', `quiz-${width}`, width === 375 ? info.outputPath('colloquium-375-registration.png') : undefined);
   await noOverflow(student);
   expect((await api(student, '/api/colloquium/state', {})).body.questions).toEqual([]);
   await expect(professor.getByText('Test Student', { exact: true })).toBeVisible();
   if (width === 375) { await student.screenshot({ path: info.outputPath('colloquium-375-waiting.png'), fullPage: true }); await professor.screenshot({ path: info.outputPath('colloquium-375-teacher-lobby.png'), fullPage: true }); }
   const before = (await api(professor, '/api/staff/colloquium')).body;
   expect(before.rooms.every((room: { deadline: string | null }) => room.deadline === null)).toBe(true);
   await student.reload();
   await expect(student.getByRole('heading', { name: 'Je në pritje të profesorit' })).toBeVisible();
   await professor.getByRole('button', { name: 'Fillo G1 · 10 minuta' }).click();
   await expect(student.getByRole('radio')).toHaveCount(30);
   const state = (await api(student, '/api/colloquium/state', {})).body;
   expect(Date.parse(state.room.deadline) - Date.parse(state.room.startedAt)).toBe(600000);
   const staff = (await api(professor, '/api/staff/colloquium')).body;
   expect(staff.rooms.find((room: { groupName: string }) => room.groupName === 'G2').state).toBe('lobby');
   const displayedChoices = await student.locator('.cq-option').allTextContents();
   expect(displayedChoices.every((text, index) => text.startsWith(`${['A', 'B', 'C'][index % 3]}. `))).toBe(true);
   const choice = student.getByRole('radio').first();
   const optionId = await choice.getAttribute('value');
   await choice.check();
   await expect(student.getByText('Të gjitha përgjigjet u ruajtën')).toBeVisible();
   await student.reload();
   await expect(student.locator(`input[value="${optionId}"]`)).toBeChecked();
   expect(await student.locator(".cq-option").allTextContents()).toEqual(displayedChoices);
   await noOverflow(student);
   await student.screenshot({ path: info.outputPath(`colloquium-${width}-live.png`), fullPage: true });
   // Explicit failure and retry exercise real server recovery without losing the local click.
   await student.route('**/api/colloquium/answer', route => route.abort());
   await student.getByRole('radio').nth(1).check();
   await expect(student.getByText(/Ruajtja dështoi/)).toBeVisible();
   await student.waitForTimeout(2700);
   await expect(student.getByRole('radio').nth(1)).toBeChecked();
   await student.unroute('**/api/colloquium/answer');
   await student.getByRole('button', { name: 'Provo ruajtjen përsëri', exact: true }).click();
   await expect(student.getByText('Të gjitha përgjigjet u ruajtën')).toBeVisible();
   // Delay the last save: confirmation must flush it before expected-revision submit.
   await student.route('**/api/colloquium/answer', async route => { await new Promise(resolve => setTimeout(resolve, 400)); await route.continue(); });
   await student.getByRole('radio').nth(3).check();
   await student.getByRole('button', { name: 'Dorëzo para përfundimit' }).click();
   await student.getByRole('button', { name: 'Po, dorëzo përgjigjet' }).click();
   await expect(student.getByRole('heading', { name: 'Përgjigjet u dorëzuan' })).toBeVisible();
   const submitted = (await api(student, '/api/colloquium/state', {})).body;
   expect(submitted.attempt.revision).toBe(3);
   expect(submitted.results).toEqual([]);
   expect(submitted.questions).toEqual([]);
   // Accelerated expiration is confined to this disposable loopback database.
   await sql`update colloquium_rooms set started_at = now() - interval '601 seconds', deadline = now() - interval '1 second' where group_name = 'G1'`;
   await expect(student.getByRole('cell', { name: /\/10$/ })).toBeVisible();
   await expect(student.getByRole('rowheader', { name: 'Test Student' })).toBeVisible();
   // The staff panel polls results every 10 s. Allow a full interval plus network time.
   await expect(professor.getByRole('rowheader', { name: 'Test Student' })).toBeVisible({timeout:15000});
   await noOverflow(professor);
   await student.reload();
   await expect(student.getByRole('rowheader', { name: 'Test Student' })).toBeVisible();
   await noOverflow(student);
   await student.screenshot({ path: info.outputPath(`colloquium-${width}-results.png`), fullPage: true });
   expect(await student.locator('main').innerText()).not.toContain('@example.com');
   expect(await student.evaluate(() => localStorage.length)).toBe(0);
  } finally { await context.close(); }
 });
}
test('remembered profile enters directly and only staff see both results after deadline', async ({ browser, page: professor }) => {
 const link = await setup(professor);
 const first = await browser.newContext({ viewport: { width: 375, height: 812 } });
 const second = await browser.newContext({ viewport: { width: 375, height: 812 } });
 try {
  const arta = await first.newPage(); const besa = await second.newPage();
  await register(arta, link, 'Arta', 'Test', 'arta');
  await register(besa, link, 'Besa', 'Test', 'besa');
  await arta.goto('/student');
  await arta.goto(link);
  await expect(arta.getByRole('heading', { name: 'Je në pritje të profesorit' })).toBeVisible();
  await expect(arta.getByRole('form')).toHaveCount(0);
  await professor.getByRole('button', { name: 'Fillo G1 · 10 minuta' }).click();
  await expect(arta.getByRole('radio')).toHaveCount(30);
  await arta.getByRole('radio').first().check();
  await expect(arta.getByText('Të gjitha përgjigjet u ruajtën')).toBeVisible();
  await sql`update colloquium_rooms set started_at = now() - interval '601 seconds', deadline = now() - interval '1 second' where group_name = 'G1'`;
  await expect(arta.getByRole('rowheader')).toHaveText(['Arta Test']);
  await expect(besa.getByRole('rowheader')).toHaveText(['Besa Test']);
  expect((await api(arta, '/api/colloquium/results')).body.every((row: object) => Object.keys(row).sort().join(',') === 'fullName,groupName,score')).toBe(true);
  // A broken group request must not prevent the independent real results read.
  await professor.route('**/api/staff/colloquium', route => route.abort());
  await professor.reload();
  await expect(professor.getByRole('rowheader')).toHaveText(['Arta Test', 'Besa Test']);
  await expect(professor.getByRole('link', { name: 'Shiko rezultatet', exact: true })).toHaveAttribute('href', '#cq-results');
  await expect(professor.getByRole('button', { name: 'Rifresko rezultatet', exact: true })).toBeEnabled();
 } finally { await first.close(); await second.close(); }
});
test('professor entry routes to group controls while anonymous entry remains available', async ({ browser, page: professor }) => {
 await setup(professor);
 await professor.goto('/colloquium');
 await expect(professor).toHaveURL(/\/staff\/colloquium$/, { timeout: 5000 });
 await expect(professor.getByRole('button', { name: 'Fillo G1 · 10 minuta' })).toBeVisible();
 await expect(professor.locator('main').getByRole('alert')).toHaveCount(0);
 const staff = (await api(professor, '/api/staff/colloquium')).body;
 expect(staff.rooms.every((room: { state: string }) => room.state === 'lobby')).toBe(true);
 const anonymous = await browser.newContext({ viewport: { width: 375, height: 812 } });
 try {
  const entry = await anonymous.newPage();
  await entry.goto('/colloquium');
  await expect(entry).toHaveURL(/\/colloquium$/);
  await expect(entry.getByRole('heading', { name: 'Hyr nga lidhja e grupit' })).toBeVisible();
  await expect(entry.locator('main').getByRole('alert')).toHaveCount(0);
  await expect(entry.locator('main').getByRole('status')).toHaveCount(0);
 } finally { await anonymous.close(); }
});

for (const [group, width] of [['G1', 375], ['G2', 390]] as const) {
 test(`Colloquium II ${group}: enrollment, shared start and durable answers on a phone`, async ({ browser, page: professor }) => {
  await setup(professor);
  await professor.goto('/staff/colloquium?test=2');
  const panel = professor.getByRole('region', { name: `Grupi ${group}` });
  await panel.getByRole('button', { name: `Hap pritjen për ${group}` }).click();
  const link = await panel.getByLabel('Lidhja për studentët').inputValue();
  expect(link).toContain('/colloquium?test=2#room=');
  await expect(panel.getByRole('img', { name: 'QR-ja e grupit për kolokviumin' })).toBeVisible();
  const context = await browser.newContext({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true });
  const student = await context.newPage();
  try {
   const index = `quiz-two-${group.toLowerCase()}`;
   await register(student, link, 'Test', 'Tjetër', index);
   await expect(panel.getByText('Test Tjetër', { exact: true })).toBeVisible();
   expect(await sql`select student_id, full_name, email, group_name from roster where lower(student_id)=${index}`).toEqual([
    { student_id: index, full_name: 'Test Tjetër', email: `${index}@example.com`, group_name: group },
   ]);
   await student.reload();
   await expect(student.getByRole('heading', { name: 'Je në pritje të profesorit' })).toBeVisible();
   await expect(student.getByRole('form', { name: 'Hyr në kolokvium' })).toHaveCount(0);
   await expect(student.getByRole('textbox', { name: 'Përgjigjja e shkurtër' })).toHaveCount(0);
   await panel.getByRole('button', { name: `Fillo ${group} · 10 minuta` }).click();
   await expect(student.getByRole('radio')).toHaveCount(18);
   const active = (await api(student, '/api/colloquium/state', { weekNumber: 12 })).body;
   expect(Date.parse(active.room.deadline) - Date.parse(active.room.startedAt)).toBe(600000);

   const correctChoice = student.getByRole('radio', { name: /Përgjigjja e provës/ }).first();
   await correctChoice.check();
   const fields = student.getByRole('textbox', { name: 'Përgjigjja e shkurtër' });
   await expect(fields).toHaveCount(4);
   await expect(fields.first()).toHaveAttribute('maxlength', '120');
   await fields.first().fill('PROVE.');
   await expect(student.getByText('Të gjitha përgjigjet u ruajtën')).toBeVisible();
   await student.reload();
   await expect(fields.first()).toHaveValue('PROVE.');
   await expect(correctChoice).toBeChecked();
   await noOverflow(student);
   await fields.nth(1).fill('provë');
   await student.getByRole('button', { name: 'Dorëzo para përfundimit' }).click();
   await student.getByRole('button', { name: 'Po, dorëzo përgjigjet' }).click();
   await expect(student.getByRole('heading', { name: 'Përgjigjet u dorëzuan' })).toBeVisible();
   const submitted = (await api(student, '/api/colloquium/state', { weekNumber: 12 })).body;
   expect(submitted.attempt.answers['testonly-8']).toBe('provë');
   expect(submitted.results).toEqual([]);
   await sql`update colloquium_rooms set started_at=now()-interval '601 seconds', deadline=now()-interval '1 second' where week_number=12`;
   await expect(student.getByRole('cell', { name: '3/10' })).toBeVisible();
   await expect(professor.getByRole('cell', { name: '3/10' })).toBeVisible();
  } finally { await context.close(); }
 });
}

test('Colloquium II: phones enter and submit together while the earlier group has ended', async ({ browser, page: professor }) => {
 await setup(professor);
 await professor.goto('/staff/colloquium?test=2');
 const first = professor.getByRole('region', { name: 'Grupi G1' });
 const second = professor.getByRole('region', { name: 'Grupi G2' });
 await first.getByRole('button', { name: 'Hap pritjen për G1' }).click();
 await first.getByRole('button', { name: 'Fillo G1 · 10 minuta' }).click();
 await expect(first.getByText('Kolokviumi në zhvillim')).toBeVisible();
 await sql`update colloquium_rooms set started_at=now()-interval '601 seconds', deadline=now()-interval '1 second' where week_number=12 and group_name='G1'`;
 await second.getByRole('button', { name: 'Hap pritjen për G2' }).click();
 const link = await second.getByLabel('Lidhja për studentët').inputValue();
 const contexts = await Promise.all(Array.from({ length: 12 }, () =>
  browser.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true })));
 try {
  const students = await Promise.all(contexts.map(context => context.newPage()));
  await Promise.all(students.map((page, index) => register(page, link, 'Student', `Provë ${index}`, `quiz-two-load-${index}`)));
  await expect(second.getByRole('heading', { name: '12 studentë të regjistruar' })).toBeVisible();
  await second.getByRole('button', { name: 'Fillo G2 · 10 minuta' }).click();

  await Promise.all(students.map(async page => {
   await expect(page.getByRole('radio')).toHaveCount(18);
   await page.getByRole('radio', { name: /Përgjigjja e provës/ }).first().check();
   await page.getByRole('textbox', { name: 'Përgjigjja e shkurtër' }).first().fill('provë');
   // A failed background refresh must not prevent confirmation of a committed submission.
   await page.route('**/api/colloquium/state', route => route.abort());
   await page.getByRole('button', { name: 'Dorëzo para përfundimit' }).click();
   await page.getByRole('button', { name: 'Po, dorëzo përgjigjet' }).click();
   await expect(page.getByRole('heading', { name: 'Përgjigjet u dorëzuan' })).toBeVisible();
  }));
  expect(await sql`
   select count(*)::int as count from colloquium_attempts a
   join colloquium_rooms r on r.id=a.room_id
   where r.week_number=12 and r.group_name='G2' and a.submitted_at is not null and a.revision=2
  `).toEqual([{ count: 12 }]);
  await sql`update colloquium_rooms set started_at=now()-interval '601 seconds', deadline=now()-interval '1 second' where week_number=12 and group_name='G2'`;
  await Promise.all(students.map(async page => {
   await page.unroute('**/api/colloquium/state');
   await page.reload();
   await expect(page.getByRole('cell', { name: '2/10' })).toBeVisible();
   await expect(page.getByRole('rowheader')).toHaveCount(1);
  }));
 } finally {
  await Promise.all(contexts.map(context => context.close()));
 }
});
