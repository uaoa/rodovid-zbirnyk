// Збирає зображення для сторінки: читає film/PIDPYSY.md, шукає самі файли, робить мініатюри в foto/
// і складає dokumenty.json. Оригінали не чіпає: сторінка відкриває їх напряму з film/.
// Запуск: node foto.mjs          - нове й змінене
//         node foto.mjs --all    - перемалювати всі мініатюри
// Далі:   node sync.mjs          - вшити dokumenty.json у index.html
import {readFileSync,writeFileSync,readdirSync,existsSync,mkdirSync,statSync,copyFileSync} from 'node:fs';
import {execFile,spawnSync} from 'node:child_process';
import {promisify} from 'node:util';
import {cpus} from 'node:os';
import {fileURLToPath} from 'node:url';
import {T,WHO,AT,S,K,HIDE,LOW} from './foto-dani.mjs';

const dir=new URL('.',import.meta.url),P=f=>fileURLToPath(new URL(f,dir)),all=process.argv.includes('--all');
const tree=JSON.parse(readFileSync(P('tree.json'),'utf8'));
const ids=new Set(tree.people.map(p=>p.id)),src=Object.fromEntries(tree.sources.map(s=>[s.id,s]));

// Короткі заголовки. Нового документа тут немає - заголовком стане початок підпису з PIDPYSY.md.
// Люди документів, яких ще немає серед звʼязків (ties).
// Де записано документ, якщо серед звʼязків місця немає.
const LIST={};
for(const d of ['oryhinaly','frahmenty','robochi','pocherk'])LIST[d]=existsSync(P('film/'+d))?readdirSync(P('film/'+d)).filter(f=>/\.(jpe?g|png)$/i.test(f)).sort():[];
const num=f=>(f.match(/^(\d{2,3}[a-z]?)-/)||[])[1];
const strip=s=>s.replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/\*\*/g,'').replace(/`/g,'').replace(/\s*\(pocherk\/[^)]*\)/g,'').trim();
const md=readFileSync(P('film/PIDPYSY.md'),'utf8').split('\n');

const docs=[];let g='',head='',rel='';
for(let i=0;i<md.length;i++){const l=md[i];
  if(l.startsWith('## ')){g=l.slice(3).trim();head='';rel='';continue}
  if(/^Джерел[ао]:/.test(l)){head=l;let k=i+1;while(md[k]?.trim()&&!/^[|*#]/.test(md[k]))head+=' '+md[k++]}
  if(/^\*\*Звʼязок із родом/.test(l)){rel=l;let k=i+1;while(md[k]?.trim()&&!/^[|#]/.test(md[k]))rel+=' '+md[k++]}
  const c=l.match(/^\|/)?l.split('|').slice(1,-1).map(s=>s.trim()):null;
  if(!c||!/^\d{2,3}[a-z]?(,|$)/.test(c[0])||!/`/.test(c[1]))continue;
  const n=c[0].match(/^\d+/)[0],part=c[0].match(/^\d{2,3}([a-z])$/)?.[1];
  // Стовпці різняться між таблицями: беремо підпис за заголовком "Що на ньому".
  let h=i;while(!/^\| № \|/.test(md[h]))h--;
  const col=md[h].split('|').slice(1,-1).map(s=>s.trim()),at=t=>col.findIndex(x=>x.startsWith(t));
  const cap=c[at('Що на ньому')]||'',r2=at('Звʼязок')>0?c[at('Звʼязок')]:'';
  if(part){const d=docs.find(d=>d.n===n);if(d){d.cap+=' '+cap;continue}}
  const url=(l+' '+head).match(/\((https?:[^)]+)\)/)?.[1]||'';
  docs.push({n,cap,g,head,rel:r2?'Звʼязок із родом: '+r2:rel,url});
}

