// Reads a mosque timetable out of positioned PDF text. No DOM, so it can be tested in Node.
(function (root) {
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const FULL = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const TIME = /^(\d{1,2})[:.](\d{2})(am|pm|a|p)?$/i;
  const DITTO = /^(["”“″〃]+|'{1,2}|’{1,2}|,,|do|-+|–|—)$/i;
  const KINDS = ['fajr', 'fajr_j', 'sunrise', 'dhuhr', 'dhuhr_j', 'asr', 'asr_j', 'maghrib', 'maghrib_j', 'isha', 'isha_j'];
  const HEAD = [
    ['skip', /^(ishraq|zawal|zawwal|imsak|sehri|suhoor|suhur|tahajjud|midnight|jumu|jummah|chasht|duha)/],
    ['fajr', /^(fajr|fajar|fjr|subh)/], ['sunrise', /^(sunrise|shur[ou]*q|shor[ou]*q|sunris)/],
    ['dhuhr', /^(dhuhr|dhuh|zuhr|zuhur|zohr|zohar|duhr|thuhr|zhuhr)/], ['asr', /^(asr|asar)/],
    ['maghrib', /^(maghrib|magrib|maghreb|sunset|iftar)/], ['isha', /^(isha|esha|ishaa)/]];
  const JAM = /^(jama|jamma|iqa|ikam|congreg)/, BEG = /^(begin|start|adhan|azan|athan|adan)/;
  const clean = s => s.toLowerCase().replace(/[^a-z]/g, '');
  const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
  const monthOf = s => { const w = clean(s); let i = FULL.indexOf(w); if (i < 0) i = w === 'sept' ? 8 : MONTHS.indexOf(w); return i; };

  // Words with a centre position. PDFs often cut one time into several pieces, so touching pieces are joined first.
  function words(items) {
    const it = items.filter(i => i.s.trim()).sort((a, b) => a.y - b.y || a.x - b.x), lines = [];
    for (const i of it) {
      const l = lines.find(l => Math.abs(l.y - i.y) < Math.min(l.h, i.h) * 0.35);
      if (l) l.items.push(i); else lines.push({ y: i.y, h: i.h, items: [i] });
    }
    const out = [];
    for (const l of lines) {
      l.items.sort((a, b) => a.x - b.x);
      const joined = [];
      for (const i of l.items) {
        const p = joined[joined.length - 1];
        const cut = p && /[\d:.]$/.test(p.s) && /^[\d:.]/.test(i.s) && !TIME.test(p.s.trim().split(/\s+/).pop());
        if (p && i.x - (p.x + p.w) < i.h * (cut ? 0.12 : 0.03) && i.x - (p.x + p.w) > -i.h * 0.5 && (cut || /[a-z]$/i.test(p.s) && /^[a-z']/i.test(i.s))) { p.s += i.s; p.w = i.x + i.w - p.x; }
        else joined.push({ ...i });
      }
      for (const i of joined) {
        const re = /\S+/g; let m;
        while ((m = re.exec(i.s))) {
          const x = i.x + i.w * m.index / i.s.length, w = i.w * m[0].length / i.s.length, p = out[out.length - 1];
          if (/^[ap]\.?m\.?$/i.test(m[0]) && p && /^\d{1,2}[:.]\d{2}$/.test(p.s) && p.y === l.y) { p.s += m[0].replace(/\./g, ''); p.w = x + w - p.x; p.c = p.x + p.w / 2; continue; }
          out.push({ s: m[0], x, w, c: x + w / 2, y: l.y, h: i.h });
        }
      }
    }
    return out;
  }
  const isTime = s => { const m = TIME.exec(s); return !!m && +m[1] < 25 && +m[2] < 60; };

  function cluster(tokens, gap) {
    const s = tokens.slice().sort((a, b) => a.c - b.c), cols = [];
    for (const t of s) { const l = cols[cols.length - 1]; if (l && t.c - l.last < gap) { l.t.push(t); l.last = t.c; } else cols.push({ t: [t], last: t.c }); }
    for (const c of cols) c.c = median(c.t.map(t => t.c));
    return cols;
  }

  function parsePage(items, hint) {
    const ws = words(items), byY = [];
    for (const w of ws) { const r = byY.find(r => Math.abs(r.y - w.y) < 0.5 * Math.min(r.h, w.h)); if (r) r.w.push(w); else byY.push({ y: w.y, h: w.h, w: [w] }); }
    byY.sort((a, b) => a.y - b.y);
    const num = s => { const m = /^(\d{1,2})(st|nd|rd|th)?[.,]?$/i.exec(s); return m && +m[1] >= 1 && +m[1] <= 31 ? +m[1] : 0; };
    const dmy = s => { const m = /^(\d{1,2})[\/.-](\d{1,2}|[a-z]{3,9})(?:[\/.-](\d{2,4}))?$/i.exec(s); return m && !isTime(s) ? m : null; };
    let rows = byY.filter(r => r.w.filter(w => isTime(w.s)).length >= 4 && r.w.some(w => num(w.s) || dmy(w.s)));
    if (rows.length < 3) return [];
    const pitch = median(rows.slice(1).map((r, i) => r.y - rows[i].y));
    // Merged cells sit between lines: hand their times to the closest day.
    for (const r of byY) if (!rows.includes(r) && r.w.some(w => isTime(w.s)) && r.y > rows[0].y - pitch * 0.6 && r.y < rows[rows.length - 1].y + pitch * 0.6) {
      const n = rows.reduce((a, b) => Math.abs(b.y - r.y) < Math.abs(a.y - r.y) ? b : a);
      n.w.push(...r.w.filter(w => isTime(w.s)));
    }
    const tt = rows.flatMap(r => r.w.filter(w => isTime(w.s)));
    const tcols = cluster(tt, median(tt.map(t => t.w)) * 0.5).filter(c => c.t.length >= 1);
    // Columns that count upwards are the possible day numbers (the Gregorian date and the Hijri date both do).
    const ints = [];
    rows.forEach((r, ri) => r.w.forEach(w => {
      if (num(w.s)) ints.push({ c: w.c, v: num(w.s), ri, w: w.w, k: 0 });
      const m = dmy(w.s);
      if (m) { const mo = monthOf(m[2]), y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : 0;
        if (mo >= 0) ints.push({ c: w.c, v: +m[1], ri, k: 1, mo, y });
        else { ints.push({ c: w.c, v: +m[1], ri, k: 1, mo: +m[2] - 1, y }); ints.push({ c: w.c, v: +m[2], ri, k: 2, mo: +m[1] - 1, y }); } }
    }));
    const cands = [];
    for (const k of [0, 1, 2]) for (const c of cluster(ints.filter(i => i.k === k), rows[0].h * 1.1)) {
      const v = []; for (const t of c.t) v[t.ri] = t;
      let up = 0, n = 0, prev = null;
      for (let i = 0; i < rows.length; i++) if (v[i]) { if (prev) { n++; if (v[i].v === prev.v + 1 || v[i].v === 1) up++; } prev = v[i]; }
      if (n >= 2 && up / n > 0.8) cands.push({ c: c.c, v });
    }
    if (!cands.length) return [];
    cands.sort((a, b) => a.c - b.c);
    // Two months side by side: a second day column with a full set of times to its right.
    let groups = [];
    for (const c of cands) {
      const g = groups[groups.length - 1];
      const between = g ? tcols.filter(t => t.c > g[g.length - 1].c && t.c < c.c).length : 0, right = tcols.filter(t => t.c > c.c).length;
      if (g && !(between >= 4 && right >= 4)) g.push(c); else groups.push([c]);
    }
    const above = ws.filter(w => w.y < rows[0].y - rows[0].h * 0.4), notRow = ws.filter(w => !rows.some(r => r.w.includes(w)));
    const heads = above.filter(w => w.y > rows[0].y - Math.max(pitch * 9, rows[0].h * 12)).map(w => ({ ...w, k: clean(w.s) }));
    const prayers = heads.flatMap(w => { const h = HEAD.find(h => h[1].test(w.k)); return h ? [{ c: w.c, p: h[0], y: w.y }] : []; });
    // Every line of a repeated heading helps, but keep only lines naming several prayers.
    const good = prayers.filter(p => new Set(prayers.filter(q => Math.abs(q.y - p.y) < pitch * 2.5).map(q => q.p)).size >= 4);
    const subs = heads.filter(w => JAM.test(w.k) || BEG.test(w.k)).map(w => ({ c: w.c, j: JAM.test(w.k) }));
    const text = notRow.map(w => w.s).concat(hint.split(/[^a-zA-Z0-9]+/));
    const years = [...new Set(text.map(s => +(/(?:^|\D)(20[2-9]\d)(?:\D|$)/.exec(s) || [])[1]).filter(Boolean))];
    const now = new Date();
    return groups.map((g, gi) => {
      const from = gi ? g[0].c : -Infinity, to = groups[gi + 1] ? groups[gi + 1][0].c : Infinity, mine = c => c >= from - pitch * 2 && c < to - pitch * 2;
      const cols = tcols.filter(t => groups.length === 1 || t.c > from && t.c < to);
      // Month: titles over this block first, then anywhere on the page, then the file name.
      const near = w => groups.length === 1 || mine(w.c);
      const inRow = rows.flatMap(r => r.w.filter(w => near(w) && monthOf(w.s) >= 0).map(w => monthOf(w.s))).slice(0, 1);
      const title = above.filter(near).map(w => monthOf(w.s)).filter(m => m >= 0);
      const rest = notRow.map(w => monthOf(w.s)).concat(hint.split(/[^a-zA-Z]+/).map(monthOf)).filter(m => m >= 0);
      const months = [...new Set([...inRow, ...title, ...rest])];
      const wd = rows.map(r => { const w = r.w.find(w => (groups.length === 1 || w.c > from - pitch * 4 && w.c < to - pitch * 2) && DAYS.some(d => clean(w.s).startsWith(d)) && clean(w.s).length <= 9); return w ? DAYS.findIndex(d => clean(w.s).startsWith(d)) : -1; });
      let best = null;
      for (const cd of g) {
        const first = cd.v.find(Boolean), own = first.mo >= 0 && first.mo < 12 ? [first.mo] : null;
        const ms = own || (months.length ? months : [now.getMonth()]), ys = first.y ? [first.y] : years.length ? years : [now.getFullYear(), now.getFullYear() + 1];
        ms.forEach((m0, mi) => ys.forEach((y0, yi) => {
          let m = m0, y = y0, prev = 0, roll = 0, hit = 0, seen = 0, bad = 0;
          const dates = rows.map((r, i) => { const t = cd.v[i]; if (!t) return null; if (t.v < prev) { roll += prev === new Date(y, m + 1, 0).getDate() ? 1 : -1; m++; if (m > 11) { m = 0; y++; } } prev = t.v;
            const d = new Date(y, m, t.v); if (d.getMonth() !== m) bad++; if (wd[i] >= 0) { seen++; if (d.getDay() === wd[i]) hit++; } return [y, m, t.v]; });
          const score = (seen ? hit / seen * 10 : 0) - bad * 3 + (first.v === 1 ? (!roll && rows.length === new Date(y0, m0 + 1, 0).getDate() ? 4 : 1) : 0) + roll * 3 - mi * 0.3 - yi * 0.1 - g.indexOf(cd) * 0.05;
          if (!best || score > best.score) best = { score, dates, hit, seen, sure: !!(own || months.length) && !!(first.y || years.length) };
        }));
      }
      let kinds = cols.map(c => {
        const hs = good.filter(h => groups.length === 1 || mine(h.c)); if (!hs.length) return null;
        const h = hs.reduce((a, b) => Math.abs(b.c - c.c) < Math.abs(a.c - c.c) ? b : a);
        const s = subs.length ? subs.reduce((a, b) => Math.abs(b.c - c.c) < Math.abs(a.c - c.c) ? b : a) : null;
        return { p: h.p, j: s && Math.abs(s.c - c.c) < c.t[0].w * 0.75 ? s.j : null };
      });
      const names = new Array(cols.length).fill('');
      let ok = !kinds.includes(null);
      if (ok) for (const p of ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha']) {
        const ix = kinds.map((k, i) => k.p === p ? i : -1).filter(i => i >= 0);
        if (p === 'sunrise') { if (ix.length) names[ix[0]] = 'sunrise'; continue; }
        if (!ix.length) { ok = false; break; }
        const b = ix.filter(i => kinds[i].j === false), j = ix.filter(i => kinds[i].j === true);
        if (b.length && j.length) { names[b[0]] = p; names[j[0]] = p + '_j'; }
        else if (ix.length === 1) names[ix[0]] = kinds[ix[0]].j === true ? p + '_j' : p;
        else { names[ix[0]] = p; names[ix[ix.length - 1]] = p + '_j'; }
      }
      const T = { 5: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'], 6: ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'], 10: KINDS.filter(k => k !== 'maghrib_j'), 11: KINDS };
      const guessed = !ok;
      if (!ok) { names.fill(''); (T[cols.length] || []).forEach((k, i) => names[i] = k); }
      let n = 0; const keys = names.map(k => k || 'x' + ++n);
      const w = median(tt.map(t => t.w)), out = [];
      let filled = 0; const last = {};
      rows.forEach((r, i) => {
        if (!best.dates[i]) return;
        const cells = {}, auto = {};
        cols.forEach((c, ci) => {
          const at = r.w.filter(t => Math.abs(t.c - c.c) < w * 0.75), t = at.find(t => isTime(t.s)), k = keys[ci];
          if (t) { cells[k] = last[k] = t.s.replace('.', ':'); }
          else if ((k.endsWith('_j') || at.some(t => DITTO.test(t.s))) && last[k]) { cells[k] = last[k]; auto[k] = 1; filled++; }
        });
        out.push({ y: best.dates[i][0], m: best.dates[i][1], d: best.dates[i][2], cells, auto });
      });
      for (const k of keys) if (k.endsWith('_j')) { const f = out.findIndex(r => r.cells[k]); for (let i = 0; i < f; i++) { out[i].cells[k] = out[f].cells[k]; out[i].auto[k] = 1; filled++; } }
      return { rows: out, keys, filled, guessed, sure: best.sure, dayMismatch: best.seen - best.hit };
    });
  }

  // "4:05" under Maghrib means 16:05. Returns minutes after midnight; past-midnight Isha is above 1440.
  function minutes(kind, s) {
    const m = TIME.exec(String(s || '').trim().replace(/\s+/g, '')); if (!m) return null;
    let h = +m[1]; const mi = +m[2], ap = (m[3] || '')[0], p = kind.split('_')[0]; if (h > 24 || mi > 59) return null;
    if (ap) h = h % 12 + (/p/i.test(ap) ? 12 : 0);
    else if (h < 13) { if (p === 'fajr' || p === 'sunrise') h %= 12; else if (p === 'dhuhr') { if (h < 10) h += 12; } else if (p === 'isha') { if (h > 2 && h < 12) h += 12; else if (h === 12) h = 0; } else if (h < 12) h += 12; }
    h %= 24; if (p === 'isha' && h < 3) h += 24;
    return h * 60 + mi;
  }

  function check(rows) {
    const flags = {}, seq = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
    rows.forEach((r, i) => {
      const f = {}, v = {}; for (const k of KINDS) if (r.cells[k] != null) { v[k] = minutes(k, r.cells[k]); if (v[k] == null) f[k] = 'Not a time'; }
      let p = -1; for (const k of seq) if (v[k] != null) { if (v[k] <= p) f[k] = 'Out of order'; p = Math.max(p, v[k]); }
      for (const k of seq) { const j = k + '_j'; if (v[j] != null && v[k] != null && v[j] < v[k]) f[j] = 'Before the prayer starts'; }
      const q = rows[i - 1]; if (q) for (const k of seq) { const b = q.cells[k] != null ? minutes(k, q.cells[k]) : null; if (v[k] != null && b != null) { const d = Math.abs(v[k] - b); if (d > 8 && Math.abs(d - 60) > 8) f[k] = f[k] || 'Big jump from the day before'; } }
      if (Object.keys(f).length) flags[i] = f;
    });
    return flags;
  }

  function parse(pages, filename) {
    const blocks = pages.flatMap(p => parsePage(p, filename || '')), seen = new Map();
    for (const b of blocks) for (const r of b.rows) seen.set(r.y * 10000 + r.m * 100 + r.d, r);
    const rows = [...seen.keys()].sort((a, b) => a - b).map(k => seen.get(k));
    return { rows, filled: blocks.reduce((a, b) => a + b.filled, 0), guessed: blocks.some(b => b.guessed), sure: blocks.every(b => b.sure), dayMismatch: blocks.reduce((a, b) => a + b.dayMismatch, 0) };
  }
  root.Timetable = { parse, minutes, check, KINDS };
})(typeof self !== 'undefined' ? self : globalThis);
