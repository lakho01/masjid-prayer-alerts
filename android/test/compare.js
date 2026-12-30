// Checks that the Android widget and the iPhone widget agree: the same next, active and ending prayer and the same times.
// Usage: node compare.js <java class path>. The two may round a time differently by one minute, and that is counted.
const fs = require('fs'), vm = require('vm'), cp = require('child_process'), docs = __dirname + '/../../docs/', adhan = require(docs + 'lib/adhan.js');
const src = fs.readFileSync(docs + 'widget.js', 'utf8').split('function put(')[0], KEYS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha', 'ishaBy'];
const places = [['Karachi', 24.86, 67.01, 'Asia/Karachi', 'Karachi'], ['London', 51.51, -0.13, 'Europe/London', 'MoonsightingCommittee'], ['Glasgow', 55.86, -4.25, 'Europe/London', 'MoonsightingCommittee'], ['Dallas', 32.78, -96.8, 'America/Chicago', 'NorthAmerica'], ['Tromsø', 69.65, 18.96, 'Europe/Oslo', 'MuslimWorldLeague'], ['Makkah', 21.42, 39.83, 'Asia/Riyadh', 'UmmAlQura'], ['Istanbul', 41.01, 28.98, 'Europe/Istanbul', 'Turkey'], ['Tehran', 35.69, 51.39, 'Asia/Tehran', 'Tehran'], ['Singapore', 1.35, 103.82, 'Asia/Singapore', 'Singapore'], ['Dubai', 25.2, 55.27, 'Asia/Dubai', 'Dubai'], ['Cairo', 30.04, 31.24, 'Africa/Cairo', 'Egyptian'], ['Auckland', -36.85, 174.76, 'Pacific/Auckland', 'MuslimWorldLeague'], ['Doha', 25.29, 51.53, 'Asia/Qatar', 'Qatar'], ['Kuwait', 29.38, 47.99, 'Asia/Kuwait', 'Kuwait']];
const rows = {}; for (let d = 0; d < 59; d++) { const x = new Date(Date.UTC(2027, 0, 1 + d)); rows[x.getUTCFullYear() * 10000 + (x.getUTCMonth() + 1) * 100 + x.getUTCDate()] = { fajr: 393 - (d >> 2), fajr_j: 420, sunrise: 498, dhuhr: 732, asr: 829, asr_j: 855, maghrib: 965, ...(d % 9 ? { isha: 1040 } : {}), isha_j: 1080 }; }
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, input = [], want = [];
for (const [name, lat, lon, tz, method] of places) {
  process.env.TZ = tz; const real = Date;   // Node follows a change of TZ
  for (let i = 0; i < 400; i++) {
    const kind = i % 4, now = real.UTC(2027, 0, 1) + Math.floor(rnd() * (kind ? 365 : 70) * 1440) * 6e4 + 30000;
    const setup = { city: kind === 1 ? null : { name, lat, lon, tz }, method, madhab: rnd() < 0.5 ? 'hanafi' : 'shafi', sunrise: rnd() < 0.5, ishaBy: rnd() < 0.5, days: kind < 2 ? rows : {} };
    class Fake extends real { constructor(...a) { super(...(a.length ? a : [now])); } }
    const color = class { static dynamic() {} }, r = vm.runInNewContext(`const SETUP = ${JSON.stringify(setup)};${src};(() => { const [next, after] = upcoming(), a = current(), e = ending(), x = next && (a || next).x; if (x) addIshaBy(x); return { next, after, a, e, x, name: x && source(x) }; })()`, { Date: Fake, Intl, Math, Color: color, adhan });
    const f = m => m ? { fajr: 'Fajr', sunrise: 'Sunrise', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha', ishaBy: 'Isha by' }[m.k] + '@' + Math.floor(m.at / 6e4) : '-', p = n => String(n).padStart(2, '0');
    input.push([tz, now, JSON.stringify(setup)].join('\t'));
    want.push(!r.next ? '-' : [f(r.next), f(r.after), f(r.a), f(r.e)].join(' ') + (r.x ? ` ${r.x.d.getFullYear()}-${p(r.x.d.getMonth() + 1)}-${p(r.x.d.getDate())} ${r.name} ` + KEYS.map(k => { const t = r.x.t[k] || r.x.t[k + '_j']; return t ? Math.floor(t / 6e4) : 0; }).join(' ') : ''));
  }
}
const got = cp.execFileSync('java', ['-Dstdout.encoding=UTF-8', '-cp', process.argv[2], 'io.github.lakho01.prayertimes.Dump'], { input: input.join('\n') + '\n', maxBuffer: 1e8, stdio: ['pipe', 'pipe', 'ignore'] }).toString().trimEnd().split('\n');
let same = 0, minute = 0, bad = 0;
got.forEach((g, i) => {
  if (g === want[i]) return same++;
  const nums = s => (s.match(/\d{8,}/g) || []).map(Number), a = nums(g), b = nums(want[i]), shape = s => s.replace(/\d{8,}/g, '#');
  if (shape(g) === shape(want[i]) && a.every((v, j) => Math.abs(v - b[j]) <= 1)) return minute++;
  if (bad++ < 5) console.error('differs:', input[i].slice(0, 200), '\n  iPhone ', want[i], '\n  Android', g);
});
console.log(`${got.length} moments: ${same} the same, ${minute} a minute apart, ${bad} wrong`);
process.exitCode = bad || got.length !== want.length ? 1 : 0;
