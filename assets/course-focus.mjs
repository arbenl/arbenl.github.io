import { getCourseMoment } from './course-lifecycle.mjs';
const host=document.querySelector('#course-focus');
if(host) {
  try {
    const response=await fetch('/assets/course-schedule.json',{cache:'no-cache'});
    if(!response.ok) throw new Error('Calendar unavailable');
    const schedule=await response.json();
    const update=()=>{
      const {nextWeek,status}=getCourseMoment(schedule);
      const title=host.querySelector('h2');
      const message=host.querySelector('[data-course-focus-status]');
      const actions=host.querySelector('[data-course-focus-actions]');
      const key = status + '-' + nextWeek?.week;
      if (host.dataset.moment === key) return;
      host.dataset.moment = key;
      document.querySelector('.week-picker [aria-current]')?.removeAttribute('aria-current');
      if(nextWeek) actions.replaceChildren();
      else if(host.hasAttribute('data-professor')) {
        const calendar=document.createElement('a');
        calendar.href='/lendet/2026-2027/mobile/#javet';calendar.className='button';calendar.textContent='Kalendari i javëve';
        actions.replaceChildren(calendar);
      } else actions.replaceChildren();
      if(!nextWeek){
        title.textContent='Orari i semestrit përfundoi';
        message.textContent='Materialet, dorëzimet dhe rezultatet mbeten të arritshme në kalendarin e lëndës.';
        host.removeAttribute('data-focus-week');return;
      }
      host.dataset.focusWeek=String(nextWeek.week);
      document.querySelector(`.week-picker a[href="#week-${nextWeek.week}"]`)?.setAttribute('aria-current','step');
      title.textContent=`${status==='today'?'Sot':'Ora e radhës'} · Java ${nextWeek.week} · ${nextWeek.date.split('-').reverse().join('.')}`;
      message.textContent=nextWeek.title;
      const link=document.createElement('a');link.className='button';link.href=nextWeek.weekUrl;link.textContent=`Hap materialet · Java ${nextWeek.week} →`;actions.append(link);
      if(!host.hasAttribute('data-professor') && (nextWeek.week===7 || nextWeek.week===12)) {
        const exam=document.createElement('a');exam.className='button secondary';exam.href='https://aab-mobile-attendance.vercel.app/colloquium';if(nextWeek.week===12) exam.href+='?test=2';exam.textContent=nextWeek.week===12?'Kolokviumi II · Hyrja dhe rezultatet':'Kolokviumi I · Hyrja dhe rezultatet';actions.append(exam);
      }
    };
    update();setInterval(update,60_000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)update();});
  }catch{
    // Keep the complete server-generated calendar usable without JS/network.
    host.querySelector('[data-course-focus-status]').textContent='Hap javën nga kalendari i lëndës. Të gjitha materialet mbeten të arritshme.';
  }
}
