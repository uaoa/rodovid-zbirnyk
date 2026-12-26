#!/usr/bin/env node
// Перевірка родоводу: логіка дат, цілісність графа, повнота класифікаторів.
// Запуск: node rodovid/validate.mjs            - звіт
//         node rodovid/validate.mjs --fix      - дописати обчислювані поля (sosa, line, status, risk)
//         node rodovid/validate.mjs --json     - машинний вивід

import { readFileSync, writeFileSync } from 'node:fs';
import { PERSON_FIELDS, GAP_FIELDS, GAP_TYPE, GAP_SRC, PRI, LINE, RISK, LIMITS, STATUS, PROOF, CERTAINTY, UNLOCKS, PATTERN_FIELDS, PATTERN_KIND, EVENT_FIELDS, FACT_FIELDS, FACT_TYPE, FOLK_FIELDS, ROLE, LINK_TYPE, STAN, CLAN_KIND, SOURCE_FIELDS, TIE_FIELDS, EDGE } from './schema.mjs';

const file = new URL('tree.json', import.meta.url);
const t = JSON.parse(readFileSync(file, 'utf8'));
const cfg = JSON.parse(readFileSync(new URL('nalashtuvannia.json', import.meta.url), 'utf8'));
const by = Object.fromEntries(t.people.map((p) => [p.id, p]));
const placeIds = new Set(t.places.map((p) => p.id));
const clanIds = new Set(t.clans.map((c) => c.id));

const errors = [];
if (!by[cfg.root]) { console.error(`nalashtuvannia.json: немає людини ${cfg.root}`); process.exit(1); }
const warns = [];
const notes = [];
const E = (who, msg) => errors.push({ who, msg });
const W = (who, msg) => warns.push({ who, msg });
const N = (who, msg) => notes.push({ who, msg });

// ── Дати ───────────────────────────────────────────────────────────────────
// Приймає 17.12.2001, 2001, ≈1930-1938, "до 2015 (рік уточнити)", --12-17.
export function parseDate(s) {
  if (!s) return null;
  const str = String(s);
  const dmy = str.match(/(\d{2})\.(\d{2})\.(\d{4})/);
  if (dmy) return { y: +dmy[3], m: +dmy[2], d: +dmy[1], exact: true, raw: str };
  const range = str.match(/(\d{4})\s*[-–—]\s*(\d{4})/);
  if (range) return { y: (+range[1] + +range[2]) / 2, from: +range[1], to: +range[2], exact: false, raw: str };
  const one = str.match(/(\d{4})/);
  if (one) return { y: +one[1], exact: false, raw: str };
  return null;
}
const year = (s) => parseDate(s)?.y ?? null;
// Рамка років: [найраніше, найпізніше]. Для точної дати обидва = рік.
function span(p) {
  const b = parseDate(p.born);
  if (b?.exact) return [b.y, b.y];
  const e = parseDate(p.bornEst || p.born);
  if (!e) return [null, null];
  return [e.from ?? e.y, e.to ?? e.y];
}

// ── 0. Події: заголовок, сторона й живі посилання на людей ──────────────────
for (const [i, e] of (t.events || []).entries()) {
  const id = `подія ${i} (${e.h || e.y})`;
  for (const [k, def] of Object.entries(EVENT_FIELDS)) {
    if (def.required && e[k] == null) E(id, `немає обовʼязкового поля ${k}`);
    if (def.enum && e[k] != null && !def.enum.includes(e[k])) E(id, `${k}="${e[k]}" поза переліком: ${def.enum.join('|')}`);
  }
  for (const w of e.who || []) if (!by[w]) E(id, `who: немає людини ${w}`);
}

