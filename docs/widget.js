// The iPhone widget, for the free Scriptable app. The page puts two lines in front of this file when it is copied:
// SETUP (city, method, Asr rule, extra rows and the mosque's days) and the Adhan library. Nothing is sent anywhere.
const ROWS = ['fajr', ...(SETUP.sunrise ? ['sunrise'] : []), 'dhuhr', 'asr', 'maghrib', 'isha', ...(SETUP.ishaBy ? ['ishaBy'] : [])];
const NAME = { fajr: 'Fajr', sunrise: 'Sunrise', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha', ishaBy: 'Isha by' };
const FIVE = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const pair = (light, dark) => Color.dynamic(new Color(light), new Color(dark));
const GROUND = pair('#ffffff', '#15181c'), INK = pair('#111827', '#efefef'), SOFT = pair('#5b6270', '#a9adb3'), GREEN = pair('#0f6b4f', '#63cba3'), LINE = pair('#d5d8de', '#474b52');
const dayOn = n => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); };

// One day: the mosque's times if its timetable has the day, otherwise the city's.
function dayTimes(d) {
  const row = SETUP.days[d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()], t = {};
  if (row) { for (const k in row) t[k] = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, row[k]); return { d, t, mosque: true }; }
  if (!SETUP.city) return null;
  const at = new adhan.Coordinates(SETUP.city.lat, SETUP.city.lon), p = adhan.CalculationMethod[SETUP.method]();
  p.madhab = SETUP.madhab; p.highLatitudeRule = adhan.HighLatitudeRule.recommended(at); p.polarCircleResolution = adhan.PolarCircleResolution.AqrabYaum;
  const x = new adhan.PrayerTimes(at, d, p);
  for (const k in NAME) if (x[k] && !isNaN(x[k])) t[k] = x[k];
  return { d, t, tz: SETUP.city.tz };
}
const timeOf = (x, k) => x.t[k] || x.t[k + '_j'];
const fmt = (t, tz) => t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: tz }).replace(/\s*[ap]\.?m\.?/i, '');
function upcoming() {
  const now = new Date(), out = [];
  for (let i = -1; i < 3; i++) { const x = dayTimes(dayOn(i)); if (x) for (const k of FIVE) { const at = timeOf(x, k); if (at && at > now) out.push({ k, at, x }); } }
  return out.sort((a, b) => a.at - b.at);
}
// Halfway between Maghrib and the next day's Fajr, to the minute.
function addIshaBy(x) {
  const next = dayTimes(new Date(x.d.getFullYear(), x.d.getMonth(), x.d.getDate() + 1)), a = timeOf(x, 'maghrib'), b = next && timeOf(next, 'fajr');
  if (a && b) x.t.ishaBy = new Date(Math.floor((+a + +b) / 12e4) * 6e4);
}
// The prayer whose time it is now. Fajr ends at sunrise, so from then until Dhuhr there is none.
function current() {
  const now = new Date(), begun = [-1, 0].map(i => dayTimes(dayOn(i))).filter(Boolean).flatMap(x => FIVE.map(k => ({ k, at: timeOf(x, k), x }))).filter(p => p.at && p.at <= now).sort((a, b) => a.at - b.at), p = begun.pop();
  return p && !(p.k === 'fajr' && p.x.t.sunrise <= now) ? p : null;
}
// What is running out now, if its row was asked for: Fajr until sunrise, or Isha until halfway through the night.
function ending() {
  const now = new Date();
  for (const i of [-1, 0]) {
    const x = dayTimes(dayOn(i)); if (!x) continue; addIshaBy(x);
    for (const [k, from] of [['sunrise', 'fajr'], ['ishaBy', 'isha']]) if (ROWS.includes(k) && x.t[k] > now && timeOf(x, from) <= now) return { k, at: x.t[k], x };
  }
  return null;
}
const source = x => x.mosque ? 'Mosque timetable' : SETUP.city.name + (Object.keys(SETUP.days).length ? ' (timetable ended)' : '');

