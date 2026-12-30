{
const $ = id => document.getElementById(id), T = Timetable, el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
const NAME = { fajr: 'Fajr', sunrise: 'Sunrise', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' }, FIVE = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const title = k => k.endsWith('_j') ? NAME[k.slice(0, -2)] + ' jama’ah' : NAME[k] || 'Not used';
const METHODS = { MoonsightingCommittee: 'Moonsighting Committee', MuslimWorldLeague: 'Muslim World League', NorthAmerica: 'ISNA (North America)', Egyptian: 'Egyptian Authority', Karachi: 'Karachi', UmmAlQura: 'Umm al-Qura', Dubai: 'Dubai', Qatar: 'Qatar', Kuwait: 'Kuwait', Singapore: 'Singapore, Malaysia, Indonesia', Turkey: 'Turkey (Diyanet)', Tehran: 'Tehran' };
const BY = { GB: 'MoonsightingCommittee', IE: 'MoonsightingCommittee', US: 'NorthAmerica', CA: 'NorthAmerica', SA: 'UmmAlQura', EG: 'Egyptian', PK: 'Karachi', IN: 'Karachi', BD: 'Karachi', AF: 'Karachi', AE: 'Dubai', QA: 'Qatar', KW: 'Kuwait', SG: 'Singapore', MY: 'Singapore', ID: 'Singapore', BN: 'Singapore', TR: 'Turkey', IR: 'Tehran' };
const KEY = 'prayer-alerts-1', myTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
const VERSION = document.querySelector('meta[name=version]').content, Q = VERSION && '?v=' + VERSION;
let S = { rows: [], file: '', info: null, city: null, guessed: false, method: 'MuslimWorldLeague', madhab: 'shafi', which: FIVE.slice(), at: 'b', lead: 0, span: 30, wsun: true, wisha: false }, cities = [];
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY)) || {}); } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const say = (t, id = 'msg') => { $(id).textContent = t; $(id).hidden = !t; };
const id = d => d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate(), plus = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const fmt = (t, tz) => new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit', timeZone: tz }).format(t);
const country = c => { try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(c); } catch { return c; } };
const label = c => [c[0], c[2], country(c[1])].filter(Boolean).join(', ');

// One day's prayers as real moments in time: the mosque's day if there is one, otherwise the city's.
function dayTimes(d) {
  const r = S.rows.find(r => r.y * 10000 + r.m * 100 + r.d === id(d)), out = {};
  if (r) { for (const k of T.KINDS) { const m = r.cells[k] != null ? T.minutes(k, r.cells[k]) : null; if (m != null) out[k] = new Date(r.y, r.m, r.d, 0, m); } if (Object.keys(out).length) return { src: 'mosque', t: out, tz: myTz }; }
  if (!S.city) return null;
  const at = new adhan.Coordinates(S.city[3], S.city[4]), p = adhan.CalculationMethod[S.method]();
  p.madhab = S.madhab; p.highLatitudeRule = adhan.HighLatitudeRule.recommended(at); p.polarCircleResolution = adhan.PolarCircleResolution.AqrabYaum;
  const x = new adhan.PrayerTimes(at, d, p); for (const k in NAME) if (!isNaN(x[k])) out[k] = x[k];
  return { src: 'city', t: out, tz: S.city[5] };
}
function schedule(days, onlyMosque) {
  const out = [], now = Date.now(); let lastMosque = null;
  for (let i = -1; i < days; i++) {
    const d = plus(new Date(), i), x = dayTimes(d); if (!x || onlyMosque && x.src !== 'mosque') continue;
    if (x.src === 'mosque') lastMosque = d;
    for (const k of S.which) {
      const b = x.t[k], j = x.t[k + '_j'], use = S.at === 'both' ? [[k, b], [k + '_j', j]] : S.at === 'j' ? [j ? [k + '_j', j] : [k, b]] : [b ? [k, b] : [k + '_j', j]];
      for (const [q, t] of use) if (t && t - S.lead * 6e4 > now) out.push({ ts: t - S.lead * 6e4, at: +t, key: id(d) + '-' + q, name: title(q) + (q === k && b && j && S.at === 'b' ? ` (jama’ah ${fmt(j, x.tz)})` : ''), src: x.src });
    }
  }
  if (lastMosque) { const t = new Date(lastMosque); t.setHours(12, 30); if (+t > now) out.push({ ts: +t, at: +t, key: 'ends-' + id(t), name: 'Prayer timetable ends today: add the new PDF', src: 'mosque' }); }
  return out.sort((a, b) => a.ts - b.ts);
}