// ── 0а. Типізований шар: факти, ролі, люди поруч, роди ─────────────────────
const folkIds = new Set((t.folk || []).map((x) => x.id));
const known = (i) => by[i] || folkIds.has(i);
const checkRoles = (id, x) => {
  for (const r of x.roles || []) {
    if (!ROLE[r.r]) E(id, `роль "${r.r}" поза ROLE`);
    if (!known(r.id)) E(id, `роль: немає людини ${r.id}`);
    for (const k of r.kum || []) if (!known(k)) E(id, `kum: немає людини ${k}`);
  }
};
for (const [i, x] of (t.facts || []).entries()) {
  const id = `факт ${i} (${x.h})`;
  for (const [k, def] of Object.entries(FACT_FIELDS)) {
    if (def.required && x[k] == null) E(id, `немає поля ${k}`);
    if (def.enum && x[k] != null && !def.enum.includes(x[k])) E(id, `${k}="${x[k]}" поза переліком`);
  }
  for (const w of x.who || []) if (!by[w]) E(id, `who: немає людини ${w}`);
  checkRoles(id, x);
}
for (const x of t.ties || []) checkRoles(`звʼязок ${x.d}`, x);
for (const x of t.events || []) if (!FACT_TYPE[x.type]) E(`подія ${x.h}`, `type="${x.type}" поза FACT_TYPE`);
for (const x of t.folk || []) for (const [k, def] of Object.entries(FOLK_FIELDS)) if (def.required && !x[k]) E(x.id || 'folk', `немає поля ${k}`);
{
  const used = new Set([...(t.ties || []), ...(t.facts || [])].flatMap((x) => (x.roles || []).flatMap((r) => [r.id, r.to, ...(r.kum || [])])).concat((t.links || []).flatMap((l) => [l.a, l.b])));
  for (const x of t.folk || []) {
    for (const k of Object.keys(x)) if (!(k in FOLK_FIELDS)) W(x.id, `людина поруч: невідоме поле ${k}`);
    if (!used.has(x.id)) N(x.id, `"${x.name}": людина поруч без ролі в жодному записі - додати roles, інакше її не видно в хронології`);
  }
}
for (const x of t.links || []) { if (!LINK_TYPE[x.type]) E('links', `type="${x.type}" поза LINK_TYPE`); for (const i of [x.a, x.b]) if (!known(i)) E('links', `немає людини ${i}`); }
for (const p of t.people) if (p.stan && !STAN[p.stan]) E(p.id, `stan="${p.stan}" поза STAN`);
for (const c of t.clans) { if (!CLAN_KIND[c.kind]) E(c.id, `рід без виду: kind="${c.kind}"`); if (!c.about) W(c.id, 'рід без опису about'); for (const x of c.places || []) if (!placeIds.has(x)) E(c.id, `рід: невідоме місце ${x}`); }

// ── 1. Поля й перелічення ──────────────────────────────────────────────────
for (const p of t.people) {
  for (const [k, def] of Object.entries(PERSON_FIELDS)) {
    if (def.required && p[k] == null) E(p.id, `немає обовʼязкового поля ${k}`);
    if (def.enum && p[k] != null && !def.enum.includes(p[k])) E(p.id, `${k}="${p[k]}" поза переліком: ${def.enum.join('|')}`);
  }
  for (const k of Object.keys(p)) if (!(k in PERSON_FIELDS) && k !== 'x') W(p.id, `невідоме поле ${k}`);
  if (!clanIds.has(p.clan)) E(p.id, `clan "${p.clan}" не описаний у clans[]`);
}

// ── 2. Граф: посилання й симетрія ──────────────────────────────────────────
const seen = new Set();
for (const p of t.people) {
  if (seen.has(p.id)) E(p.id, 'дубльований id');
  seen.add(p.id);
  for (const x of p.parents || []) if (!by[x]) E(p.id, `parents → невідомий id ${x}`);
  for (const s of p.spouse || []) {
    if (!by[s]) E(p.id, `spouse → невідомий id ${s}`);
    else if (!(by[s].spouse || []).includes(p.id)) E(p.id, `spouse ${s} не вказує назад`);
  }
  for (const u of p.unwed || []) if (!by[u]) E(p.id, `unwed → невідомий id ${u}`);
  for (const pl of p.places || []) {
    if (!placeIds.has(pl)) E(p.id, `places → невідоме місце ${pl}`);
    else if (!(t.places.find((x) => x.id === pl).who || []).includes(p.id)) W(p.id, `місце ${pl} не містить людину у who[]`);
  }
  if ((p.parents || []).length === 1) N(p.id, 'відомий лише один з батьків');
  if ((p.parents || []).length > 2) E(p.id, 'більше двох батьків');
}
for (const pl of t.places) for (const w of pl.who || []) {
  if (!by[w]) E(pl.id, `place.who → невідомий id ${w}`);
  else if (!(by[w].places || []).includes(pl.id)) W(pl.id, `у who[] є ${w}, а в нього немає цього місця в places[]`);
}
for (const m of t.moves) {
  if (!by[m.who]) E('moves', `переїзд "${m.label}" → невідома людина ${m.who}`);
  if (!placeIds.has(m.from)) E('moves', `переїзд "${m.label}" → невідоме місце from=${m.from}`);
  if (!placeIds.has(m.to)) E('moves', `переїзд "${m.label}" → невідоме місце to=${m.to}`);
  if (m.clan && !clanIds.has(m.clan)) W('moves', `переїзд "${m.label}" → невідомий рід ${m.clan}`);
}
for (const v of t.ventures || []) for (const w of v.who || []) if (!by[w]) E(v.id, `venture.who → невідомий id ${w}`);

