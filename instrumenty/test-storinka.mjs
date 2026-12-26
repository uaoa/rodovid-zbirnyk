// Проходить усі розділи, картки, вигляди дерева у справжньому браузері. Помилка скрипта або порожній розділ - провал.
import {ev,shot,zz,done} from './shot.mjs';
const t=process.argv[7]||'s',go=async h=>{await ev(`location.hash='${h}'`);await zz(320)},bad=[];
for(const [i,h] of ['#tree','#clans','#clans/num','#hist','#time','#docs','#places','#story'].entries()){await go(h);if(i===6)await zz(700);await shot(t+i+'.jpg');
  const v=await ev(`(()=>{const v=document.querySelector('.view.on');return v?v.id+':'+(v.textContent.trim().length+v.querySelectorAll('svg *,img').length):'немає'})()`);if(/немає|:0$/.test(v))bad.push(h+' порожній '+v)}
const ids=JSON.parse(await ev(`JSON.stringify(JSON.parse(document.querySelector('#d-simia').textContent).people.map(p=>p.id))`));
for(const id of ids.slice(0,60)){await ev(`location.hash='#tree~p.${id}'`);await zz(60);const n=await ev(`document.querySelector('.who h2')?.textContent||''`);if(!n)bad.push('картка '+id)}
await go('#tree~k.usi');await shot(t+'k.jpg');await go('#tree~s.usi');
for(const shape of ['fan','vert','horz'])for(const kin of ['rid','sib','fam','all']){await ev(`localStorage.setItem('rodovid-v3',JSON.stringify({shape:'${shape}',kin:'${kin}',depth:16,empty:${kin==='rid'},tight:${shape!=='horz'}}));location.hash='#tree'`);await zz(40);await ev('location.reload()');await zz(900);if(+(await ev(`document.querySelectorAll('#vp [data-id]').length`))<1)bad.push('дерево '+shape+' '+kin)}
await ev(`localStorage.removeItem('rodovid-v3')`);
const o=await ev('document.documentElement.scrollWidth-innerWidth');if(+o>0)bad.push('сторінка ширша за екран на '+o);
console.log('людей '+ids.length);for(const b of bad)await ev(`console.error(${JSON.stringify(b)})`);done();
