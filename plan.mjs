#!/usr/bin/env node
// План дій: що робити далі, у порядку вигоди. Рахується з tree.json, а не пишеться руками.
// Ідея проста: кожна прогалина має ціну (де шукати), вигоду (що розблокує) і терміновість
// (чи зникне джерело). Сортуємо за цим, а не за тим, що першим спало на думку.
//
// Запуск: node rodovid/plan.mjs            - топ-20 кроків
//         node rodovid/plan.mjs --all      - усі
//         node rodovid/plan.mjs --free     - лише безкоштовні
//         node rodovid/plan.mjs --who <id> - по одній людині
//         node rodovid/plan.mjs --md       - markdown для друку

import { readFileSync } from 'node:fs';
import { GAP_SRC, GAP_TYPE, UNLOCKS, RISK } from './schema.mjs';

const t = JSON.parse(readFileSync(new URL('tree.json', import.meta.url), 'utf8'));
const by = Object.fromEntries(t.people.map((p) => [p.id, p]));

// Вартість кроку: скільки це коштує грошей і часу. Менше - краще.
const COST = { call: 0, home: 0, online: 0, grave: 2, racs: 3, archive: 5, field: 6, dna: 7 };
// Вигода: що крок відкриває.
const GAIN = { generation: 10, branch: 8, living: 7, document: 5, story: 2 };
// Терміновість: джерело може зникнути.
const URGENT = { age: 6, occupied: 5, war: 4, decay: 3, none: 0 };

const rows = [];
for (const p of t.people) {
  for (const g of p.gaps || []) {
    if (typeof g === 'string') continue;
    const cost = COST[g.src] ?? 4;
    // Без явного unlocks крок вважається дрібним: інакше сотня питань "рік народження"
    // забиває собою справжні проривні кроки.
    const gain = GAIN[g.unlocks] ?? (g.pri === 1 ? 3 : g.pri === 2 ? 1.5 : 0.5);
    const urgent = URGENT[p.risk] ?? 0;
    // Пріоритет: вигода важить найбільше, далі терміновість, вартість лише стримує.
    const score = gain * 3 + urgent * 1.2 - cost * 0.8 + (4 - g.pri);
    rows.push({
      score, who: p.id, name: p.short, q: g.q, src: g.src, t: g.t, pri: g.pri,
      ask: g.ask, where: g.where, unlocks: g.unlocks, risk: p.risk, cost,
    });
  }
}
rows.sort((a, b) => b.score - a.score);

const args = process.argv.slice(2);
const only = args.includes('--who') ? args[args.indexOf('--who') + 1] : null;
let list = rows;
if (only) list = rows.filter((r) => r.who === only);
if (args.includes('--free')) list = list.filter((r) => r.cost === 0);
if (!args.includes('--all') && !only) list = list.slice(0, 20);

// Скільки кроків на кожну живу людину: кому дзвонити першим.
const byAsk = {};
for (const r of rows) if (r.ask) (byAsk[r.ask] ||= []).push(r);

if (args.includes('--md')) {
  console.log('# План: що робити далі\n');
  console.log(`Згенеровано з tree.json ${t.updated}. Кроків усього: ${rows.length}.\n`);
  let n = 0;
  for (const r of list) {
    n++;
    const src = GAP_SRC[r.src];
    console.log(`## ${n}. ${r.name}\n`);
    console.log(`**${r.q}**\n`);
    console.log(`- Де: ${src ? src[0] + ' ' + src[1] : r.src}${r.where ? ' — ' + r.where : ''}`);
    if (r.ask && by[r.ask]) console.log(`- Кого питати: ${by[r.ask].short}`);
    if (r.unlocks) console.log(`- Відкриває: ${UNLOCKS[r.unlocks]}`);
    if (r.risk && r.risk !== 'none') console.log(`- Терміново: ${RISK[r.risk]}`);
    console.log('');
  }
} else {
  const W = (s, n) => String(s ?? '').padEnd(n).slice(0, n);
  console.log(`\nПлан дій з ${rows.length} кроків. Показано ${list.length}.\n`);
  console.log(W('#', 4) + W('хто', 19) + W('де', 25) + W('відкриває', 17) + 'що зробити');
  console.log('─'.repeat(132));
  list.forEach((r, i) => {
    const src = GAP_SRC[r.src];
    const mark = r.cost === 0 ? '·' : r.cost >= 5 ? '₴₴' : '₴';
    console.log(
      W(i + 1, 4) + W(r.name, 19) + W((src ? src[1] + ' ' + src[0] : r.src) + mark, 25) +
      W(r.unlocks ? UNLOCKS[r.unlocks].replace('Відкриває ', '').replace('Веде до ', '').slice(0, 16) : '', 17) +
      r.q.slice(0, 68),
    );
  });
  console.log('\n── Кому дзвонити: скільки питань на кожного ──');
  Object.entries(byAsk).sort((a, b) => b[1].length - a[1].length).forEach(([id, rs]) => {
    const p = by[id];
    if (!p) return;
    const risk = p.risk && p.risk !== 'none' ? `  ⚠ ${RISK[p.risk]}` : '';
    console.log(`  ${W(p.short, 22)} ${String(rs.length).padStart(3)} питань${risk}`);
  });
  const free = rows.filter((r) => r.cost === 0).length;
  console.log(`\nБезкоштовних кроків: ${free} з ${rows.length}. Платних архівних: ${rows.filter((r) => r.cost >= 5).length}.`);
}