// ── 3. Логіка дат ──────────────────────────────────────────────────────────
for (const p of t.people) {
  const b = year(p.born), d = year(p.died);
  if (b && d && d < b) E(p.id, `помер (${p.died}) раніше, ніж народився (${p.born})`);
  if (b && d && d - b > LIMITS.maxLifespan) E(p.id, `вік ${d - b} років - понад ${LIMITS.maxLifespan}`);
  if (p.alive === true && d) E(p.id, 'позначений живим, але має дату смерті');
  if (p.died && p.alive !== false) W(p.id, 'має дату смерті, але alive не false');

  const [bFrom, bTo] = span(p);
  for (const kidId of t.people.filter((k) => (k.parents || []).includes(p.id)).map((k) => k.id)) {
    const kid = by[kidId];
    const kb = year(kid.born) ?? span(kid)[0];
    if (!kb || !bFrom) continue;
    const ageMin = kb - bTo, ageMax = kb - bFrom;
    const min = p.sex === 'f' ? LIMITS.motherMinAge : LIMITS.fatherMinAge;
    const max = p.sex === 'f' ? LIMITS.motherMaxAge : LIMITS.fatherMaxAge;
    if (ageMax < min) E(p.id, `дитина ${kidId} (${kid.born || span(kid)[0]}) народилась, коли батькам було щонайбільше ${ageMax} р.`);
    if (ageMin > max) E(p.id, `дитина ${kidId} народилась, коли батькам було щонайменше ${ageMin} р. (межа ${max})`);
    // Рамки мають сходитись і на КРАЯХ: інакше дві правдоподібні рамки разом дають
    // батька-підлітка. Це ловить саме ті помилки, що виникають при ручному звуженні.
    const kidTo = span(kid)[1] ?? kb;
    if (bFrom && kidTo && kidTo - bTo < min) W(p.id, `на краях рамок дитині ${kidId} відповідає вік батьків ${kidTo - bTo} р. - звузити одну з рамок`);
    if (year(p.died) && kb > year(p.died) + (p.sex === 'f' ? 0 : 1)) E(p.id, `дитина ${kidId} народилась після смерті (${p.died})`);
  }
}
// Події й переїзди проти життя учасника
for (const m of t.moves) {
  const p = by[m.who]; if (!p || !m.y) continue;
  const [bFrom] = span(p);
  if (bFrom && m.y < bFrom) E('moves', `"${m.label}" (${m.y}) раніше за народження ${m.who} (${p.born || p.bornEst})`);
  const d = year(p.died);
  if (d && m.y > d) E('moves', `"${m.label}" (${m.y}) пізніше за смерть ${m.who} (${p.died})`);
}

// ── 4. Прогалини ───────────────────────────────────────────────────────────
let gapN = 0, typed = 0;
for (const p of t.people) {
  for (const g of p.gaps || []) {
    gapN++;
    if (typeof g === 'string') { W(p.id, `прогалина без типу: "${g.slice(0, 50)}"`); continue; }
    typed++;
    for (const [k, def] of Object.entries(GAP_FIELDS)) {
      if (def.required && g[k] == null) W(p.id, `прогалина "${String(g.q).slice(0, 40)}" без поля ${k}`);
      if (def.enum && g[k] != null && !def.enum.includes(g[k])) E(p.id, `прогалина: ${k}="${g[k]}" поза переліком`);
    }
    // src:call означає "запитати живого родича", а не "запитати цю людину".
    // Тому для померлого обовʼязкове поле ask: кого саме питати.
    if (g.src === 'call' && !g.ask) {
      if (p.alive === false) E(p.id, `прогалина про померлого з src:call, але не вказано ask - кого питати: "${String(g.q).slice(0, 40)}"`);
      else if (!p.alive) W(p.id, `src:call без ask, а чи жива людина - невідомо: "${String(g.q).slice(0, 40)}"`);
    }
    if (g.ask && !by[g.ask]) E(p.id, `прогалина: ask="${g.ask}" - такої людини немає в дереві`);
    if (g.ask && by[g.ask]?.alive === false) E(p.id, `прогалина: ask="${g.ask}" - ця людина померла, питати нікого`);
  }
}

