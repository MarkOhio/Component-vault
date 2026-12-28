// Static sanity check: every relative import resolves and every named import is exported.
// Usage: npm run check
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';

const root = resolve('src');
const files = [];
(function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') && files.push(p);
  }
})(root);

const exportsOf = (src) => {
  const names = new Set();
  for (const m of src.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z0-9_$]+)/g)) names.add(m[1]);
  for (const m of src.matchAll(/export\s*\{([^}]+)\}/g)) m[1].split(',').forEach((x) => names.add(x.trim().split(/\s+as\s+/).pop()));
  return names;
};

let bad = 0;
for (const file of files) {
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(/import\s+(?:([\s\S]*?)\s+from\s+)?['"](\.[^'"]+)['"]/g)) {
    const target = resolve(dirname(file), m[2]);
    if (!existsSync(target)) {
      console.error(`${file}: missing module ${m[2]}`);
      bad++;
      continue;
    }
    if (!target.endsWith('.js') || !m[1]) continue;
    const named = /\{([\s\S]*)\}/.exec(m[1]);
    if (!named) continue;
    const have = exportsOf(readFileSync(target, 'utf8'));
    for (const n of named[1].split(',').map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean)) {
      if (!have.has(n)) {
        console.error(`${file}: "${n}" is not exported by ${m[2]}`);
        bad++;
      }
    }
  }
}
console.log(bad ? `${bad} problem(s)` : `OK: ${files.length} modules, imports resolve`);
process.exit(bad ? 1 : 0);