// Великий примірник для перегляду: сторінка не залежить від film/, тож її можна надіслати з текою foto/.
const big=s=>s.replace('foto/','foto/velyki/');
const key=d=>{const m=String(d).match(/(\d{4})/);return m?+m[1]:0};
const out=[],jobs=[];
const thumb=(file,name)=>{const to=`foto/${name}.jpg`;jobs.push([file,to,760,900]);jobs.push([file,big(to),1800,1800]);return to};
for(const d of docs){
  const ties=tree.ties.filter(x=>x.doc===d.n),fr=LIST.frahmenty.filter(f=>num(f)?.match(/^\d+/)[0]===d.n);
  let full=[...LIST.oryhinaly.filter(f=>num(f)?.match(/^\d+/)[0]===d.n).map(f=>'film/oryhinaly/'+f),...LIST.robochi.filter(f=>num(f)?.match(/^\d+/)[0]===d.n).map(f=>'film/robochi/'+f)];
  // На повній сторінці може бути жива людина: тоді показуємо лише фрагмент.
  if(HIDE.includes(d.n))full=[];
  const im=[...full.map((f,i)=>({f,t:i?(/pidpys/.test(f)?'Підписи':/poruch/.test(f)?'Поручителі':/lyst/.test(f)?'Супровідний лист':/kartka/.test(f)?'Картка':LOW.some(x=>f.includes(x))?'Низ сторінки':/storinka/.test(f)?'Уся сторінка':'Зворот'):'Сторінка'})),
    ...fr.map(f=>({f:'film/frahmenty/'+f,t:/zvorot/.test(f)?'Зворот зблизька':/pidpys/.test(f)?'Підпис':'Рядок про рід'}))];
  if(!im.length){console.warn('немає файлів для',d.n);continue}
  im.forEach((x,i)=>x.s=thumb(x.f,d.n+(i?'-'+i:'')));
  const s=ties.map(x=>src[x.src]).find(Boolean),fy=(strip(d.cap).match(/\b(1[789]\d\d)\b/)||d.g.match(/\b(1[789]\d\d)\b/)||[])[1];
  const fd=strip(d.cap).match(/(\d{1,2} [а-яʼіїєґ]+ 1[789]\d\d)/)?.[1];
  out.push({id:d.n,k:'doc',t:T[d.n]||strip(d.cap).split(/[.:;]/)[0].slice(0,60),c:strip(d.cap),d:ties[0]?.d||fd||fy||'',y:key(ties[0]?.d)||key(fd)||+fy||0,
    who:[...new Set([...ties.flatMap(x=>x.who),...(WHO[d.n]||[])])].filter(i=>ids.has(i)),place:ties[0]?.place||AT[d.n]||'',cert:ties[0]?.certainty||'',
    g:d.g,rel:strip(d.rel).replace(/^Звʼязок із родом:?\s*/,''),src:s?`${s.archive}, ${s.code}`:strip(d.head).replace(/^Джерел[ао]:\s*/,'').replace(/\s*Скан\.?$/,''),ref:ties[0]?.ref||'',url:ties.map(x=>x.url||src[x.src]?.url).find(Boolean)||d.url,im});
}

// Підписи власною рукою й рядки, які записала чужа.
for(const [f,t,c,d,who,of] of S){const file=`film/pocherk/${f}.jpg`;if(!existsSync(P(file)))continue;
  const o=out.find(x=>x.id===of);out.push({id:'p-'+f.replace(/^(pidpys|zapys)-/,''),k:'sig',t,c,d,y:key(d),who,place:o?.place||'',cert:o?.cert||'',g:f.startsWith('pidpys')?'Писали самі':'Їх записали інші',rel:'',src:o?.src||'',ref:o?.ref||'',url:o?.url||'',of,im:[{f:file,t:'Рядок',s:thumb(file,'p-'+f)}]})}

// Світлини й карти місць. Оригінали не в git (film/kadry/README.md): без них сторінка покаже мініатюру.
for(const [f,k,t,c,d,pl,lic] of K){const file='film/kadry/'+f,name='k-'+f.replace(/\.\w+$/,'').toLowerCase();
  if(!existsSync(P(file))&&!existsSync(P(`foto/${name}.jpg`)))continue;
  out.push({id:name,k,t,c,d,y:+d,who:[],pl,place:pl?tree.places.find(p=>p.id===pl)?.name||'':'Полісся',cert:'',g:k==='map'?'Старі карти':'Світлини місць',rel:'',src:lic,ref:'',url:'',im:[{f:file,t:'Зображення',s:thumb(file,name)}]})}

