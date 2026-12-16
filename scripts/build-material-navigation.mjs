import {readFile,writeFile,access} from 'node:fs/promises'
const base='/lendet/2026-2027/mobile/'
const {weeks}=JSON.parse(await readFile('assets/course-schedule.json','utf8'))
const submit='https://github.com/arbenl/arbenl-mobile-assignments-2026-2027/issues/new?template=mobile-submission.yml'
const link=(url,label,here)=>url?`<a href="${url}"${url===here?' aria-current="page"':''}>${label}</a>`:''
for(const w of weeks){
 const folder=w.weekUrl
 let demo=null
 for(const file of ['demo.html','demo/index.html','demonstrimi.html']){
  try{await access(folder.slice(1)+file);demo=folder+file.replace('index.html','');break}catch{}
 }
 for(const name of ['index.html','ushtrimet.html']){
 const file=folder.slice(1)+name
 try{await access(file)}catch{continue}
 const here=name==='index.html'?folder:folder+name
 const lab=w.week===15?folder+'ushtrimet.html':w.labUrl
 const actions=w.published===false?'':[
 link(w.lectureUrl,'Ligjërata'+(w.lectureUrl?.endsWith('.pptx')?' · PPTX':'')),
 link(lab,'Udhëzuesi',here),
 w.labUrl?link(folder+'prezantimi-ushtrimeve.html','Ushtrimet në projektor'):'',
 link(demo,'Demo'),link(submit+'&amp;week=Java%20'+w.week,'Dorëzo · J'+w.week)
 ].join('')
 const strip=`<div class="course-strip" role="navigation" aria-label="Materialet e javës ${w.week}"><div>${link(base+'#week-'+w.week,'← Lënda')}${link(folder,'Java '+w.week,here)}${actions}</div></div>`
 let html=(await readFile(file,'utf8')).replace(/<div class="course-strip"[^>]*><div>.*?<\/div><\/div>/g,'')
 if(!html.includes('/assets/lesson-bar.css'))html=html.replace('</head>','<link rel="stylesheet" href="/assets/lesson-bar.css"></head>')
 if(!html.includes("/assets/lesson-bar.mjs"))html=html.replace("</head>",'<script type="module" src="/assets/lesson-bar.mjs"></script></head>')
 html=html.replace(/<body[^>]*>(?:\s*<a class="skip"[^>]*>[^<]*<\/a>)?/,m=>m+strip)
 await writeFile(file,html)
 }
}
