// Повна перевірка перед збереженням: node instrumenty/perevirka.mjs. Працює на Mac, Windows і Linux, потрібні Node.js 22+ і Chrome або Edge.
import {execFile} from 'node:child_process';import {promisify} from 'node:util';import {mkdtempSync,readdirSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {fileURLToPath} from 'node:url';
const run=promisify(execFile),cwd=fileURLToPath(new URL('../',import.meta.url)),out=mkdtempSync(join(tmpdir(),'rodovid-'));let bad=0;
const n=async(...a)=>{try{return (await run('node',a,{cwd,timeout:9e4,maxBuffer:1e8})).stdout}catch(e){bad=1;return (e.stdout||'')+(e.stderr||e.message)}},last=s=>s.trim().split('\n').pop();
console.log(last(await n('foto.mjs')));await n('validate.mjs','--fix');console.log(last(await n('sync.mjs')));
const v=await n('validate.mjs');if(!v.includes('Разом: 0 помилок, 0 попереджень')){bad=1;console.log(v.split('\n').filter(l=>/^\s{3}|^[✗!]/.test(l)).slice(0,25).join('\n'))}console.log(last(v));
const url=new URL('../index.html',import.meta.url).href,t=await Promise.all([['1500','950','k'],['390','844','m']].map(([w,h,p])=>n('instrumenty/test-storinka.mjs',out,url,w,h,'light',p)));
t.forEach((s,i)=>{const ok=last(s)==='помилки: немає';if(!ok)bad=1;console.log((i?'телефон':'компʼютер')+': '+(ok?'помилки: немає':s.trim()))});
for(const d of readdirSync(out))if(d.startsWith('chr-'))try{rmSync(join(out,d),{recursive:true,force:true})}catch{}
console.log('знімки екрана: '+out);console.log(bad?'Є ПРОБЛЕМИ: не зберігати':'ГОТОВО: можна зберігати');process.exit(bad);