const wait = ms => { const m = Math.ceil(ms / 6e4); return `${m >= 60 ? Math.floor(m / 60) + ' h ' : ''}${m % 60} min`; };
// Fajr lasts until sunrise: count down to it once Fajr has begun, then mark it passed.
function sunrise(x, fajr, now) {
  const t = x.t.sunrise; if (!t) return el('span');
  const over = t <= now;
  return el('span', { className: over ? 'over' : '', textContent: `Sunrise ${fmt(t, x.tz)}` + (over ? ', passed' : fajr <= now ? `, in ${wait(t - now)}` : '') });
}
function drawSky() {
  const today = new Date(), x = dayTimes(today), now = Date.now();
  if (!x) { $('where').textContent = 'Add a timetable or choose a city to see today’s times.'; $('sky').replaceChildren(...FIVE.map(k => el('div', { className: k }, el('b', { textContent: NAME[k] }), el('strong', { textContent: '–' }), el('p')))); return; }
  $('where').textContent = `${today.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}. ` + (x.src === 'mosque' ? 'From your mosque’s timetable.' : `Calculated for ${label(S.city)}${S.guessed ? ', guessed from your time zone' : ''}.`);
  const time = k => x.t[k] || x.t[k + '_j'], next = FIVE.find(k => time(k) > now);
  $('sky').replaceChildren(...FIVE.map(k => {
    const t = time(k), j = x.t[k + '_j'], left = k === next ? `Next, in ${wait(t - now)}` : '';
    return el('div', { className: k + (k === next ? ' next' : '') }, el('b', { textContent: NAME[k] }), el('strong', { textContent: t ? fmt(t, x.tz) : '–' }), el('p', {}, el('span', { textContent: [j && x.t[k] ? 'Jama’ah ' + fmt(j, x.tz) : '', left].filter(Boolean).join('. ') }), k === 'fajr' ? sunrise(x, time('fajr'), now) : ''));
  }));
}

