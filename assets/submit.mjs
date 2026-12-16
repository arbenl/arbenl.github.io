import {getCourseMoment} from './course-lifecycle.mjs'
const picker=document.querySelector('#submit-week'), action=document.querySelector('#submit-link')
const update=()=>{
 const url=new URL(action.href)
 if(picker.value)url.searchParams.set('week','Java '+picker.value)
 else url.searchParams.delete('week')
 action.href=url.href
 action.textContent=picker.value?'Dorëzo Javën '+picker.value+' në GitHub ↗':'Hap formularin në GitHub ↗'
}
picker.addEventListener('change',update)
try{
 const schedule=await (await fetch('/assets/course-schedule.json')).json()
 const selected=Number(new URLSearchParams(location.search).get('week'))
 const week=schedule.weeks.find(w=>w.week===selected)??getCourseMoment(schedule).nextWeek
 if(week&&!picker.value)picker.value=String(week.week)
 update()
}catch{/* The selector and the direct form link remain available offline. */}
