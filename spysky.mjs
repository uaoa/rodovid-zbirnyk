// Списки для фільму й архівів із tree.json: причини смерті та місця поховання. Кличе sync.mjs; руками ці файли не правити.
import {readFileSync,writeFileSync} from 'node:fs';
import {SAME} from './vlasne.mjs';
const dir=new URL('.',import.meta.url),t=JSON.parse(readFileSync(new URL('tree.json',dir),'utf8')),yr=p=>+(String(p.died||'').match(/\d{4}/)||[])[0]||0;
const key=p=>{const m=String(p.died||'').match(/(?:(\d\d)\.)?(?:(\d\d)\.)?(\d{4})/)||[];return (m[3]||'9999')+(m[2]?m[2]+m[1]:(m[1]||'99')+'99')},by=(a,b)=>key(a).localeCompare(key(b)),nm=p=>p.name,row=a=>`| ${a.map(x=>String(x||'').replace(/\|/g,'/')).join(' | ')} |`;
const d=t.updated.split('-').reverse().join('.'),P=t.people,c=P.filter(p=>p.cause&&yr(p)<1950).sort(by),no=P.filter(p=>p.died&&yr(p)<1950&&!p.cause).sort(by);
writeFileSync(new URL('film/PRYCHYNY-SMERTI.md',dir),`# Від чого помирали

Збирається з поля \`cause\` у [tree.json](../tree.json) командою \`node sync.mjs\`. Стан на ${d}. Смерті після 1950 року сюди не входять: вони приватні.

| Коли | Хто | Причина | Дослівно в книзі |
|---|---|---|---|
${c.map(p=>row([p.died,nm(p),p.cause,p.causeRaw])).join('\n')}

## Ще не прочитано або не знайдено

${no.map(p=>`- ${nm(p)}, ${p.died}`).join('\n')||'Немає.'}
`);
const k=P.filter(p=>p.burial).sort(by),e=P.filter(p=>p.burialEst).sort(by);
writeFileSync(new URL('POKHOVANNIA.md',dir),`# Де поховані

Збирається з полів \`burial\` і \`burialEst\` у [tree.json](tree.json) командою \`node sync.mjs\`. Стан на ${d}. Відоме - ${k.length}, припущень - ${e.length}.

## Відомо

| Хто | Помер | Де |
|---|---|---|
${k.map(p=>row([nm(p),p.died,p.burial])).join('\n')}

## Припущення

| Хто | Помер | Де, можливо | Чому так думаємо |
|---|---|---|---|
${e.map(p=>row([nm(p),p.died||'невідомо',p.burialEst,p.burialWhy])).join('\n')}
`);
// Люди поруч: коло кожного з наших за роками. З перетинів тут і знаходять наступний слід.
const N=Object.fromEntries([...P,...t.folk].map(x=>[x.id,x.name])),fk=new Set(t.folk.map(f=>f.id)),R={godparent:'хрестини',witness:'поручитель',comrade:'разом на війну',neighbour:'сусід',host:'прихисток',samecase:'одна справа',samelist:'один список',coworker:'робота',classmate:'навчання'},Y=x=>+(String(x.d||x.y).match(/\d{4}/)||[9999])[0];
const rec=[...t.ties,...t.facts].filter(x=>x.certainty!=='refuted').flatMap(x=>(x.roles||[]).flatMap(r=>[r.to,...(r.kum||[])].filter(Boolean).map(to=>({y:Y(x),d:x.d,r:r.r,a:r.id,b:to,h:x.h||x.t.slice(0,70),pl:t.places.find(p=>p.id===x.place)?.name||x.place||''}))));
const cir={};for(const r of rec)for(const [me,o] of [[r.a,r.b],[r.b,r.a]])if(N[me]&&!fk.has(me)&&me!==o)(cir[me]??=[]).push({...r,o});
const last=s=>s.replace(/\s*\(.*$/,'').split(' ').pop(),sur=s=>last(s).replace(/^\S+/,w=>{for(const [a,b] of SAME)if(w.startsWith(a))return b+w.slice(a.length);return w}).replace(/(ський|ська|ські)$/,'ськ').replace(/(ець|ці)$/,'').replace(/(ова|ова|ов)$/,'ов').replace(/[яі]$/,''),fam={};
for(const r of rec)for(const [f,o] of [[r.a,r.b],[r.b,r.a]])if(fk.has(f)&&N[o]&&!fk.has(o)){const q=fam[sur(N[f])]??={t:last(N[f]),n:new Set(),o:new Set(),y:[]};q.n.add(N[f]);q.o.add(last(N[o]));q.y.push(r.y)}
const yy=l=>{const q=l.filter(y=>y<9999);return q.length?[...new Set([Math.min(...q),Math.max(...q)])].join('-'):''};
writeFileSync(new URL('LIUDY-PORUCH.md',dir),`# Люди поруч: куми, сусіди, побратими

Збирається з \`roles\` і \`folk\` у [tree.json](tree.json) командою \`node sync.mjs\`. Стан на ${d}. Людей: ${t.folk.length}. Навіщо це: [CLAUDE.md](CLAUDE.md), розділ 5а.

## Родини, що стояли поруч

Що більше наших прізвищ і років, то цікавіший слід.

| Родина | Хто | Поруч із родами | Роки |
|---|---|---|---|
${Object.values(fam).sort((a,b)=>b.n.size+b.o.size-a.n.size-a.o.size).map(f=>row([f.t,[...f.n].join('; '),[...f.o].join(', '),yy(f.y)])).join('\n')}

## Доля й сліди

| Хто | Що з ним сталося | Може бути ріднею | Що може відкрити |
|---|---|---|---|
${t.folk.filter(f=>f.fate||f.kin||f.lead).map(f=>row([f.name,f.fate,f.kin,f.lead])).join('\n')}

## Коло кожного за роками

${Object.entries(cir).sort((a,b)=>Math.min(...a[1].map(r=>r.y))-Math.min(...b[1].map(r=>r.y))).map(([i,l])=>`### ${N[i]}\n\n${[...new Set(l.sort((a,b)=>a.y-b.y).map(r=>`- ${r.d}, ${R[r.r]||r.r}: ${N[r.o]||r.o}${r.pl?', '+r.pl:''}. ${r.h}`))].join('\n')}`).join('\n\n')}

## Ще без жодного запису

${t.folk.filter(f=>!rec.some(r=>r.a===f.id||r.b===f.id)).map(f=>`- ${f.name}: ${f.note}`).join('\n')||'Немає.'}
`);
// Слабкі гілки: предки, у яких не знаємо батька чи матері. Що ближче до нас обрив, то важливіше.
const G=p=>Math.floor(Math.log2(p.sosa))+1,anc=P.filter(p=>p.sosa),side=n=>[...n.toString(2).slice(1)].map(c=>c==='0'?'тато':'мама').slice(0,4).join(' → '),gen={};
for(const p of anc)(gen[G(p)]??=[]).push(p);
const brk=anc.filter(p=>(p.parents||[]).length<2).sort((a,b)=>G(a)-G(b)||a.sosa-b.sosa),reach=n=>Math.max(...anc.filter(p=>{let k=p.sosa;while(k>n)k>>=1;return k===n}).map(G));
writeFileSync(new URL('SLABKI-HILKY.md',dir),`# Слабкі гілки: де дерево обривається

Збирається командою \`node sync.mjs\`. Стан на ${d}. Мета: 13 поколінь за всім деревом, далі 14-16, де збереглись джерела.
Покоління 1 - ${JSON.parse(readFileSync(new URL('nalashtuvannia.json',dir),'utf8')).name}, 2 - батьки, 3 - дідусі й бабусі.

## Ключі: одне слово відкриє гілку

| Про кого | Що дізнатись, без підказок | Хто може знати | Що відкриється |
|---|---|---|---|
${P.filter(p=>p.edge?.k==='key').map(p=>row([p.name,p.edge.q,p.edge.who.map(i=>N[i]).join(', '),p.edge.opens])).join('\n')}

## Скільки знаємо

| Покоління | Знаємо | Могло бути |
|---|---|---|
${Object.entries(gen).map(([g,l])=>row([g,l.length,2**(g-1)])).join('\n')}

## Докуди дійшла кожна з 16 гілок

| Предок пʼятого покоління | Шлях | Найдальше покоління |
|---|---|---|
${[...Array(16)].map((_,i)=>16+i).map(n=>[n,anc.find(p=>p.sosa===n)]).map(([n,p])=>[p?.name||'невідомо',side(n),p?reach(n):4]).sort((a,b)=>a[2]-b[2]).map(row).join('\n')}

## Обриви, від найближчих

| Покоління | Хто | Де | Коли | Чого бракує | Стан |
|---|---|---|---|---|---|
${brk.map(p=>row([G(p),p.name,p.place,p.born||p.bornEst,(p.parents||[]).length?'одного з батьків':'обох батьків',p.edge?{key:'**ключ у рідних**',arch:'архів: '+p.edge.why,wall:'тупик: '+p.edge.why}[p.edge.k]:'шукаємо'])).join('\n')}
`);
console.log(`списки: причин ${c.length}, поховань ${k.length}, припущень ${e.length}, людей поруч ${t.folk.length}, обривів ${brk.length}`);