// ── 5. Обчислювані класифікатори ───────────────────────────────────────────
// Соса-Стредоніц: 1 основа дерева, батько 2, мати 3, далі × 2 / × 2 + 1.
const sosa = {};
(function walk(id, n) {
  if (!by[id] || sosa[id]) return;
  sosa[id] = n;
  const [f, m] = by[id].parents || [];
  if (f) walk(f, n * 2);
  if (m) walk(m, n * 2 + 1);
})(cfg.root, 1);

// Лінія спорідненості щодо основи дерева.
function lineOf(id) {
  const n = sosa[id];
  if (n === 1) return null;
  if (n) {
    let k = n, patri = true, matri = true;
    while (k > 1) { if (k % 2) patri = false; else matri = false; k = Math.floor(k / 2); }
    if (patri) return 'patrilineal';
    if (matri) return 'matrilineal';
    return n % 2 === 0 || Math.floor(n / 2) === 1 ? (n === 3 ? 'maternal' : null) : null;
  }
  return null;
}
function sideOf(id) {
  const n = sosa[id];
  if (!n || n === 1) return null;
  let k = n; while (k > 3) k = Math.floor(k / 2);
  return k === 2 ? 'paternal' : 'maternal';
}
function computedLine(p) {
  if (p.inlaw) return 'affinal';
  const n = sosa[p.id];
  if (n === 1) return null;
  if (n) return lineOf(p.id) || sideOf(p.id);
  return 'collateral';
}
// Статус з наповненості картки.
function statusOf(p) {
  if (p.born && (p.bornPlace || p.place)) return 'known';
  const facts = [p.born, p.bornEst, p.died, p.place, p.maiden, (p.notes || []).length > 2].filter(Boolean).length;
  return facts >= 2 ? 'partial' : 'unknown';
}
// Ризик втратити джерело.
function riskOf(p) {
  const occupiedPlaces = cfg.occupied || [];
  if (p.alive && (p.places || []).some((x) => occupiedPlaces.includes(x))) return 'occupied';
  const b = year(p.born) ?? span(p)[0];
  if (p.alive && b && 2026 - b >= LIMITS.elderlyFrom) return 'age';
  if (p.alive === false || !p.alive) return 'none';
  return 'none';
}

for (const p of t.people) {
  const want = statusOf(p);
  if (p.status !== want) W(p.id, `status="${p.status}", а за наповненістю картки має бути "${want}"`);
  const wl = computedLine(p);
  if (wl && p.line && p.line !== wl) E(p.id, `line="${p.line}", обчислено "${wl}"`);
  if (wl && !p.line) N(p.id, `немає line (обчислено: ${wl})`);
  if (sosa[p.id] && p.sosa !== sosa[p.id]) N(p.id, `немає/невірний sosa (обчислено: ${sosa[p.id]})`);
  const wr = riskOf(p);
  if (wr !== 'none' && p.risk !== wr) N(p.id, `немає risk (обчислено: ${wr})`);
  if (p.cause && year(p.died) >= 1950) E(p.id, 'причина смерті після 1950 року: лише в notes, бо cause видно на сімейному сайті');
  if (p.repr) for (const k of ['sure', 'why', 'arrest', 'charge', 'court', 'term', 'fate', 'rehab', 'url']) if (!p.repr[k]) E(p.id, 'repr без поля ' + k + ' (невідоме так і писати: невідомо)');
  if (p.edge) {
    const e = p.edge, full = (p.parents || []).length === 2;
    if (!EDGE[e.k]) E(p.id, `edge.k="${e.k}" поза EDGE`);
    if (e.k === 'key') {
      if (!e.q || !e.opens || !e.who?.length) E(p.id, 'edge key: потрібні q, who, opens');
      for (const w of e.who || []) if (by[w]?.alive !== true) E(p.id, `edge key: ${w} - немає такої живої людини`);
    } else {
      if (!e.why) E(p.id, 'edge без why: чому далі не йде');
      if (full) W(p.id, 'edge arch/wall, а обоє батьків уже відомі: прибрати');
    }
  }
  if (p.burialEst && p.burial) E(p.id, 'є і burial, і burialEst: лишити відоме');
  if (p.burialEst && !p.burialWhy) E(p.id, 'burialEst без пояснення burialWhy');
  if (p.burialEst && p.alive) E(p.id, 'burialEst у живої людини');
  if (p.died && !p.burial && !p.burialEst) N(p.id, 'місце поховання не записано (burial або burialEst)');
  if (p.died && year(p.died) < 1950 && !p.cause) N(p.id, 'причину смерті не записано (cause)');
  if (p.alive == null && !p.died) N(p.id, 'невідомо, чи жива людина (alive не задано)');
  if (!p.proof && (p.born || p.died)) N(p.id, 'є дати, але не вказано proof: звідки вони відомі');
}

