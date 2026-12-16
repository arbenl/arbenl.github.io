import { GitHubLinkError, parseRepositoryUrl } from "./github-link";

export interface SubmissionIssue {
  number: number;
  title: string;
  body: string | null;
  html_url: string;
  created_at: string;
  user: { id: number; login: string };
  pull_request?: unknown;
}

export interface WeeklySubmission {
  githubId: string;
  login: string;
  week: number;
  number: number;
  url: string;
  repositoryUrl?: string;
}

function submittedRepository(body: string): string | undefined {
  const line = body.match(
    /^### Linku i punës në GitHub[ \t]*\r?\n(?:[ \t]*\r?\n)*([^\r\n]+)/mu,
  )?.[1].trim();
  if (!line) return;
  const value = line.replace(/^<([^>]+)>$/u, "$1").replace(/^\[[^\]]+\]\(([^)]+)\)$/u, "$1");
  try {
    const { owner, repo } = parseRepositoryUrl(value);
    return `https://github.com/${owner}/${repo}`;
  } catch (error) {
    if (!(error instanceof GitHubLinkError)) throw error;
    return;
  }
}

export function parseSubmissions(
  issues: SubmissionIssue[],
): WeeklySubmission[] {
  const unique = new Map<string, WeeklySubmission>();
  for (const issue of issues) {
    if (
      issue.pull_request ||
      issue.created_at < "2026-09-01" ||
      issue.title.includes("[TEST STAFI 2026/2027]")
    )
      continue;
    const body = issue.body ?? "";
    if (!/^### Linku i punës në GitHub\s*$/mu.test(body)) continue;
    const weekField = body.match(/^### Java\s*\n+Java\s+(\d+)\s*$/mu);
    const week = weekField
      ? Number(weekField[1])
      : /^\[MOBILE J02\]/u.test(issue.title)
        ? 2
        : 0;
    if (week < 1 || week > 15) continue;
    const githubId = String(issue.user.id);
    const key = `${githubId}:${week}`;
    const existing = unique.get(key);
    if (!existing || issue.number > existing.number) {
      unique.set(key, {
        githubId,
        login: issue.user.login,
        week,
        number: issue.number,
        url: issue.html_url,
        repositoryUrl: submittedRepository(body),
      });
    }
  }
  return [...unique.values()];
}

export interface SubmissionAccountMapping {
  githubId: string | null;
  submissionGithubIds?: string[];
}
export function mapSubmissionAccounts(
  items: WeeklySubmission[],
  students: SubmissionAccountMapping[] = [],
): WeeklySubmission[] {
  const aliases = new Map<string, string>();
  for (const student of students) {
    if (!student.githubId) continue;
    for (const id of [
      student.githubId,
      ...(student.submissionGithubIds ?? []),
    ]) {
      if (aliases.has(id) && aliases.get(id) !== student.githubId)
        throw new Error("Ambiguous submission account");
      aliases.set(id, student.githubId);
    }
  }
  const unique = new Map<string, WeeklySubmission>();
  for (const item of items) {
    const mapped = {
      ...item,
      githubId: aliases.get(item.githubId) ?? item.githubId,
    };
    const key = `${mapped.githubId}:${mapped.week}`;
    if (!unique.has(key) || unique.get(key)!.number < mapped.number)
      unique.set(key, mapped);
  }
  return [...unique.values()];
}
export async function loadSubmissions(
  students: SubmissionAccountMapping[] = [],
): Promise<WeeklySubmission[]> {
  return mapSubmissionAccounts(parseSubmissions(await fetchIssues()),students);
}
export async function loadGradedWork(){
 return gradedWork(await fetchIssues());
}
function gradedWork(all:SubmissionIssue[]){
 const accepted=all.filter(i=>{
 if(String(i.user.id)===process.env.PROFESSOR_GITHUB_ID || /^\[MOBILE DORËZIM\] TEST TEKNIK\b/iu.test(i.title))return false;
 if(!/^\[MOBILE (?:DORËZIM|J02)\]/u.test(i.title))return false;
 const repo=submittedRepository(i.body??"");
 return repo?.split("/")[3]?.toLowerCase()===i.user.login.toLowerCase();
 });
 const work=parseSubmissions(accepted).map(i=>({author:i.githubId,week:i.week,issue:i.number}));
 if(!work.length) throw Error("No verified submissions available");
 return work;
}
async function fetchIssues(){
  const issues: SubmissionIssue[] = [];
  const headers: Record<string, string> = { Accept: "application/vnd.github+json" };
  const { GITHUB_ID, GITHUB_SECRET } = process.env;
  // Use the server's OAuth app to read the public repository under its own quota.
  if (GITHUB_ID && GITHUB_SECRET) {
    headers.Authorization = `Basic ${Buffer.from(`${GITHUB_ID}:${GITHUB_SECRET}`).toString("base64")}`;
  }
  // Read every page, including closed submissions. Never treat a failed page as no work.
  let cursor = "";
  for (let page = 1; page <= 50; page += 1) {
    const url=`https://api.github.com/repos/arbenl/arbenl-mobile-assignments-2026-2027/issues?state=all&since=2026-09-01T00:00:00Z&sort=created&direction=asc&per_page=100&page=${page}${cursor}`;
    let response = await fetch(url,
      {
        headers,
        redirect: "error",
        next: { revalidate: 300 },
        signal: AbortSignal.timeout(15_000),
      },
    );
    if(response.status===401 && headers.Authorization){
      delete headers.Authorization;
      response=await fetch(url,{headers,redirect:"error",next:{revalidate:300},signal:AbortSignal.timeout(15000)});
    }
    if (!response.ok) throw new Error(`Submissions could not be loaded (GitHub HTTP ${response.status})`);
    const batch = (await response.json()) as SubmissionIssue[];
    issues.push(...batch);
    const next = response.headers.get("link")?.match(/<([^>]+)>;\s*rel="next"/)?.[1];
    if (!next) return issues;
    // GitHub requires its continuation cursor beyond 1,000 records. Keep the
    // authenticated destination fixed; only copy the opaque pagination field.
    const after = new URL(next).searchParams.get("after");
    cursor = after ? "&after=" + encodeURIComponent(after) : "";
  }
  throw new Error("Submission pagination exceeded the supported range");
}

// One snapshot for the submission history and the stricter gradebook rules.
export async function loadStudentWork(students:SubmissionAccountMapping[]){
 const issues=await fetchIssues()
 const submissions=mapSubmissionAccounts(parseSubmissions(issues),students)
 let verified=null
 try{verified=gradedWork(issues)}catch{ /* No verified work is not a score of zero. */ }
 return {submissions,verified}
}
