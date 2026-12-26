// Сімейний набір даних: що з tree.json і dokumenty.json бачить родина.
// Робоче (питання, прогалини, телефони, нотатки пошуку, відкинуті версії) сюди не потрапляє взагалі,
// а не ховається на сторінці. Якщо робоче слово просочилось у текст, збірка зупиняється з переліком.
import {PERIODS,HISTORY} from './istoriia.mjs';
import {ALIAS,VILLAGE,BAPTISM,tidy} from './vlasne.mjs';
import {ORIGINS,SRC,originOf,yearOf} from './pochatky.mjs';
import {FACT_TYPE,FACT_GROUP,KIND_TYPE,ROLE,LINK_TYPE,LINK_GROUP,STAN,CLAN_KIND} from './schema.mjs';

const WORK=/питан|уточн|перевір|спита|запит |запита|не бачен|(?<!\p{L})верс[іїя]|відкинут|спростован|прочитано|спр\.|стор\. PDF|FamilySearch|індекс|ДРАЦС|метрик[аиу] .*немає|для фільму|екран|кадр|доведе|ОБД|повісив|судов|спадщин|\+380/iu;
// Речення з робочими словами прибираємо з підписів документів; у текстах фактів вони - помилка.
const clean=s=>String(s||'').replace(/ — /g,' - ').split(/(?<=[.!?])\s+(?=[\p{Lu}"№])/u).filter(x=>!WORK.test(x)).join(' ').trim();
const year=s=>+(String(s??'').match(/\d{4}/)||[])[0]||0;
const key=d=>{const m=String(d).match(/(?:(\d\d)\.)?(?:(\d\d)\.)?(\d{4})/)||[],[a,b]=m[1]&&!m[2]?['00',m[1]]:[m[1]||'00',m[2]||'00'];return m[3]?+(m[3]+b+a):0};
const norm=y=>y<1e4?Math.round(y*1e4):y<1e6?Math.round(y*100):y;// 1907 → 19070000, 194309 → 19430900

export function simia(t,DOCS,SV={links:[]},cfg={}){
  t={...t,people:t.people.map(tidy)};
  const by=Object.fromEntries(t.people.map(p=>[p.id,p])),bad=[];
  const text=(s,where)=>{s=String(s||'').replace(/ — /g,' - ');if(WORK.test(s))bad.push(where+': '+s.slice(0,110)+' ['+s.match(WORK)[0]+']');return s};
  const placeId=s=>{const l=String(s||'').toLowerCase();if(!l)return '';if(t.places.some(p=>p.id===s))return s;for(const k in ALIAS)if(l.includes(k))return ALIAS[k];return t.places.find(p=>l.includes(p.name.toLowerCase().split(' (')[0]))?.id||''};
  // Дата народження: якщо в рамці названо метрику, беремо її.
  const bornOf=p=>{if(p.born)return[p.born,''];const m=String(p.bornEst||'').match(/метрика (\d{1,2}\.\d\d\.\d{4}|\d\d\.\d\d\.\d{4})/);if(m)return[m[1],'дата з церковної книги, дуже ймовірно його'];return['',String(p.bornEst||'').replace(/\s*[(;].*$/,'')]};
  const people=t.people.map(p=>{const [b,e]=bornOf(p),o={id:p.id,name:p.name.replace(' (імʼя невідоме)',''),short:p.short,sex:p.sex,clan:p.clan,gen:p.gen};
    if(b)o.born=b;else if(e)o.est=e.startsWith('≈')||!/\d{4}/.test(e)?e:'≈'+e;
    if(p.bornPlace)o.bornPlace=text(p.bornPlace.replace(/,? імовірно:.*$/,'').replace(/ \(у (документах|свідоцтві)[^)]*\)/,''),p.id+' місце');
    if(p.died)o.died=p.died.replace(/ \(.*\)$/,'').replace('того ж дня, що й народилась','у день народження');
    if(p.cause&&!/не вказано/.test(p.cause))o.cause=text(p.cause+(p.causeRaw?` ("${p.causeRaw}")`:''),p.id+' причина');
    if(p.repr)o.repr=Object.fromEntries(Object.entries(p.repr).map(([k,v])=>[k,k==='url'?v:text(v,p.id+' репресії')]));
    if(p.edge)o.edge=Object.fromEntries(Object.entries(p.edge).map(([k,v])=>[k,typeof v==='string'?v.replace(/ — /g,' - '):v]));// тут слово "питання" дозволене
    if(p.burial)o.burial=text(p.burial.replace(/^загинув у /,''),p.id+' поховання');else if(p.burialEst){o.bur=text(p.burialEst,p.id+' поховання');o.burW=text(p.burialWhy,p.id+' поховання')}
    if(p.parents)o.parents=p.parents;if(p.spouse)o.spouse=p.spouse;if(p.nick)o.nick=p.nick;if(p.slug)o.slug=p.slug;
    const mn=(p.maiden||p.name.match(/\(дів\. ([^)]+)\)/)?.[1]||'').replace(/\s*[(?].*$/,'');if(mn&&!/\s/.test(mn))o.maiden=mn;
    if(p.rel&&!/імовірно/.test(p.rel))o.rel=p.rel;
    if(p.alive)o.alive=true;if(p.certainty==='possible')o.maybe=2;else if(p.certainty==='probable')o.maybe=1;
    if(p.about)o.about=text(p.about,p.id+' about');if(p.stan)o.stan=p.stan;if(p.jobs)o.jobs=p.jobs;
    if(p.edu)o.edu=p.edu.map(x=>({what:x.what.replace(/ \(саме так.*\)$/,''),spec:x.spec.replace(/; точне.*$/,''),years:/уточн/.test(x.years)?'':x.years}));
    if(p.places?.length)o.places=p.places;return o});

  // ── Єдиний перелік фактів: записи з документів, події, факти й переїзди ──
  const F=[],docT=Object.fromEntries(DOCS.map(d=>[d.id,d.t])),refuted=x=>x.certainty==='refuted'||x.hide;
  const CERT={proven:0,probable:1,possible:2};
  const put=(x)=>{x.y=norm(x.y);x.who=[...new Set(x.who)];if(x.place){x.pl=placeId(x.place);x.place=x.pl===x.place?t.places.find(p=>p.id===x.pl).name:x.place}else delete x.place;if(!x.pl)delete x.pl;if(!x.c)delete x.c;if(!x.doc)delete x.doc;if(!x.roles)delete x.roles;F.push(x)};
  t.ties.filter(x=>!refuted(x)).forEach(x=>{const tx=text(x.pub||x.t,'запис '+x.d),type=BAPTISM.includes(x.doc)?'baptism':KIND_TYPE[x.kind];
    const head=x.h||docT[x.doc]||(tx.length<64?tx.replace(/\.$/,''):tx.split(/[.:;](\s|$)/)[0]);
    put({type,y:x.sort||key(x.d),d:x.d.replace(/^00\./,''),place:x.place,h:head.length>76?head.slice(0,74).replace(/[ ,]+\S*$/,'')+'…':head,t:tx===head||tx===head+'.'?'':tx,who:x.who,roles:x.roles,doc:x.doc,c:CERT[x.certainty],main:x.doc||type==='war'||type==='marriage'||x.sort?1:0})});
  const day=e=>{const m=e.t.match(/^(\d\d\.\d\d)\s*[—-]/);return m&&/^\d{4}$/.test(e.y)?m[1]+'.'+e.y:e.y};
  t.events.filter(e=>!refuted(e)).forEach(e=>{const d=day(e);put({type:e.type,y:key(d)||9e7,d,h:e.h,t:text(e.pub||e.t,'подія '+e.h),who:e.who,doc:e.doc,c:e.guess?1:0,main:1})});
  t.facts.forEach(x=>put({type:x.type,y:x.y,d:x.d,place:x.place,h:x.h,t:text(x.t,'факт '+x.h),who:x.who,roles:x.roles,doc:x.doc,c:CERT[x.certainty],main:1}));
  const near=(a,b,n)=>Math.abs(Math.floor(a/1e4)-Math.floor(b/1e4))<=n;
  t.moves.filter(m=>m.from!==m.to).forEach(m=>{const y=norm(m.y||9999);if(F.some(f=>['move','marriage','care','study'].includes(f.type)&&f.who.includes(m.who)&&(near(f.y,y,2)||f.type==='move'&&(f.pl===m.to||(f.h+f.t).includes(t.places.find(p=>p.id===m.to).name.slice(0,6))))))return;put({type:'move',y,d:m.when.replace(/[;:(].*$/,'').replace(/,? ?рік (уточнити|невідомий).*$/,'').replace(/роки уточнити/,'').trim()||'',place:m.to,h:m.label.replace(/, рік невідомий$/,''),t:'',who:[m.who],c:m.guess?1:0})});
  // Народження й смерті, для яких окремого запису немає: щоб хронологія роду була повною.
  const covered=(p,types,y)=>F.some(f=>types.includes(f.type)&&f.who.includes(p.id)&&near(f.y,y,1)&&(f.roles?.some(r=>r.to===p.id)||f.h.includes(p.short.split(' ')[0].slice(0,4))||f.t.includes(p.short.split(' ')[0].slice(0,4))));
  people.forEach(p=>{const f=p.sex==='f';if(p.born){const y=key(p.born);if(!covered(p,['birth','baptism'],y))put({type:'birth',y,d:p.born,place:p.bornPlace||'',h:(f?'Народилась ':'Народився ')+p.short,t:'',who:[p.id,...(p.parents||[])],c:p.maybe||0,auto:1})}
    if(p.died&&/\d{4}/.test(p.died)){const y=key(p.died);if(!covered(p,['death','war'],y))put({type:'death',y,d:p.died,h:(f?'Померла ':'Помер ')+p.short,t:'',who:[p.id],c:p.maybe||0,auto:1})}});
  F.sort((a,b)=>a.y-b.y);F.forEach((f,i)=>f.i=i);

  // ── Документи: лише про рід і його села ──
  const refDocs=new Set(t.ties.filter(refuted).map(x=>x.doc)),okDocs=new Set(t.ties.filter(x=>!refuted(x)).map(x=>x.doc));
  const docs=DOCS.filter(d=>d.k!=='doc'||VILLAGE.includes(d.id)||(d.who.length&&(!refDocs.has(d.id)||okDocs.has(d.id)))).map(d=>{
    const facts=F.filter(f=>f.doc===d.id),who=[...new Set([...d.who.filter(i=>by[i]),...facts.flatMap(f=>f.who)])],src=d.src.replace(/, (ревізька|метрична|сповідальна|казка).*$/,'').replace(/ від \d\d\.\d\d\.\d{4}.*$/,'').replace(/^ОБД Меморіал.*$/,'Військовий архів').replace(/^FamilySearch, .*?(\(([^)]+)\))?$/,(m,a,b)=>b||'Церковна книга');
    return{id:d.id,k:VILLAGE.includes(d.id)?'village':d.k,t:d.t,c:clean(d.c.replace(/^(Верхній|Нижній|Жіночий|Чоловічий)?[^:]{0,40}№ ?[\d ()?]+:\s*/,'').replace(/ \(документ[^)]*\)/g,'')),d:d.d,y:d.y,who,pl:d.pl||placeId(d.place)||undefined,place:d.place,src,url:/commons\.wikimedia/.test(d.url)?d.url:'',of:d.of,
      im:d.im.map(x=>({s:x.s,f:x.s.replace('foto/','foto/velyki/'),t:x.t,w:x.w,h:x.h}))}});
  const has=new Set(docs.map(d=>d.id));F.forEach(f=>{if(f.doc&&!has.has(f.doc))delete f.doc});

  const clans=t.clans.map(c=>({id:c.id,name:c.name,sub:c.sub,kind:c.kind,about:text(c.about,'рід '+c.name),variants:c.variants||[],places:c.places||[]}));
  // ── Історія країни: наслідки привʼязуємо до подій роду й людей; помилка в назві чи id зупиняє збірку ──
  const hist=HISTORY.map(h=>{if(!PERIODS.some(p=>p.id===h.p))bad.push('історія '+h.id+': немає періоду '+h.p);
    return{...h,t:text(h.t,'історія '+h.h),e:text(h.e,'історія '+h.h),eff:h.eff.map(e=>({...e,t:text(e.t,'історія '+h.h),who:e.who.filter(i=>by[i]||!bad.push('історія '+h.id+': немає людини '+i)),f:e.f.map(s=>F.find(f=>f.h.startsWith(s))?.i??(bad.push('історія '+h.id+': немає події "'+s+'"'),-1))}))}});
  // ── Звідки міг прийти рід: стаття про край і час для кожного прямого предка без відомих батьків ──
  const origins=ORIGINS.map(o=>({id:o.id,h:o.h,d:o.d,world:o.world.map(([y,s])=>[y,text(s,'початки '+o.id)]),came:o.came.map(([s,c])=>[text(s,'початки '+o.id),c]),born:o.born.map(s=>text(s,'початки '+o.id)),src:o.src.map(k=>SRC[k]||(bad.push('початки '+o.id+': немає джерела '+k),['','']))}));
  for(const o of ORIGINS)for(const i in o.own||{})if(!by[i])bad.push('початки '+o.id+': немає людини '+i);
  t.people.forEach((p,i)=>{if(!p.sosa||(p.parents||[]).length>1)return;const o=originOf(p,t.people,t.places);if(o)people[i].orig={id:o.id,y:yearOf(p,t.people),...(o.own?.[p.id]?{own:o.own[p.id].map(([s,c])=>[text(s,'початки '+p.id),c])}:{})}});
  // ── Певність: чому саме ці батьки (joints) і які є версії (hypos). Тут слова "версія", "перевірити" дозволені,
  // але поля decide і next з підказками для розмов лишаються на робочій сторінці.
  const LV={proven:0,probable:1,possible:2};
  const joints=(t.joints||[]).map(j=>({id:j.id,l:LV[j.lvl],pro:j.pro,con:j.con,...(j.next?{next:j.next}:{}),doc:(j.doc||[]).filter(d=>has.has(d))}));
  const vers=(t.hypos||[]).filter(h=>h.kind!=='list').map(h=>({id:h.id,q:h.q,known:h.known,who:[...new Set([...h.who,...h.slots])],opts:h.opts.map(o=>({t:o.t,w:o.w,pro:o.pro,con:o.con,doc:(o.doc||[]).filter(d=>has.has(d))}))}));
  const used=new Set(F.flatMap(f=>(f.roles||[]).flatMap(r=>[r.id,r.to,...(r.kum||[])])));
  for(const x of SV.links)if(!t.places.some(p=>p.id===x.pl))bad.push('світлина "'+x.t+'": немає місця '+x.pl);
  for(const d of DOCS)if(d.portrait){const p=people.find(p=>p.id===d.portrait);if(p)p.ph=d.im[0].s}
  const out={cfg:{root:cfg.root,name:cfg.name,gen:cfg.gen,title:cfg.title,suggest:cfg.suggest||[]},updated:t.updated,people,clans,facts:F,docs,links:t.links,joints,vers,
    folk:t.folk.filter(x=>used.has(x.id)).map(({id,name,sex,note,place})=>({id,name,sex,note:text(note,id),place})),
    places:t.places.map(p=>{const more=SV.links.filter(x=>x.pl===p.id).map(({t,d,url,src})=>({t,d,url,src}));return{id:p.id,name:p.name,lat:p.lat,lon:p.lon,about:text(p.about,'місце '+p.name),...(more.length?{more}:{})}}),
    moves:t.moves.filter(m=>m.from!==m.to).map(m=>({from:m.from,to:m.to,who:m.who,y:m.y,when:m.when.replace(/[;:(].*$/,'').replace(/,? ?(рік|роки) (уточнити|невідом\S*).*$/,'').trim(),label:m.label.replace(/, рік невідомий$/,''),...(m.guess?{guess:1}:{})})),
    patterns:t.patterns.filter(p=>p.status==='confirmed'&&p.kind!=='документи').map(p=>({name:p.name,text:text(p.text,'патерн '+p.name),who:p.who})),
    origins,periods:PERIODS.map(p=>({...p,t:text(p.t,'період '+p.h)})),hist,
    types:{FACT_TYPE,FACT_GROUP,ROLE,LINK_TYPE,LINK_GROUP,STAN,CLAN_KIND}};
  const leak=JSON.stringify(out).match(/.{40}(\+380|"gaps"|"notes"|"phone").{40}/);if(leak)bad.push('витік: '+leak[0]);
  if(bad.length)throw new Error('робочі слова в сімейному наборі:\n  '+bad.join('\n  '));
  return out}
