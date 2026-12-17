import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root='lendet/2026-2027/mobile/';
const progress='https://aab-mobile-attendance.vercel.app/progress';
const version=createHash('sha256').update(await readFile('assets/course-skin.css')).digest('hex').slice(0,12);
const bar=`<div class="study-nav" role="navigation" aria-label="Portali i studentit"><div><a href="/" aria-label="Ballina"><img src="/img/aab_logo_transparent.png" alt="Kolegji AAB"></a><a href="/lendet/">Lëndët</a><a href="/${root}">Mobile</a><a href="${progress}">Karta ime</a><a href="${progress}?view=piket">Pikët</a><a href="${progress}?view=detyrat">Detyrat</a><a href="${progress}?view=vijueshmeria">Vijueshmëria</a><a href="https://aab-mobile-attendance.vercel.app/check-in">Regjistro praninë</a></div></div>`;
const checkIn="https://aab-mobile-attendance.vercel.app/check-in";
const pinVersion=createHash('sha256').update(await readFile('assets/weekly-attendance.js')).digest('hex').slice(0,12);
function attendance(week){
 return `<form id="prania" class="weekly-attendance" data-week="${week}" action="${checkIn}#week=${week}"><label for="weekly-pin">Vijueshmëria · Java ${week}<small>Kodi 4-shifror i profesorit vlen 2 minuta</small></label><input id="weekly-pin" type="text" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" placeholder="0000" required><button type="submit">Konfirmo praninë</button></form><script defer src="/assets/weekly-attendance.js?v=${pinVersion}"></script>`;
}
for(const page of await readdir(root,{recursive:true})){
 if(!page.endsWith('.html'))continue;
 let html=await readFile(root+page,'utf8');
 if(/http-equiv="refresh"/i.test(html.slice(0,1000)))continue;
 const kind=page.includes('prezantimi-')?'slides':/^java-0[45]\/demonstrimi.html$/.test(page)?'reader':/demo|infrastructure|shembull-rideshare|prova\//.test(page)?'demo':page==='syllabus.html'?'legacy':page==='index.html'?'hub':'reader';
 html=html.replace(/<link rel="stylesheet" href="\/assets\/course-skin.css[^"]*">/g,'')
  .replace(/<div class="study-nav"[^>]*><div>.*?<\/div><\/div>/g,'')
  .replace(/<form id="prania" class="weekly-attendance".*?<\/form><script defer src="\/assets\/weekly-attendance.js[^"]*"><\/script>/g,'')
  .replace(/ data-learning="\w+"/g,'')
  .replace('</head>',`<link rel="stylesheet" href="/assets/course-skin.css?v=${version}"></head>`)
  .replace('<body',`<body data-learning="${kind}"`)
  .replaceAll('href="https://aab-mobile-attendance.vercel.app/student">Vijueshmëria ime',`href="${progress}?view=vijueshmeria">Vijueshmëria ime`);
 if(kind==='legacy'){
  html=html.replaceAll('href="/attendance.html"',`href="${progress}?view=vijueshmeria"`)
    .replace('app/student"><span>01 · VIJUESHMËRIA','app/progress?view=vijueshmeria"><span>01 · VIJUESHMËRIA')
    .replace('Profili dhe historia ime ↗','Prania dhe pikët e mia ↗');
 }
 if(kind!=='slides' && kind!=='demo'){
  const week=Number(page.match(/^java-(\d+)\/index\.html$/)?.[1]);
  const head=week ? bar.replace(`<a href="${checkIn}">Regjistro praninë</a>`,'').replace('>Vijueshmëria</a>','>Prania ime</a>')+attendance(week) : bar;
  html=html.replace(/<body[^>]*>(?:\s*<a class="(?:skip|portal-skip)"[^>]*>[^<]*<\/a>)?/,m=>m+head);
 }
 await writeFile(root+page,html);
}
