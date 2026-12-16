const $=id=>document.getElementById(id)
if($('next')){
 const pages=[...document.querySelectorAll('section')],menu=document.querySelector('select')
 let at=0,all=false
 function show(i){
  at=Math.max(0,Math.min(pages.length-1,Number(i)||0))
  pages.forEach((s,j)=>s.hidden=!all&&j!==at)
  menu.value=at+1
  $('prev').disabled=at===0
  $('next').disabled=at===pages.length-1
  $('mode').textContent=all?'Projektor':'Lexo të gjitha'
  history.replaceState(null,'','#s'+(at+1))
  if(all)pages[at].scrollIntoView();else window.scrollTo(0,0)
 }
 $('prev').onclick=()=>show(at-1)
 $('next').onclick=()=>show(at+1)
 menu.onchange=()=>show(menu.value-1)
 $('mode').onclick=()=>{all=!all;show(at)}
 document.addEventListener('keydown',e=>{
  if(e.target.matches('select,input')||e.ctrlKey||e.altKey||e.metaKey)return
  if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();show(at+(e.key==='ArrowRight'?1:-1))}
 })
 show(location.hash.slice(2)-1)
}
if($('variant')){
 const results=[...document.querySelectorAll('.result')],state=[null,null,null]
 const trials=[['Dritoni',1],['Dritoni',0],['Beni',1]]
 const expected=[[200,0,'E pranuar'],[409,0,'Në pritje'],[403,1,'Në pritje']]
 function decide(){
  $('decision').textContent=state.includes(false)?'NDALO · Korrigjo gabimin dhe përsërit provat.':state.includes(null)?'Vendimi pret edhe '+state.filter(x=>x===null).length+' prova.':'3/3 · Kalo te build-i dhe verifiko versionin në telefon. Modeli nuk publikon kod.'
 }
 function reset(){state.fill(null);results.forEach(r=>{r.textContent='Pa provuar';r.className='result'});decide()}
 function run(i){
  const [driver,seats]=trials[i],v=$('variant').selectedIndex
  let actual
  if(driver!=='Dritoni'&&v!==3)actual=[403,seats,'Në pritje']
  else if(seats===0&&v!==2)actual=[409,seats,'Në pritje']
  else actual=[200,v===1?seats:seats-1,'E pranuar']
  const ok=actual.every((x,k)=>x===expected[i][k])
  state[i]=ok
  const describe=([c,n,s])=>c+' · '+s+' · vende '+n
  results[i].className='result '+(ok?'pass':'fail')
  results[i].textContent=(ok?'Kaloi · ':'Dështoi · ')+describe(actual)+(ok?'':'\nPritej '+describe(expected[i]))
  decide()
 }
 $('variant').onchange=reset
 $('reset').onclick=reset
 document.querySelectorAll('[data-run]').forEach(b=>b.onclick=()=>run(+b.dataset.run))
 $('runAll').onclick=()=>trials.forEach((_,i)=>run(i))
 reset()
}
