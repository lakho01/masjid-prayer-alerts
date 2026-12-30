// Puts a fingerprint of the page's files into index.html, so browsers fetch new ones instead of reusing old copies.
// Run "npm run stamp" after changing anything in docs/. "npm test" fails if it was forgotten.
const fs = require('fs'), path = require('path'), dir = path.join(__dirname, 'docs'), file = path.join(dir, 'index.html');
const html = fs.readFileSync(file, 'utf8'), bare = html.replace(/(<meta name="version" content=")\w*/, '$1').replace(/\?v=\w*/g, '');
const hash = require('crypto').createHash('sha256').update(bare);
for (const f of ['app.js', 'parse.js', 'pdf.js', 'widget.js', 'cities.json', 'lib/adhan.js', 'lib/pdfjs.js', 'lib/pdfjs.worker.js']) hash.update(fs.readFileSync(path.join(dir, f)));
const v = hash.digest('hex').slice(0, 10), out = bare.replace(/(<meta name="version" content=")/, '$1' + v).replace(/(<script src="[^"?]+)"/g, `$1?v=${v}"`);
if (process.argv.includes('--check')) { if (out !== html) { console.error('docs/ changed: run "npm run stamp"'); process.exit(1); } }
else fs.writeFileSync(file, out);