// ── 6. Патерни роду ────────────────────────────────────────────────────────
for (const pat of t.patterns || []) {
  for (const [k, def] of Object.entries(PATTERN_FIELDS)) {
    if (def.required && pat[k] == null) E(pat.id || 'patterns', `патерн без обовʼязкового поля ${k}`);
    if (def.enum && pat[k] != null && !def.enum.includes(pat[k])) E(pat.id, `патерн: ${k}="${pat[k]}" поза переліком`);
  }
  for (const w of pat.who || []) if (!by[w]) E(pat.id, `патерн who → невідомий id ${w}`);
  if (pat.status === 'confirmed' && !pat.implies) N(pat.id, 'патерн підтверджений, але немає implies: що з нього випливає');
}

// ── 7. Архівні сліди ───────────────────────────────────────────────────────
for (const src of t.sources || []) {
  for (const [k, def] of Object.entries(SOURCE_FIELDS)) {
    if (def.required && src[k] == null) E(src.id || 'sources', `архівний слід без поля ${k}`);
    if (def.enum && src[k] != null && !def.enum.includes(src[k])) E(src.id, `джерело: ${k}="${src[k]}" поза переліком`);
  }
  for (const w of src.who || []) if (!by[w]) E(src.id, `джерело who → невідомий id ${w}`);
  if (src.checked === 'claimed') N(src.id, 'шифр НЕ перевірений - не спиратись у запиті в архів');
}

