// Публікує сімейну сторінку на Vercel за секретним посиланням.
//   node sait.mjs          - зібрати й викласти зміни
//   node sait.mjs --zibraty - лише зібрати в .sait/, нічого не викладати
//   node sait.mjs --nove   - нове посилання: старе перестає працювати
// Викладається тільки набір для сімʼї (index.html і його зображення). robota.html, tree.json та решта репо сюди не потрапляють.
// Сайт лежить у теці з випадковою назвою, тому без повного посилання всюди 404. Назва - у .sait.json, у git її немає.
// Репозиторій до Vercel НЕ підключати: тоді виклалось би все.
import {readFileSync,writeFileSync,existsSync,rmSync,mkdirSync,cpSync,readdirSync,constants} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {join,dirname} from 'node:path';
const dir=fileURLToPath(new URL('.',import.meta.url)),out=join(dir,'.sait'),cf=join(dir,'.sait.json'),has=f=>process.argv.includes(f);
const conf=existsSync(cf)?JSON.parse(readFileSync(cf,'utf8')):{},save=()=>writeFileSync(cf,JSON.stringify(conf,null,2)+'\n');
if(!conf.kliuch||has('--nove')){conf.kliuch=randomBytes(16).toString('base64url').replace(/[-_]/g,'x');save()}

execFileSync('node',['sync.mjs'],{cwd:dir,stdio:'inherit'});
let html=readFileSync(join(dir,'index.html'),'utf8');
if(!/<meta name="robots" content="noindex/.test(html))throw new Error('в index.html немає noindex');
html=html.replace(/<meta name="claude:search"[^>]*>\n?/,'');
const im=[...new Set(html.match(/foto\/[\w./-]+\.jpg/g))],site=join(out,conf.kliuch);
mkdirSync(out,{recursive:true});
for(const f of readdirSync(out))if(f!=='.vercel'&&f!=='.gitignore')rmSync(join(out,f),{recursive:true});
mkdirSync(site);writeFileSync(join(site,'index.html'),html);
for(const f of im){mkdirSync(dirname(join(site,f)),{recursive:true});cpSync(join(dir,f),join(site,f),{mode:constants.COPYFILE_FICLONE})}
writeFileSync(join(out,'robots.txt'),'User-agent: *\nDisallow: /\n');
writeFileSync(join(out,'vercel.json'),JSON.stringify({$schema:'https://openapi.vercel.sh/vercel.json',framework:null,buildCommand:null,installCommand:null,outputDirectory:'.',trailingSlash:true,
  headers:[{source:'/(.*)',headers:[['X-Robots-Tag','noindex, nofollow, noarchive, nosnippet, noimageindex'],['Referrer-Policy','no-referrer'],['X-Content-Type-Options','nosniff'],['X-Frame-Options','DENY'],['Permissions-Policy','camera=(), microphone=(), geolocation=()']].map(([key,value])=>({key,value}))},
    {source:'/(.*).jpg',headers:[{key:'Cache-Control',value:'private, max-age=86400'}]}]},null,2)+'\n');
console.log(`→ .sait: сторінка і ${im.length} зображень`);
if(has('--zibraty'))process.exit();

if(!existsSync(join(out,'.vercel/project.json')))throw new Error('тека .sait не привʼязана до проєкту: cd rodovid/.sait && vercel link');
execFileSync('vercel',['deploy','--prod','--yes'],{cwd:out,stdio:'inherit'});
if(conf.adresa)console.log(`\nПосилання для сімʼї: https://${conf.adresa}/${conf.kliuch}/`);
