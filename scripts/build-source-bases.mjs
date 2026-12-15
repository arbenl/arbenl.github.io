import { readdir, readFile, writeFile } from 'node:fs/promises';

const base='lendet/2026-2027/mobile';
let count=0;
for(let week=1;week<=15;week++){
  const number=String(week).padStart(2,'0');
  const dir=`${base}/java-${number}`;
  for(const name of await readdir(dir,{recursive:true})){
    if(!name.endsWith('.html'))continue;
    const file=`${dir}/${name}`;
    const html=await readFile(file,'utf8');
    const updated=html.replace(/(href="https:\/\/github\.com\/arbenl\/arbenl-mobile-assignments-2026-2027\/issues\/new\?template=mobile-submission\.yml)(?:&(?:amp;)?week=Java%20\d+)?"/g,
      `$1&amp;week=Java%20${week}"`);
    if(updated!==html)await writeFile(file,updated);
  }
  if(week<3 || week>8)continue;
  const old=`materials/week-${number}`;
  for(const name of await readdir(old)){
    if(!name.endsWith('.html'))continue;
    const path=`/${dir}/${name}`;
    const target=await readFile(path.slice(1),'utf8');
    if(!/<head[\s>]/i.test(target)||target.includes('legacy-navigation.js'))throw Error('Invalid target '+path);
    await writeFile(`${old}/${name}`,`<!doctype html>
<html lang="sq"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Materialet e javës ${week}</title><meta name="robots" content="noindex">
<link rel="canonical" href="https://arbenl.github.io${path}">
<script src="/assets/legacy-navigation.js"></script>
<noscript><meta http-equiv="refresh" content="0;url=${path}"></noscript></head>
<body><h1>Java ${week}</h1><a href="${path}">Hap materialin e javës ${week}</a></body></html>
`);
    count++;
  }
}
console.log(`Prepared ${count} redirects to current materials.`);
