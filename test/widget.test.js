// Runs docs/widget.js against a small stand-in for Scriptable. With a path, also writes the pictures there as a web page.
const fs = require('fs'), vm = require('vm'), assert = require('assert'), docs = __dirname + '/../docs/';
const lib = fs.readFileSync(docs + 'lib/adhan.js', 'utf8'), src = fs.readFileSync(docs + 'widget.js', 'utf8');
const adhan = require(docs + 'lib/adhan.js'), css = c => !c ? 'inherit' : c.light ? `light-dark(${c.light},${c.dark})` : c.hex;
const node = (tag, extra) => Object.assign({ tag }, extra);
class Stack {
  constructor(v) { this.v = v; this.kids = []; }
  addText(s) { assert.strictEqual(typeof s, 'string'); assert(!/undefined|Invalid|NaN/.test(s), s); const t = node('t', { s }); this.kids.push(t); return t; }
  addDate(at) { assert(at instanceof Date_ && !isNaN(at)); const t = node('t', { s: '1 hr, 56 min', at, applyRelativeStyle() { t.rel = true; } }); this.kids.push(t); return t; }
  addImage(name) { const i = node('i', { name }); this.kids.push(i); return i; }
  addSpacer(n) { this.kids.push(node('s', { n })); }
  addStack() { const k = new Stack(false); this.kids.push(k); return k; }
  layoutVertically() { this.v = true; } centerAlignContent() { this.mid = true; } setPadding() {}
  html() { const z = (this.size && this.size.w ? `width:${this.size.w}px;flex:none;` : '') + (this.size && this.size.h ? `height:${this.size.h}px;` : '') + (this.backgroundColor && !this.root ? `background:${css(this.backgroundColor)};` : ''); return `<div style="display:flex;flex-direction:${this.v ? 'column' : 'row'};${z}${this.v ? 'align-items:stretch;' : 'align-items:center;'}${this.root ? 'height:100%' : ''}">` + this.kids.map(k => k instanceof Stack ? k.html() : k.tag === 'i' ? `<svg width="${k.imageSize.w}" height="${k.imageSize.h}" viewBox="0 0 18 16" fill="none" stroke="${css(k.tintColor)}" style="stroke:${css(k.tintColor)}" stroke-width="1.3"><path d="${{ sunrise: 'M1 13h16M5 13a4 4 0 0 1 8 0M9 3v4M2 8l2 1M16 8l-2 1', moon: 'M12 11A6 6 0 0 1 8 2a6 6 0 1 0 7 8z' }[k.name]}"/></svg>` : k.tag === 's' ? `<i style="${k.n == null ? 'flex:1 0 8px' : `flex:none;${this.v ? 'height' : 'width'}:${k.n}px`}"></i>` : `<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex-shrink:1;min-width:0;max-width:100%;color:${css(k.textColor)};font:${k.font.b ? 700 : 400} ${k.font.z}px/1.2 system-ui">${k.s}</span>`).join('') + '</div>'; }
  texts(color) { return this.kids.flatMap(k => k instanceof Stack ? k.texts(color) : k.tag === 'i' ? (color ? [] : ['*' + k.name]) : k.tag === 't' && (!color || k.textColor.light === color) ? [k.s] : []); }
}
let Date_;
async function run(setup, family, now) {
  class FakeDate extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return +now; } }
  Date_ = Date; let made = null;
  class Color { constructor(hex) { this.hex = hex; } static dynamic(a, b) { return { light: a.hex, dark: b.hex }; } }
  const ctx = { SFSymbol: { named: n => { assert(['sunrise', 'moon'].includes(n)); return { image: n, applyFont() {} }; } }, Date: FakeDate, Intl, Math, Color, Font: { systemFont: z => ({ z }), boldSystemFont: z => ({ z, b: 1 }) }, Size: class { constructor(w, h) { this.w = w; this.h = h; } }, ListWidget: class extends Stack { constructor() { super(true); this.root = true; } }, config: { widgetFamily: family, runsInApp: false }, Script: { setWidget: w => { made = w; }, complete() {} } };
  const text = `const SETUP = ${JSON.stringify(setup)};\nconst adhan = (() => { const exports = {}, module = { exports };\n${lib}\nreturn exports; })();\n${src}`;
  await vm.runInNewContext(`(async () => {${text}\n})()`, ctx); assert(made); return made;
}
(async () => {
  const day = { fajr: 393, fajr_j: 420, sunrise: 498, dhuhr: 732, dhuhr_j: 765, asr: 829, asr_j: 855, maghrib: 965, isha: 1040, isha_j: 1080 }, days = {};
  for (let d = 1; d <= 31; d++) days[20270100 + d] = day;
  const city = { name: 'Karachi', lat: 24.8608, lon: 67.0104, tz: 'Asia/Karachi' }, base = { city, method: 'Karachi', madhab: 'hanafi', sunrise: true, ishaBy: true, days: {} };
  const mosque = { ...base, days }, noon = new Date(2027, 0, 10, 13, 0), families = ['small', 'medium', 'large', 'accessoryRectangular', 'accessoryCircular', 'accessoryInline'], html = [];
  for (const [name, s] of [['mosque', mosque], ['city', base]]) for (const f of families) { const w = await run(s, f, noon); assert(w.refreshAfterDate > noon); html.push(`<div class="${f}">${w.html()}</div>`); if (process.argv[3]) console.log(name, f, w.texts().join(' | ')); }
  let t = (await run(mosque, 'small', noon)).texts(); assert.deepStrictEqual([t[0], t[1], t.at(-1)], ['Next: Asr', '1:49', 'Mosque timetable']);
  t = (await run(mosque, 'small', new Date(2027, 0, 10, 23, 0))).texts(); assert.deepStrictEqual(t.slice(0, 2), ['Next: Fajr', '6:33']);
  // Maghrib 16:05 to Fajr 06:33 is 14 h 28 min, so Isha is by 23:19.
  assert.strictEqual(t[3], 'Isha by 11:19'); const night = new Date(2027, 0, 10, 23, 0), row = (t, k) => t[t.indexOf(k) + 1];
  t = (await run(mosque, 'large', night)).texts(); assert(t.includes('Sunday, January 10') && row(t, 'Isha by') === '11:19');
  t = (await run(mosque, 'large', new Date(2027, 0, 10, 23, 30))).texts(); assert(t.includes('Sunday, January 10'));
  // Green is the prayer whose time it is now, and nothing between sunrise and Dhuhr.
  const green = async (s, h, m) => (await run(s, 'medium', new Date(2027, 0, 10, h, m))).texts('#0f6b4f');
  for (const [h, m, want] of [[13, 0, ['Dhuhr', '12:12']], [13, 49, ['Asr', '1:49']], [7, 0, ['Fajr', '6:33']], [9, 0, []], [12, 11, []], [23, 45, ['Isha', '5:20']], [3, 0, ['Isha', '5:20']]]) for (const s of [mosque, { ...mosque, sunrise: false, ishaBy: false }]) assert.deepStrictEqual(await green(s, h, m), want, h + ':' + m);
  // The medium size shows them as symbols, and only the ones that were asked for.
  for (const [a, b] of [[true, true], [true, false], [false, true], [false, false]]) { const w = await run({ ...mosque, sunrise: a, ishaBy: b }, 'medium', noon); t = w.texts(); html.push(`<div class="medium">${w.html()}</div>`); assert.strictEqual(t.includes('*sunrise') && t.includes('8:18'), a); assert.strictEqual(t.includes('*moon') && t.includes('11:19'), b); assert(!t.includes('Sunrise') && !t.includes('Isha by')); }
  assert.strictEqual((await run({ ...mosque, sunrise: false }, 'medium', new Date(2027, 0, 10, 7, 0))).refreshAfterDate.getHours(), 8);
  assert.strictEqual((await run(mosque, 'small', night)).refreshAfterDate.getMinutes(), 19);
  t = (await run(mosque, 'small', new Date(2027, 0, 10, 7, 0))).texts(); assert.strictEqual(t[3], 'Sunrise 8:18');
  t = (await run({ ...mosque, sunrise: false, ishaBy: false }, 'large', noon)).texts(); assert(!t.includes('Sunrise') && !t.includes('Isha by'));
  t = (await run({ ...mosque, sunrise: false, ishaBy: false }, 'small', night)).texts(); assert.strictEqual(t[3], 'Then Dhuhr 12:12');
  // The Lock Screen adds sunrise while Fajr is next, and the round one "Isha by" while Isha is next, if they are ticked.
  for (const [s, h, f, want] of [[mosque, 23, 'Circular', ['Fajr', '6:33', '*sunrise', '8:18']], [mosque, 3, 'Circular', ['Fajr', '6:33', '*sunrise', '8:18']], [mosque, 13, 'Circular', ['Asr', '1:49']], [mosque, 7, 'Circular', ['Sunrise', '8:18']], [{ ...mosque, sunrise: false }, 7, 'Circular', ['Dhuhr', '12:12']], [mosque, 9, 'Circular', ['Dhuhr', '12:12']], [mosque, 17, 'Circular', ['Isha', '5:20', '*moon', '11:19']], [{ ...mosque, ishaBy: false }, 17, 'Circular', ['Isha', '5:20']], [{ ...mosque, sunrise: false }, 23, 'Circular', ['Fajr', '6:33']], [mosque, 23, 'Rectangular', ['Fajr 6:33', '1 hr, 56 min', '*sunrise', '8:18', '*moon', '11:19']], [{ ...mosque, ishaBy: false }, 23, 'Rectangular', ['Fajr 6:33', '1 hr, 56 min', '*sunrise', '8:18']]]) {
    const w = await run(s, 'accessory' + f, new Date(2027, 0, 10, h)); assert.deepStrictEqual(w.texts(), want); html.push(`<div class="accessory${f}">${w.html()}</div>`);
  }
  { const w = await run({ ...mosque, days: Object.fromEntries(Object.entries(days).map(([k, v]) => [k, { ...v, sunrise: 608 }])) }, 'accessoryCircular', night); assert(w.texts().includes('10:08')); html.push(`<div class="accessoryCircular">${w.html()}</div>`); }
  const late = { ...mosque, days: Object.fromEntries(Object.entries(days).map(([k, v]) => [k, { ...v, maghrib: 1200, isha: 1290, fajr: 300 }])) };
  t = (await run(late, 'large', new Date(2027, 0, 11, 0, 10))).texts(); assert(t.includes('Sunday, January 10') && row(t, 'Isha by') === '12:30');
  t = (await run(mosque, 'large', noon)).texts(); assert(t.includes('Jama’ah') && t.includes('2:15'));
  t = (await run(mosque, 'small', new Date(2027, 1, 2, 13))).texts(); assert.strictEqual(t.at(-1), 'Karachi (timetable ended)');
  t = (await run({ ...mosque, city: null }, 'small', new Date(2027, 2, 2))).texts(); assert.strictEqual(t[0], 'Prayer times');
  const at = new Date(2027, 0, 10), p = adhan.CalculationMethod.Karachi(); p.madhab = 'hanafi'; p.highLatitudeRule = 'middleofthenight';
  const x = new adhan.PrayerTimes(new adhan.Coordinates(24.8608, 67.0104), at, p), asr = x.asr.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Karachi' }).replace(/\s*[ap]\.?m\.?/i, '');
  t = (await run(base, 'large', new Date(+x.dhuhr + 6e4))).texts(); assert(t.includes(asr) && t[0] === 'Next: Asr');
  if (process.argv[2]) fs.writeFileSync(process.argv[2], `<style>:root{color-scheme:light}body{background:#8aa;display:flex;flex-wrap:wrap;gap:12px}body>div{box-sizing:border-box;padding:16px;border-radius:22px;background:light-dark(#fff,#15181c);overflow:hidden}.small{width:158px;height:158px}.medium{width:338px;height:158px}.large{width:338px;height:354px}[class^=acc]{color:#fff;background:#25355a!important;padding:0!important;width:160px;height:72px}.accessoryCircular{width:58px!important;height:58px!important;border-radius:50%!important;display:grid;align-content:center}</style>` + html.join(''));
  console.log('widget ok');
})().catch(e => { console.error(e); process.exitCode = 1; });