function drawReview() {
  const has = S.rows.length > 0; $('review').hidden = !has; $('rm').hidden = !has; if (!has) { say('', 'pdfmsg'); return; }
  const keys = [...new Set(S.rows.flatMap(r => Object.keys(r.cells)))].sort((a, b) => (T.KINDS.indexOf(a) + 99) % 99 - (T.KINDS.indexOf(b) + 99) % 99), flags = T.check(S.rows);
  const f = r => new Date(r.y, r.m, r.d), a = f(S.rows[0]), z = f(S.rows[S.rows.length - 1]), span = Math.round((z - a) / 864e5) + 1, dm = d => d.toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' });
  say(`${S.file}: ${S.rows.length} days, ${dm(a)} to ${dm(z)}.`, 'pdfmsg');
  $('revmsg').textContent = 'Compare a few days with your PDF before you rely on these alerts.';
  const w = [], n = Object.values(flags).reduce((s, x) => s + Object.keys(x).length, 0), i = S.info || {};
  if (!i.sure) w.push('The PDF didn’t clearly say which month it covers, so check the dates.');
  if (i.guessed) w.push('The column headings weren’t clear, so check that each column is the right prayer.');
  if (i.dayMismatch) w.push('Some weekdays don’t match the dates.');
  if (span !== S.rows.length) w.push(`${span - S.rows.length} days in the middle are missing.`);
  if (n) w.push(`${n} highlighted ${n === 1 ? 'time looks' : 'times look'} unusual.`);
  if (z < plus(new Date(), 0)) w.push('This timetable has already ended.');
  say(w.join(' '), 'revwarn');
  $('th').replaceChildren(el('tr', {}, el('th', { textContent: 'Day' }), ...keys.map(k => { const s = el('select', { id: 'col-' + k, ariaLabel: 'Prayer in this column' }, ...T.KINDS.concat(k.startsWith('x') ? k : 'x0').map(q => el('option', { value: q, textContent: title(q), selected: q === k })));
    s.onchange = () => { for (const r of S.rows) { const c = {}, u = {}; for (const q in r.cells) { const to = q === k ? s.value : q === s.value ? k : q; c[to] = r.cells[q]; if (r.auto[q]) u[to] = 1; } r.cells = c; r.auto = u; } S.info.guessed = false; changed(); }; return el('th', {}, s); })));
  $('tb').replaceChildren(...S.rows.map((r, ri) => el('tr', { className: id(new Date()) === r.y * 10000 + r.m * 100 + r.d ? 'today' : '' }, el('td', { textContent: f(r).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }) }), ...keys.map(k => {
    const bad = flags[ri] && flags[ri][k], inp = el('input', { type: 'text', value: r.cells[k] || '', id: `c-${ri}-${k}`, ariaLabel: `${title(k)}, day ${r.d}` });
    inp.onchange = () => { const v = inp.value.trim(); if (v) r.cells[k] = v; else delete r.cells[k]; delete r.auto[k]; changed(); };
    return el('td', { className: (bad ? 'bad ' : '') + (r.auto[k] ? 'auto' : ''), title: bad || '' }, inp); }))));
}

async function readFile(file) {
  if (!file) return; say('Reading the timetable…', 'pdfmsg');
  try {
    const pdfjsLib = await import(new URL('lib/pdfjs.js' + Q, document.baseURI).href);
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('lib/pdfjs.worker.js' + Q, document.baseURI).href;
    const pages = await readPdf(new Uint8Array(await file.arrayBuffer()), pdfjsLib), r = T.parse(pages, file.name);
    if (!r.rows.length) { say(pages.some(p => p.length > 20) ? 'I couldn’t find a day-by-day table of times in this PDF. Your previous times are unchanged.' : 'This PDF is a picture or scan, with no text to read, so it can’t be used yet. Ask your mosque for the original PDF, or use city times.', 'pdfmsg'); return; }
    S.rows = r.rows; S.file = file.name; S.info = { sure: r.sure, guessed: r.guessed, dayMismatch: r.dayMismatch }; changed(); $('review').scrollIntoView({ block: 'start' });
  } catch (e) { console.error(e); say('That file couldn’t be opened as a PDF. Your previous times are unchanged.', 'pdfmsg'); }
}

const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function setCity(c, guessed) { S.city = c; S.guessed = guessed; S.method = BY[c[1]] || 'MuslimWorldLeague'; S.madhab = ['PK', 'IN', 'BD', 'AF'].includes(c[1]) ? 'hanafi' : 'shafi'; $('city').value = label(c); $('hits').replaceChildren(); changed(); }
function search() {
  const q = fold($('city').value.split(',')[0].trim()); if (q.length < 2) return $('hits').replaceChildren();
  const a = cities.filter(c => fold(c[0]).startsWith(q)).slice(0, 6);
  $('citymsg').textContent = a.length ? '' : 'Not in the list. Try the nearest larger town.';
  $('hits').replaceChildren(...a.map(c => { const b = el('button', { type: 'button', textContent: label(c) }); b.onclick = () => setCity(c, false); return el('li', {}, b); }));
}