function put(box, text, size, color, bold) {
  const t = box.addText(text); t.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size); if (color) t.textColor = color; t.lineLimit = 1; t.minimumScaleFactor = 0.7; return t;
}
function countdown(box, at, size, color) {
  const d = box.addDate(at); d.applyRelativeStyle(); d.font = Font.systemFont(size); if (color) d.textColor = color; d.lineLimit = 1; d.minimumScaleFactor = 0.7;
}
function rule(box, height) { const l = box.addStack(); l.size = new Size(1, height); l.backgroundColor = LINE; }
// Sunrise and "Isha by" as a symbol over its time, side by side. Only the ones that were asked for.
function marks(box, x) {
  addIshaBy(x);
  const list = [['sunrise', 'sunrise', SETUP.sunrise], ['ishaBy', 'moon', SETUP.ishaBy]].filter(([k, , on]) => on && x.t[k]); if (!list.length) return false;
  const row = box.addStack(); row.centerAlignContent();
  list.forEach(([k, name], i) => {
    if (i) { row.addSpacer(12); rule(row, 26); row.addSpacer(12); }
    // Scriptable lines a vertical stack up on the left, so half the difference in width goes before the symbol.
    // No flexible spacers here: iOS keeps room for each one, which cut "23:54" short.
    const c = row.addStack(), text = fmt(x.t[k], x.tz); c.layoutVertically();
    const wide = [...text].reduce((n, ch) => n + (ch === '1' ? 6 : /\d/.test(ch) ? 8 : 3.6), 0), top = c.addStack(); top.addSpacer(Math.max(0, (wide - 18) / 2));
    const symbol = SFSymbol.named(name); symbol.applyFont(Font.systemFont(14)); const img = top.addImage(symbol.image); img.imageSize = new Size(18, 16); img.tintColor = INK;
    put(c, text, 13, INK).minimumScaleFactor = 1;
  });
  return true;
}
function hero(box, next, size = 34) {
  put(box, 'Next: ' + NAME[next.k], 14, SOFT);
  put(box, fmt(next.at, next.x.tz), size, INK, true);
  countdown(box, next.at, 14, SOFT);
}
// One day. The prayer whose time it is now is green and bold, and times before it are grey.
function table(box, x, active, size, gap, large) {
  const jamaah = large && FIVE.some(k => x.t[k] && x.t[k + '_j']), W = large ? 72 : 56;
  const cell = (row, text, color, bold) => { const c = row.addStack(); c.size = new Size(W, 0); c.addSpacer(); put(c, text, size, color, bold); };
  const line = (name, a, b, color, bold) => { const row = box.addStack(); row.centerAlignContent(); put(row, name, size, color, bold); row.addSpacer(); cell(row, a, color, bold); if (jamaah) cell(row, b, color, bold); };
  if (jamaah) { line(' ', 'Begins', 'Jama’ah', SOFT); box.addSpacer(gap); }
  if (SETUP.ishaBy) addIshaBy(x);
  (large ? ROWS : FIVE).forEach((k, i) => {
    const at = timeOf(x, k), j = x.t[k] && x.t[k + '_j'], on = !!active && k === active.k;
    if (i) box.addSpacer(gap);
    line(NAME[k], at ? fmt(at, x.tz) : '–', j ? fmt(j, x.tz) : '', on ? GREEN : at && at <= new Date() ? SOFT : INK, on);
  });
}

