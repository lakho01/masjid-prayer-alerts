// The iPhone widget, for the free Scriptable app. The page puts two lines in front of this file when it is copied:
// SETUP (city, method, Asr rule and the mosque's days) and the Adhan library. Nothing is sent anywhere.
const NAME = { fajr: 'Fajr', sunrise: 'Sunrise', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' };
const FIVE = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const pair = (light, dark) => Color.dynamic(new Color(light), new Color(dark));
const GROUND = pair('#ffffff', '#15181c'), INK = pair('#111827', '#efefef'), SOFT = pair('#5b6270', '#a9adb3'), GREEN = pair('#0f6b4f', '#63cba3');
const dayOn = n => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); };

// One day: the mosque's times if its timetable has the day, otherwise the city's.
function dayTimes(d) {
  const row = SETUP.days[d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()], t = {};
  if (row) { for (const k in row) t[k] = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, row[k]); return { d, t, mosque: true }; }
  if (!SETUP.city) return null;
  const at = new adhan.Coordinates(SETUP.city.lat, SETUP.city.lon), p = adhan.CalculationMethod[SETUP.method]();
  p.madhab = SETUP.madhab; p.highLatitudeRule = adhan.HighLatitudeRule.recommended(at); p.polarCircleResolution = adhan.PolarCircleResolution.AqrabYaum;
  const x = new adhan.PrayerTimes(at, d, p);
  for (const k in NAME) if (!isNaN(x[k])) t[k] = x[k];
  return { d, t, tz: SETUP.city.tz };
}
const timeOf = (x, k) => x.t[k] || x.t[k + '_j'];
const fmt = (t, tz) => t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: tz }).replace(/\s*[ap]\.?m\.?/i, '');
function upcoming() {
  const now = new Date(), out = [];
  for (let i = -1; i < 3; i++) { const x = dayTimes(dayOn(i)); if (x) for (const k of FIVE) { const at = timeOf(x, k); if (at && at > now) out.push({ k, at, x }); } }
  return out.sort((a, b) => a.at - b.at);
}
const source = x => x.mosque ? 'Mosque timetable' : SETUP.city.name + (Object.keys(SETUP.days).length ? ' (timetable ended)' : '');

function put(box, text, size, color, bold) {
  const t = box.addText(text); t.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size); if (color) t.textColor = color; t.lineLimit = 1; t.minimumScaleFactor = 0.7; return t;
}
function countdown(box, at, size, color) {
  const d = box.addDate(at); d.applyRelativeStyle(); d.font = Font.systemFont(size); if (color) d.textColor = color; d.lineLimit = 1; d.minimumScaleFactor = 0.7;
}
function hero(box, next) {
  put(box, NAME[next.k] + ' prayer', 14, SOFT);
  put(box, fmt(next.at, next.x.tz), 34, INK, true);
  countdown(box, next.at, 14, SOFT);
}
// The day of the next prayer. A time that has passed is grey, the next one is green and bold.
function table(box, next, size, gap, large) {
  const x = next.x, jamaah = large && FIVE.some(k => x.t[k] && x.t[k + '_j']), W = large ? 64 : 48;
  const cell = (row, text, color, bold) => { const c = row.addStack(); c.size = new Size(W, 0); c.addSpacer(); put(c, text, size, color, bold); };
  const line = (name, a, b, color, bold) => { const row = box.addStack(); row.centerAlignContent(); put(row, name, size, color, bold); row.addSpacer(); cell(row, a, color, bold); if (jamaah) cell(row, b, color, bold); };
  if (jamaah) { line(' ', 'Begins', 'Jama’ah', SOFT); box.addSpacer(gap); }
  (large ? Object.keys(NAME) : FIVE).forEach((k, i) => {
    const at = timeOf(x, k), j = x.t[k] && x.t[k + '_j'], isNext = k === next.k;
    if (i) box.addSpacer(gap);
    line(NAME[k], at ? fmt(at, x.tz) : '–', j ? fmt(j, x.tz) : '', isNext ? GREEN : k === 'sunrise' || at && at <= new Date() ? SOFT : INK, isNext);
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
  // iOS decides when it really redraws. This asks for it just after the next prayer begins.
  w.refreshAfterDate = new Date(+next.at + 3e4);
  const now = `${NAME[next.k]} ${fmt(next.at, next.x.tz)}`;
  if (family === 'accessoryInline') { put(w, now, 14); return w; }
  if (family === 'accessoryCircular') { w.addAccessoryWidgetBackground = true; for (const [s, z, b] of [[NAME[next.k], 12], [fmt(next.at, next.x.tz), 16, true]]) { const r = w.addStack(); r.addSpacer(); put(r, s, z, null, b); r.addSpacer(); } return w; }
  if (family === 'accessoryRectangular') { put(w, now, 16, null, true); countdown(w, next.at, 13); if (after) put(w, `Then ${NAME[after.k]} ${fmt(after.at, after.x.tz)}`, 13); return w; }
  w.setPadding(16, 16, 16, 16);
  if (family === 'small') {
    hero(w, next); w.addSpacer();
    if (after) { put(w, `Then ${NAME[after.k]} ${fmt(after.at, after.x.tz)}`, 13, INK); w.addSpacer(3); }
    put(w, source(next.x), 12, SOFT); return w;
  }
  if (family === 'medium') {
    const row = w.addStack(), a = row.addStack(); a.layoutVertically(); hero(a, next); a.addSpacer(10); put(a, source(next.x), 12, SOFT); row.addSpacer();
    const b = row.addStack(); b.layoutVertically(); b.size = new Size(140, 0); table(b, next, 14, 7, false); return w;
  }
  hero(w, next); w.addSpacer();
  put(w, next.x.d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }), 14, INK, true); w.addSpacer(2); put(w, source(next.x), 12, SOFT); w.addSpacer(8);
  table(w, next, 15, 7, true);
  return w;
}

const family = config.widgetFamily || 'medium', widget = build(family);
if (config.runsInApp) await widget.presentMedium(); else Script.setWidget(widget);
Script.complete();