const icsList = () => S.rows.length ? schedule(400, true) : schedule(S.span, false);
const day = t => new Date(t).toLocaleDateString([], { day: 'numeric', month: 'long' });
function ics() {
  const list = icsList(), p = n => String(n).padStart(2, '0');
  const utc = t => new Date(t).toISOString().replace(/[-:]|\.\d+/g, ''), loc = t => { const d = new Date(t); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${p(d.getHours())}${p(d.getMinutes())}00`; };
  if (!list.length) return null;
  const ev = list.flatMap(e => { const f = e.src === 'mosque' ? loc : utc; return ['BEGIN:VEVENT', `UID:${e.key}@prayer-alerts`, 'DTSTAMP:' + utc(Date.now()), 'DTSTART:' + f(e.at), 'DTEND:' + f(e.at + 6e5), 'SUMMARY:' + e.name, 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + e.name, S.lead && !e.key.startsWith('ends') ? `TRIGGER:-PT${S.lead}M` : 'TRIGGER:PT0S', 'END:VALARM', 'END:VEVENT']; });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Prayer alerts//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Prayer times', ...ev, 'END:VCALENDAR', ''].join('\r\n');
}
async function saveIcs() {
  const text = ics(); if (!text) return say('There are no upcoming times to save. Add a timetable or choose a city.');
  if (window.claude?.use) { const d = await claude.use('downloads'); if (!d) return say('Files can’t be saved in this view.'); try { await d.save({ filename: 'prayer-times.ics', data: text }); say('Saved prayer-times.ics. Now follow the steps for your phone.'); } catch (e) { if (e.code !== 'declined') say('The file couldn’t be saved here. Try opening this page in a browser.'); } return; }
  const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/calendar' })), download: 'prayer-times.ics' }); a.click(); say('Saved prayer-times.ics. Now follow the steps for your phone.'); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
}

// The iPhone widget: this person's setup, the Adhan library and widget.js in one script to paste into Scriptable.
let parts = null;
const APP = window.AndroidWidget;   // set only inside the Android app
if (APP) document.documentElement.classList.add('in-app');
function widgetSetup() {
  const days = {}, c = S.city;
  for (const r of S.rows) { const t = {}; for (const k of T.KINDS) { const m = r.cells[k] != null ? T.minutes(k, r.cells[k]) : null; if (m != null) t[k] = m; } if (Object.keys(t).length) days[r.y * 10000 + (r.m + 1) * 100 + r.d] = t; }
  if (!c && !Object.keys(days).length) return null;
  return { city: c && { name: c[0], lat: c[3], lon: c[4], tz: c[5] }, method: S.method, madhab: S.madhab, sunrise: S.wsun, ishaBy: S.wisha, days };
}
function widgetScript() {
  const setup = widgetSetup(); if (!parts || !setup) return '';
  return `const SETUP = ${JSON.stringify(setup)};\nconst adhan = (() => { const exports = {}, module = { exports };\n${parts[0]}\nreturn exports; })();\n${parts[1]}`;
}
function drawWidget() {
  if (APP) { const setup = widgetSetup(); if (setup) APP.save(JSON.stringify(setup)); return; }
  const text = widgetScript(); $('copyw').disabled = !text; $('wtext').value = text; say('', 'wmsg');
  $('wsum').textContent = !S.rows.length && !S.city ? 'Add a timetable or choose a city first.' : 'Your widget will use ' + (S.rows.length ? 'your mosque’s timetable' + (S.city ? `, then city times for ${label(S.city)} on days it doesn’t cover.` : '.') : `city times for ${label(S.city)}.`);
}
async function copyWidget() {
  try { await navigator.clipboard.writeText($('wtext').value); say('Copied. Now paste it into a new script in Scriptable.', 'wmsg'); }
  catch { $('wshow').open = true; $('wtext').focus(); $('wtext').select(); say('This browser didn’t allow copying. Copy the selected text below instead.', 'wmsg'); }
}

function changed() {
  save(); drawSky(); drawReview(); drawWidget(); $('method').value = S.method; $('madhab').value = S.madhab;
  const lead = S.lead ? `${S.lead} minutes` : '0 minutes'; document.querySelectorAll('.lead').forEach(e => e.textContent = lead);
  $('span').parentElement.hidden = S.rows.length > 0;
  const l = icsList(); $('sum').textContent = l.length ? `${l.length} alerts, from ${day(l[0].at)} to ${day(l[l.length - 1].at)}.` : 'No upcoming times yet. Add a timetable or choose a city.'; $('ics').disabled = !l.length;
}
$('method').append(...Object.entries(METHODS).map(([v, t]) => el('option', { value: v, textContent: t })));
$('which').append(...Object.keys(NAME).map(k => { const c = el('input', { type: 'checkbox', id: 'w-' + k, checked: S.which.includes(k) }); c.onchange = () => { S.which = Object.keys(NAME).filter(q => $('w-' + q).checked); changed(); }; return el('label', { className: 'tick' }, c, NAME[k]); }));
$('span').value = S.span; $('span').onchange = e => { S.span = +e.target.value; changed(); };
{ const ua = navigator.userAgent, ios = /iP(hone|ad|od)/.test(ua) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1; $(ios ? 's-ios' : /Android/.test(ua) ? 's-and' : 's-pc').open = true; }
$('at').value = S.at; $('lead').value = S.lead;
$('at').onchange = e => { S.at = e.target.value; changed(); }; $('lead').onchange = e => { S.lead = +e.target.value; changed(); };
$('method').onchange = e => { S.method = e.target.value; changed(); }; $('madhab').onchange = e => { S.madhab = e.target.value; changed(); };
$('pdf').onchange = e => { readFile(e.target.files[0]); e.target.value = ''; };
$('drop').ondragover = e => { e.preventDefault(); $('drop').classList.add('over'); }; $('drop').ondragleave = () => $('drop').classList.remove('over');
$('drop').ondrop = e => { e.preventDefault(); $('drop').classList.remove('over'); readFile(e.dataTransfer.files[0]); };
$('rm').onclick = () => { S.rows = []; S.file = ''; S.info = null; changed(); };
$('city').oninput = search; $('city').onfocus = e => e.target.select(); $('ics').onclick = saveIcs; $('copyw').onclick = copyWidget; $('addw').onclick = () => { if (!APP.add()) say('Touch and hold your Home Screen, tap Widgets, and choose Prayer times.', 'amsg'); };
for (const k of ['wsun', 'wisha']) { $(k).checked = S[k]; $(k).onchange = e => { S[k] = e.target.checked; changed(); }; }
if (S.city) $('city').value = label(S.city);
changed(); setInterval(drawSky, 3e4); 
// Load a newer version of the page if there is one: on opening, and on coming back to a tab left for a while.
async function update() {
  if (!VERSION || window.claude || APP) return;
  try {
    const r = await fetch('./', { cache: 'no-store' }), v = r.ok && (/<meta name="version" content="(\w+)"/.exec(await r.text()) || [])[1];
    if (!v || v === VERSION || sessionStorage.getItem('tried') === v) return;
    sessionStorage.setItem('tried', v); await fetch('./', { cache: 'reload' }); location.reload();
  } catch {}
}
let picking = false, left = Date.now();
$('pdf').addEventListener('click', () => { picking = true; }); for (const t of ['change', 'cancel']) $('pdf').addEventListener(t, () => { picking = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden) { left = Date.now(); return; } drawSky(); if (!picking && Date.now() - left > 5 * 6e4) update(); });
update();
if (!APP) Promise.all(['lib/adhan.js', 'widget.js'].map(f => fetch(f + Q).then(r => { if (!r.ok) throw r.status; return r.text(); }))).then(p => { parts = p; drawWidget(); }).catch(() => say('The widget didn’t load. Reload the page to try again.', 'wmsg'));
fetch('cities.json' + Q).then(r => r.json()).then(c => { cities = c; if (!S.city && !S.rows.length) { const g = c.find(x => x[5] === myTz); if (g) setCity(g, true); } if (document.activeElement === $('city')) search(); }).catch(() => { $('citymsg').textContent = 'The city list didn’t load. Reload the page to try again.'; });
}