// Старі світлини місць і людей: список у svitlyny.json, самі файли - film/kadry/ (вільні або понад 70 років) чи foto-rodyny/ (від рідних).
for(const x of JSON.parse(readFileSync(P('svitlyny.json'),'utf8')).img){const file=x.file.includes('/')?x.file:'film/kadry/'+x.file,name='s-'+x.file.replace(/^.*\//,'').replace(/\.\w+$/,'').toLowerCase();
  if(!existsSync(P(file))&&!existsSync(P(`foto/${name}.jpg`)))throw new Error('немає світлини '+file);
  for(const w of [...(x.who||[]),...(x.portrait?[x.portrait]:[])])if(!ids.has(w))throw new Error(`${x.file}: немає людини ${w}`);
  const pl=x.pl?tree.places.find(p=>p.id===x.pl):null;if(x.pl&&!pl)throw new Error(`${x.file}: немає місця ${x.pl}`);
  out.push({id:name,k:'photo',t:x.t,c:x.c||'',d:x.d,y:x.y,who:[...new Set([...(x.portrait?[x.portrait]:[]),...(x.who||[])])],...(x.portrait?{portrait:x.portrait}:{}),pl:x.pl||'',place:pl?.name||'',cert:'',g:x.portrait||x.file.startsWith('foto-rodyny/')?'Рідні':'Світлини місць',rel:'',src:x.src,ref:'',url:x.url||'',im:[{f:file,t:'Світлина',s:thumb(file,name)}]})}

mkdirSync(P('foto/velyki'),{recursive:true});
// Немає ffmpeg - не біда: файли копіюються без зменшення, сторінка лише важитиме більше.
const FF=!spawnSync('ffmpeg',['-version']).error&&!spawnSync('ffprobe',['-version']).error;
function dims(f){const b=readFileSync(f);if(b[0]===0x89)return[b.readUInt32BE(16),b.readUInt32BE(20)];let i=2;while(i<b.length-9){if(b[i]!==0xff){i++;continue}const m=b[i+1];if(m>=0xc0&&m<=0xcf&&![0xc4,0xc8,0xcc].includes(m))return[b.readUInt16BE(i+7),b.readUInt16BE(i+5)];i+=2+b.readUInt16BE(i+2)}return[800,600]}
const run=promisify(execFile),pool=async(list,fn)=>{const q=[...list];await Promise.all(Array.from({length:Math.max(2,Math.min(6,cpus().length-2))},async()=>{while(q.length)await fn(q.shift())}))};
const todo=jobs.filter(([from,to])=>existsSync(P(from))&&(all||!existsSync(P(to))||statSync(P(to)).mtimeMs<statSync(P(from)).mtimeMs)),made=todo.length;
await pool(todo,async([from,to,mw,mh])=>!FF?copyFileSync(P(from),P(to)):run('ffmpeg',['-v','error','-y','-i',P(from),'-vf',`scale='min(${mw},iw)':-2:flags=lanczos,scale='if(gt(ih,${mh}),-2,iw)':'min(${mh},ih)'`,'-frames:v','1','-q:v','4',P(to)]));
// Розмір мініатюри потрібен, щоб сітка не стрибала під час завантаження. Незмінені беремо з минулого разу.
const old={},fresh=new Set(todo.map(x=>x[1]));
if(existsSync(P('dokumenty.json')))JSON.parse(readFileSync(P('dokumenty.json'),'utf8')).forEach(d=>d.im.forEach(x=>old[x.s]=[x.w,x.h]));
await pool(out.flatMap(d=>d.im),async x=>{[x.w,x.h]=!fresh.has(x.s)&&old[x.s]||(!FF?dims(P(x.s)):(await run('ffprobe',['-v','error','-show_entries','stream=width,height','-of','csv=p=0:s=x',P(x.s)])).stdout.trim().split('x').map(Number))});
writeFileSync(P('dokumenty.json'),JSON.stringify(out,null,1)+'\n');
console.log(`документів: ${out.filter(d=>d.k==='doc').length}, підписів: ${out.filter(d=>d.k==='sig').length}, світлин і карт: ${out.filter(d=>d.k!=='doc'&&d.k!=='sig').length}; нових мініатюр: ${made} → dokumenty.json`);
