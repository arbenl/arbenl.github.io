import postgres from "postgres";
import { it, expect, afterAll } from "vitest";
import { readRoster, saveMarks } from "../../lib/attendance/gradebook-server";
import { CURRENT_COURSE } from "../../lib/attendance/current-course";
const url = new URL(process.env.DATABASE_URL!);
if (url.hostname !== "127.0.0.1" || url.pathname !== "/attendance_test")
  throw Error("local only");
const db = postgres(url.href);
afterAll(() => db.end());
it("retains non-submitters, stores revisions, and rejects conflicting saves and other semesters", async () => {
  await db`truncate users,semesters restart identity cascade`;
  const [u] =
    await db`insert into users(name,github_id) values('Prof Test','100') returning id`;
  const staff = {
    userId: u.id,
    githubId: "100",
    githubLogin: "prof",
    role: "professor" as const,
  };
  const [s] =
    await db`insert into semesters(title,week_count,status) values(${CURRENT_COURSE.title},15,'active') returning id`;
  const [r] =
    await db`insert into roster(semester_id,student_id,full_name,group_name) values(${s.id},'TEST-1','Test Student','G1') returning id`;
  const [before] = await readRoster(staff);
  expect(before.accounts).toEqual([]);
  expect(before.attendance?.suggested).toBeNull();
  const [session] =
    await db`insert into class_sessions(semester_id,week_number,kind,group_name,title,state,created_by)
    values(${s.id},3,'lecture','G2','Lecture','closed',${u.id}) returning id`;
  await db`insert into attendance_records(session_id,roster_id,status,scanned_at)
    values(${session.id},${r.id},'present',now())`;
  expect((await readRoster(staff))[0].attendance).toMatchObject({
    present: 1,
    held: 1,
    lecture: { present: 1 },
    suggested: 10,
  });
  expect(await saveMarks(staff, r.id, 0, [0, 9, null, 36.5])).toBe(true);
  expect(await saveMarks(staff, r.id, 0, [9, 9, 9, 9])).toBe(false);
  expect((await readRoster(staff))[0]).toMatchObject({
    manual: [0, 9, null, 36.5],
    version: 1,
  });
  await db`update semesters set title='Other semester' where id=${s.id}`;
  expect(await saveMarks(staff, r.id, 1, [9, 9, 9, 9])).toBe(false);
});