function build(family) {
  const w = new ListWidget(), [next, after] = upcoming(), lock = family.startsWith('accessory');
  if (!lock) w.backgroundColor = GROUND;
  if (!next) {
    put(w, 'Prayer times', lock ? 13 : 17, lock ? null : INK, true);
    const t = put(w, 'Your timetable has ended. Add the new one on the web page.', 12, lock ? null : SOFT); t.lineLimit = 4;
    w.refreshAfterDate = new Date(Date.now() + 36e5); return w;
  }
  const end = ending(), then = end || after, active = current(), x = (active || next).x;   // tonight's rows stay until Fajr, while it is Isha time
  // iOS decides when it really redraws. This asks for it just after the next change.
  const rise = active && active.k === 'fajr' && x.t.sunrise;
  w.refreshAfterDate = new Date(Math.min(next.at, end ? end.at : next.at, rise || next.at) + 3e4);
  const line = then && `${end ? '' : 'Then '}${NAME[then.k]} ${fmt(then.at, then.x.tz)}`;
  const now = `${NAME[next.k]} ${fmt(next.at, next.x.tz)}`;
  if (family === 'accessoryInline') { put(w, now, 14); return w; }
  // At night, with Fajr next, the Lock Screen also shows when the sun rises, for setting an alarm.
  const dawn = SETUP.sunrise && next.k === 'fajr' && next.x.t.sunrise;
  const sign = (row, name, at, x, size) => {   // about as tall as the digits, so both stand on one line. White, because the Lock Screen draws dark symbols faintly
    const symbol = SFSymbol.named(name); symbol.applyFont(Font.systemFont(size)); const img = row.addImage(symbol.image); img.imageSize = new Size(size * 1.15, size * 0.87); img.tintColor = new Color('#ffffff');
    row.addSpacer(3); put(row, fmt(at, x.tz), size);
  };
  if (family === 'accessoryCircular') {
    // Under Fajr, when the sun rises. Under Isha, the time to pray it by. From Fajr until sunrise, sunrise alone.
    w.addAccessoryWidgetBackground = true; if (SETUP.ishaBy && next.k === 'isha') addIshaBy(next.x);
    const top = end && end.k === 'sunrise' ? end : next, until = dawn || (SETUP.ishaBy && next.k === 'isha' && next.x.t.ishaBy);
    const middle = fill => { const r = w.addStack(); r.centerAlignContent(); r.addSpacer(); fill(r); r.addSpacer(); };
    middle(r => put(r, NAME[top.k], 11)); middle(r => put(r, fmt(top.at, top.x.tz), until ? 14 : 15, null, true));
    if (until) { w.addSpacer(1); middle(r => sign(r, dawn ? 'sunrise' : 'moon', until, next.x, 7.5)); }
    return w;
  }
  if (family === 'accessoryRectangular') {
    put(w, now, 16, null, true); countdown(w, next.at, 13);
    if (dawn) { const r = w.addStack(); r.centerAlignContent(); sign(r, 'sunrise', dawn, next.x, 13); if (end && end.k === 'ishaBy') { r.addSpacer(12); sign(r, 'moon', end.at, end.x, 13); } }
    else if (line) put(w, line, 13);
    return w;
  }
  w.setPadding(16, 16, 16, 16);
  if (family === 'small') {
    hero(w, next); w.addSpacer();
    if (line) { put(w, line, 13, INK); w.addSpacer(3); }
    put(w, source(next.x), 12, SOFT); return w;
  }
  if (family === 'medium') {
    w.setPadding(12, 16, 12, 16);
    const extra = SETUP.sunrise || SETUP.ishaBy, row = w.addStack(), a = row.addStack(); row.centerAlignContent(); a.layoutVertically();
    hero(a, next, extra ? 30 : 34); a.addSpacer(extra ? 4 : 10);
    if (extra && marks(a, x)) a.addSpacer(4);
    put(a, source(next.x), 12, SOFT); row.addSpacer(); rule(row, 110); row.addSpacer(16);
    const b = row.addStack(); b.layoutVertically(); b.size = new Size(140, 0); table(b, x, active, 14, 7, false); return w;
  }
  hero(w, next); w.addSpacer();
  put(w, x.d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }), 14, INK, true); w.addSpacer(2); put(w, source(x), 12, SOFT); w.addSpacer(8);
  table(w, x, active, 15, ROWS.length > 6 ? 4 : 7, true);
  return w;
}

const family = config.widgetFamily || 'medium', widget = build(family);
if (config.runsInApp) await widget.presentMedium(); else Script.setWidget(widget);
Script.complete();