// ── 7а. Звʼязки: у кожного є вид доказу, а в архівного - посилання на джерело ─
const srcIds = new Set((t.sources || []).map((s) => s.id));
for (const x of t.ties || []) {
  const id = `звʼязок ${x.d}`;
  for (const [k, def] of Object.entries(TIE_FIELDS)) {
    if (def.required && x[k] == null) E(id, `немає поля ${k}`);
    if (def.enum && x[k] != null && !def.enum.includes(x[k])) E(id, `${k}="${x[k]}" поза переліком`);
  }
  for (const w of x.who || []) if (!by[w]) E(id, `who → невідомий id ${w}`);
  if (x.src && !srcIds.has(x.src)) E(id, `src → невідоме джерело ${x.src}`);
  if (!x.src && ['archive', 'external'].includes(x.proof)) E(id, 'архівний факт без джерела');
}
// ── 7б. Припущення: версії посилаються на людей дерева, а вибрана за замовчуванням існує ─
for (const h of t.hypos || []) {
  const id = `припущення ${h.id}`, ids = h.opts.map((o) => o.id);
  for (const w of [...h.who, ...h.slots]) if (!by[w]) E(id, `невідомий id ${w}`);
  if (new Set(ids).size !== ids.length) E(id, 'повторюється id версії');
  if (h.def && !ids.includes(h.def)) E(id, `def → невідома версія ${h.def}`);
  for (const k of ['q', 'known', 'decide']) if (!h[k]) E(id, `немає поля ${k}`);
  for (const o of h.opts) {
    if (!['strong', 'likely', 'mid', 'weak', 'out'].includes(o.w)) E(id, `${o.id}: оцінка "${o.w}" поза переліком`);
    if (!o.pro.length && !o.con.length) E(id, `${o.id}: ні "за", ні "проти"`);
    for (const k of Object.keys(o.ppl || {})) if (!h.slots.includes(k)) E(id, `${o.id}: ${k} не входить у slots`);
  }
}
// ── Особисті посилання: slug не збігається з іншим slug чи id ─
{ const seen = new Set(); for (const p of t.people) if (p.slug) { if (by[p.slug] || seen.has(p.slug) || !/^[a-z0-9-]+$/.test(p.slug)) E(p.id, `slug "${p.slug}" зайнятий або з зайвими знаками`); seen.add(p.slug); } }
// ── 7в. Певність: у кожного прямого предка з батьками є стик із доказами ─
{
  const docIds = new Set(JSON.parse(readFileSync(new URL('dokumenty.json', import.meta.url), 'utf8')).map((d) => d.id)), have = new Set();
  for (const j of t.joints || []) {
    const id = `стик ${j.id}`;
    if (!by[j.id]) { E(id, 'невідомий id'); continue; }
    if (have.has(j.id)) E(id, 'повторюється'); have.add(j.id);
    if (!['proven', 'probable', 'possible'].includes(j.lvl)) E(id, `lvl="${j.lvl}" поза переліком`);
    if (!j.pro?.length) E(id, 'немає жодного "за"');
    if (j.lvl !== 'proven' && !j.con?.length) E(id, 'не доведено, але не сказано, чого бракує');
    for (const d of j.doc || []) if (!docIds.has(d)) E(id, `невідомий документ ${d}`);
  }
  for (const id of Object.keys(sosa)) if (by[id].parents?.length && !have.has(id)) W(id, 'є батьки, але немає стику в joints: чому саме вони');
}
const tied = new Set((t.ties || []).flatMap((x) => x.who));
for (const p of t.people) if (p.proof === 'archive' && !tied.has(p.id)) N(p.id, 'доказ "архів", але жодного запису в ties: немає посилання');

// ── 8. Покриття прямих предків ─────────────────────────────────────────────
const ancByGen = {};
for (const [id, n] of Object.entries(sosa)) {
  const g = Math.floor(Math.log2(n));
  (ancByGen[g] ||= []).push(id);
}

// ── Вивід ──────────────────────────────────────────────────────────────────
const fix = process.argv.includes('--fix');
if (fix) {
  for (const p of t.people) {
    if (sosa[p.id]) p.sosa = sosa[p.id];
    const wl = computedLine(p); if (wl) p.line = wl;
    p.status = statusOf(p);
    const wr = riskOf(p); if (wr !== 'none') p.risk = wr;
  }
  writeFileSync(file, JSON.stringify(t, null, 1) + '\n');
  console.log('tree.json оновлено: sosa, line, status, risk');
}

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ errors, warns, notes }, null, 1));
} else {
  const show = (title, arr, mark) => {
    if (!arr.length) return;
    console.log(`\n${mark} ${title}: ${arr.length}`);
    for (const x of arr) console.log(`   ${x.who}: ${x.msg}`);
  };
  console.log(`Родовід: ${t.people.length} людей, ${t.events.length} подій, ${t.places.length} місць, ${t.moves.length} переїздів, ${t.clans.length} родів`);
  console.log(`Прогалини: ${gapN}, з них типізовано ${typed} (${Math.round((typed / gapN) * 100)}%)`);
  console.log('Прямі предки за поколіннями (з 2^g можливих):');
  for (let g = 0; g <= 6; g++) {
    const have = (ancByGen[g] || []).length;
    if (!have && g > 4) continue;
    console.log(`   ${g}: ${have} / ${2 ** g}${g > 1 ? `  ${'█'.repeat(have)}${'·'.repeat(Math.max(0, Math.min(32, 2 ** g) - have))}` : ''}`);
  }
  show('ПОМИЛКИ', errors, '✗');
  show('ПОПЕРЕДЖЕННЯ', warns, '!');
  show('ЩО ДОПИСАТИ (--fix зробить сам)', notes, '·');
  console.log(`\nРазом: ${errors.length} помилок, ${warns.length} попереджень, ${notes.length} нотаток.`);
}
process.exit(errors.length ? 1 : 0);
