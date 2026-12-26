// Помічник для внесення знахідок у tree.json. Приклад - pryklad.mjs, правила - CLAUDE.md.
//   import {Baza} from './instrumenty/lib.mjs'; const b=new Baza(); b.person('id',{...}); ... b.save();
import {readFileSync,writeFileSync,existsSync,mkdirSync,copyFileSync,renameSync} from 'node:fs';
import {basename,extname} from 'node:path';
const R=new URL('../',import.meta.url),P=f=>new URL(f,R),need=(o,k,w)=>{for(const x of k)if(o[x]===undefined||o[x]==='')throw new Error(w+': немає '+x)};
export const EMPTY=()=>({updated:'',people:[],events:[],places:[],ventures:[],clans:[],moves:[],patterns:[],archives:[],sources:[],ties:[],hypos:[],folk:[],facts:[],links:[],joints:[]});
export class Baza{
  constructor(t){this.t=t||JSON.parse(readFileSync(P('tree.json'),'utf8'));this.docs=[]}
  one(l,id){return this.t[l].find(x=>x.id===id)}
  put(l,o){const old=this.one(l,o.id);old?Object.assign(old,o):this.t[l].push(o);return old||o}
  place(id,o){need({...o,id},['name','lat','lon','about'],'місце '+id);return this.put('places',{id,sub:'',who:this.one('places',id)?.who||[],...o})}
  clan(id,o){need(o,['name','about','kind'],'рід '+id);return this.put('clans',{id,sub:'',c:'#7f6f52',places:[],variants:[],...o})}
  // Нова людина або доповнення наявної: передай лише те, що змінилось. Шлюб і місце стають двосторонніми самі.
  person(id,o){const old=this.one('people',id);if(!old)need(o,['name','sex','gen','clan'],'людина '+id);
    const p=this.put('people',old?{id,...o}:{id,short:o.name.replace(/\s*\(.*$/,'').split(' ').filter((_,i,a)=>i===0||i===a.length-1).join(' '),status:'partial',alive:false,places:[],notes:[],gaps:[],...o});
    for(const x of p.places)if(!this.one('places',x)?.who.includes(id))(this.one('places',x)||(()=>{throw new Error(id+': немає місця '+x)})()).who.push(id);
    for(const s of p.spouse||[]){const q=this.one('people',s);if(q&&!(q.spouse||[]).includes(id))(q.spouse??=[]).push(id)}
    return p}
  // Стик: чому батьки саме ці. lvl - proven | probable | possible; без доказів не приймає.
  joint(id,lvl,pro,con=[],next='',doc=[]){if(!pro.length||lvl!=='proven'&&!con.length)throw new Error('стик '+id+': потрібне "за", а якщо не доведено - і "проти"');return this.put('joints',{id,lvl,pro,con,next,doc})}
  source(id,o){need(o,['archive','code','what'],'джерело '+id);return this.put('sources',{id,years:'',who:[],checked:'opened',free:true,...o})}
  // Запис із документа: d дата, t що сталось, kind тип, who люди, src джерело, ref номер акту, h заголовок, doc номер скану, roles хто ким був.
  tie(o){need(o,['d','t','kind','who'],'запис '+o.d);this.t.ties.push({proof:'archive',certainty:'proven',...o});return o}
  fact(o){need(o,['type','y','d','h','t','who'],'факт '+o.h);this.t.facts.push(o)}
  move(o){need(o,['from','to','who','label','when','y'],'переїзд '+o.label);this.t.moves.push(o)}
  folk(id,o){need(o,['name','sex','note'],'людина поруч '+id);return this.put('folk',{id,...o})}
  nextDoc(){const m=existsSync(P('film/PIDPYSY.md'))?[...readFileSync(P('film/PIDPYSY.md'),'utf8').matchAll(/^\| (\d+) \|/gm)].map(x=>+x[1]):[];return String(Math.max(0,...m,...this.docs.map(d=>+d.n))+1).padStart(2,'0')}
  // Скан: file - звідки взяти зображення, cap - що на ньому, title - короткий заголовок, section - розділ, rel - звʼязок із родом.
  doc(o){need(o,['file','title','cap','section'],'документ');const n=o.n||this.nextDoc();this.docs.push({...o,n});return n}
  save(){for(const p of this.t.people)for(const s of p.spouse||[]){const q=this.one('people',s);if(!q)throw new Error(p.id+': немає людини '+s+' (spouse)');if(!(q.spouse||[]).includes(p.id))(q.spouse??=[]).push(p.id)}
    this.t.updated=new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10);
    if(this.docs.length){mkdirSync(P('film/robochi'),{recursive:true});let md=existsSync(P('film/PIDPYSY.md'))?readFileSync(P('film/PIDPYSY.md'),'utf8').trimEnd():'# Документи: підписи до сканів',names='',sec='';
      for(const d of this.docs){const f=`${d.n}-${basename(d.file,extname(d.file)).replace(/^\d+-/,'')}${extname(d.file)}`;if(!existsSync(P('film/robochi/'+f)))copyFileSync(new URL(d.file,R),P('film/robochi/'+f));
        if(d.section!==sec){md+=`\n\n## ${d.section}\n\n${d.head?'Джерело: '+d.head+'\n\n':''}**Звʼязок із родом: ${d.rel||'прямі предки.'}**\n\n| № | Файл | Що на ньому |\n|---|---|---|`;sec=d.section}
        md+=`\n| ${d.n} | \`robochi/${f}\` | ${d.url?`[${d.date||'Скан'}](${d.url}): `:''}${d.cap} |`;names+=`'${d.n}':${JSON.stringify(d.title)},\n`}
      writeFileSync(P('film/PIDPYSY.md'),md+'\n');const g=readFileSync(P('foto-dani.mjs'),'utf8');writeFileSync(P('foto-dani.mjs'),g.replace('export const T={\n','export const T={\n'+names))}
    writeFileSync(P('tree.json.tmp'),JSON.stringify(this.t,null,1)+'\n');renameSync(P('tree.json.tmp'),P('tree.json'));this.docs=[]}
}
