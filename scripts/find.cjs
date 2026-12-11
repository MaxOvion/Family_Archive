// Временный скрипт: ищет подстроку в исходниках (кириллический путь ломает findstr).
const fs = require('fs');
const path = require('path');
const needle = process.argv[2] || 'hi-contrast';
const re = new RegExp(needle);
const walk = (d) =>
  fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
    if (e.name === 'node_modules' || e.name === 'dist') return [];
    const f = path.join(d, e.name);
    return e.isDirectory() ? walk(f) : /\.(tsx?|css)$/.test(e.name) ? [f] : [];
  });
for (const f of walk('src')) {
  fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
    if (re.test(l)) console.log(`${f}:${i + 1}: ${l.trim().slice(0, 140)}`);
  });
}
