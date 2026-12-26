// Почати свою базу: прибирає вигадану родину й лишає одну людину - основу дерева. Приклад зберігається в теці pryklad-kopiia/.
//   node pochaty.mjs "Марія Петренко" f "Рід Петренків" "Марії"
//   імʼя та прізвище, стать (m або f), назва роду, імʼя в родовому відмінку ("предок кого?")
import {readFileSync,writeFileSync,existsSync,mkdirSync,cpSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {EMPTY,Baza} from './instrumenty/lib.mjs';
const P=f=>new URL(f,import.meta.url),[name,sex,title,gen]=process.argv.slice(2);
if(!name||!/^[mf]$/.test(sex||'')||!title||!gen){console.error('Приклад: node pochaty.mjs "Марія Петренко" f "Рід Петренків" "Марії"');process.exit(1)}
const cfg=JSON.parse(readFileSync(P('nalashtuvannia.json'),'utf8')),tree=existsSync(P('tree.json'))?JSON.parse(readFileSync(P('tree.json'),'utf8')):EMPTY();
// Захист: справжню базу цей скрипт не стирає.
if(cfg.title!=='Рід Криничних'||tree.people.length&&!tree.people.some(p=>p.id==='sava')){console.error('Тут уже не приклад, а чиясь база. Нічого не змінено.');process.exit(1)}
mkdirSync(P('pryklad-kopiia/'),{recursive:true});
for(const f of ['tree.json','nalashtuvannia.json','naslidky.mjs','rozpovid.html','mistsia.html','foto-dani.mjs','film/PIDPYSY.md'])if(existsSync(P(f)))cpSync(P(f),P('pryklad-kopiia/'+f.split('/').pop()));
for(const d of ['film/robochi','foto'])rmSync(P(d),{recursive:true,force:true});mkdirSync(P('film/robochi'),{recursive:true});
const w=(f,s)=>writeFileSync(P(f),s);
w('nalashtuvannia.json',JSON.stringify({root:'ya',name:name.split(' ')[0],gen,title,suggest:['ya'],occupied:[]},null,1)+'\n');
w('naslidky.mjs','// Що подія країни змінила саме у вашому роду. Ключ - id події з istoriia.mjs.\n//   t текст, who люди, f початки заголовків подій роду, c певність ВПЛИВУ: 0 відомо, 1 дуже ймовірно, 2 припущення.\n// Приклад: volia:[{t:\'...\',who:[\'id\'],f:[],c:1}]\nexport const EFF={};\n');
w('rozpovid.html',`<h1>${title}</h1><hr class="rule">\n<p>Тут буде розповідь про рід, розділ за розділом. Приклад - у теці pryklad-kopiia.</p>\n<section id="ch9" data-s="Сьогодні"><p class="k">Сьогодні</p><h2>Хто ми разом</h2>\n<p>У дереві <span id="n-ppl"></span>.</p></section>\n<section id="patterns" data-s="Що повторюється в роду"><p class="k">Через покоління</p><h2>Що повторюється в роду</h2><div id="pat-list"></div></section>\n`);
w('mistsia.html','');w('foto-dani.mjs',readFileSync(P('foto-dani.mjs'),'utf8').replace(/export const T=\{[\s\S]*?\n\};/,'export const T={\n};'));
w('film/PIDPYSY.md','# Документи: підписи до сканів\n\nЗображення лежать у `robochi/`. Номер на початку назви файлу - номер документа.\n');
const b=new Baza(EMPTY()),sur=name.split(' ').slice(1).join(' ')||name;
b.clan('rid',{name:sur,about:'Рід, з якого починається це дерево.',kind:'direct',variants:[sur]});
b.clan('inlaw',{name:'Через шлюб',about:'Чоловіки й дружини, чий рід окремо не ведемо.',kind:'marriage',c:'#77776f'});
b.person('ya',{name,sex,gen:0,clan:'rid',proof:'family',certainty:'proven',alive:true,rel:'я'});b.save();
for(const s of [['foto.mjs'],['validate.mjs','--fix'],['sync.mjs']])execFileSync('node',s,{cwd:P('.'),stdio:'ignore'});
console.log(`Готово: "${title}", основа дерева - ${name}. Відкрий index.html. Далі внеси батьків, дідів, баб і прадідів.`);
