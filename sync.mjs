// Збирає обидві сторінки з tree.json і dokumenty.json:
//   index.html  - для сімʼї: лише набір із simia.mjs, без питань, телефонів і нотаток пошуку;
//   robota.html - робоча: питання, прогалини, версії, шифри. Її не надсилати.
// Запуск: node sync.mjs        node sync.mjs --zip  - ще й simia.zip, щоб надіслати рідним
import {readFileSync,writeFileSync,existsSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {simia} from './simia.mjs';
const dir=new URL('.',import.meta.url),read=f=>JSON.parse(readFileSync(new URL(f,dir),'utf8'));
const inject=(file,blocks)=>{const f=new URL(file,dir);let html=readFileSync(f,'utf8');
  for(const [id,obj] of Object.entries(blocks)){const re=new RegExp(`<script type="application/json" id="${id}">[\\s\\S]*?</script>`);if(!re.test(html))throw new Error(`у ${file} немає блока ${id}`);
    const d=JSON.stringify(obj).replace(/</g,'\\u003c');html=html.replace(re,()=>`<script type="application/json" id="${id}">${d}</script>`)}
  writeFileSync(f,html);console.log('→ '+file)};
const tree=read('tree.json'),docs=read('dokumenty.json'),cfg=read('nalashtuvannia.json'),fam=simia(tree,docs,read('svitlyny.json'),cfg);
// Назва роду, розповідь та історія місць лежать окремими файлами: сторінка бере їх звідти щоразу.
{const f=new URL('index.html',dir),txt=n=>existsSync(new URL(n,dir))?readFileSync(new URL(n,dir),'utf8').trim():'',e=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');let h=readFileSync(f,'utf8');
  const put=(re,s)=>{if(!re.test(h))throw new Error('в index.html немає місця '+re);h=h.replace(re,(_,a,b)=>a+s+b)};
  put(/(<title>)[^<]*(<\/title>)/,e(cfg.title));put(/(<h1 class="vh">)[^<]*(<\/h1>)/,e(cfg.title)+': родове дерево');put(/(id="brand"[^>]*>)[^<]*(<svg)/,e(cfg.title));
  put(/(<article class="st" id="st-rid"[^>]*>)[\s\S]*?(<\/article>)/,'\n'+txt('rozpovid.html')+'\n');put(/(<template id="place-texts">)[\s\S]*?(<\/template>)/,'\n'+txt('mistsia.html')+'\n');writeFileSync(f,h)}
inject('index.html',{'d-simia':fam});
if(existsSync(new URL('robota.html',dir))){const T=await import('./teksty.mjs');inject('robota.html',{'tree-data':tree,'docs-data':docs,'texts-data':{...T}})}
if(process.argv.includes('--zip')){const z=fileURLToPath(new URL('simia.zip',dir));if(existsSync(z))rmSync(z);
  const im=[...new Set(fam.docs.flatMap(d=>d.im.flatMap(x=>[x.s,x.f])))];execFileSync('zip',['-q','-X',z,'index.html',...im],{cwd:fileURLToPath(dir)});console.log('→ simia.zip: index.html і '+im.length+' зображень')}

// Реєстр звʼязків: та сама інформація таблицею, щоб читати сюжет підряд.
const t=JSON.parse(readFileSync(new URL('tree.json',dir),'utf8'));
const PR={document:'документ удома',archive:'документ',grave:'памʼятник',family:'зі слів',inference:'припущення',external:'публікація'};
const CE={proven:'доведено',probable:'дуже ймовірно',possible:'версія',disputed:'суперечливо',refuted:'спростовано'};
const src=Object.fromEntries(t.sources.map(s=>[s.id,s])),nm=Object.fromEntries(t.people.map(p=>[p.id,p.short]));
const key=d=>{const m=d.match(/(?:(\d\d)\.)?(?:(\d\d)\.)?(\d{4})/)||[];const [a,b]=m[1]&&!m[2]?['00',m[1]]:[m[1]||'99',m[2]||'99'];return (m[3]||'9999')+b+a};
const rows=[...(t.ties||[])].sort((a,b)=>key(a.d).localeCompare(key(b.d))).map(x=>{const s=src[x.src],u=x.url||s?.url,l=[s?`${s.archive}, ${s.code}`:'',x.ref].filter(Boolean).join(', ');
return `| ${x.d} | ${x.kind} | ${x.t}${x.doc?` [док. ${x.doc}]`:''} | ${x.place||''} | ${x.who.map(w=>nm[w]).join(', ')} | ${PR[x.proof]} | ${CE[x.certainty]} | ${u?`[${l}](${u})`:l} |`});
writeFileSync(new URL('ZVIAZKY-REESTR.md',dir),`# Реєстр звʼязків: хто, коли, з ким

Генерується з tree.json командою \`node sync.mjs\`, руками не правити. Записів: ${rows.length}. Дати до 1918 року - за старим стилем.

"Звідки" - вид доказу. "Чи наші" - наскільки певно, що запис саме про нашу родину: документ може бути справжній, а люди - однофамільці.
Номери документів - у [film/PIDPYSY.md](film/PIDPYSY.md).

| Дата | Що | Подія | Де | Наші люди | Звідки | Чи наші | Джерело |
|---|---|---|---|---|---|---|---|
${rows.join('\n')}
`);console.log('tree.json → ZVIAZKY-REESTR.md');
await import('./spysky.mjs');
