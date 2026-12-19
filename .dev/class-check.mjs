/* 样式表和界面代码对不上账的检查：
   1. 界面代码里用到的 class，样式表里没有定义（会掉样式）；
   2. 样式表里定义了、界面代码里没人用的 class（死样式）。
   只做字符串层面的核对，不看运行时动态拼出来的类名，所以漏报难免、误报很少。
   node .dev/class-check.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RES = path.resolve(HERE, '..', 'resources');
const css = fs.readFileSync(path.join(RES, 'styles.css'), 'utf8');
const js = ['app.js', 'vault.js', 'search.js', 'derive.js', 'units.js', 'ai.js']
  .map((f) => fs.readFileSync(path.join(RES, 'js', f), 'utf8')).join('\n');
const html = fs.readFileSync(path.join(RES, 'index.html'), 'utf8');

/* 样式表里的类名：去掉注释后，取所有 .name */
const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
const cssClasses = new Set();
for (const m of cssNoComments.matchAll(/\.([A-Za-z_][\w-]*)/g)) cssClasses.add(m[1]);

/* 界面代码里的类名：class="…" 里的静态片段 + className 赋值 + classList 里的字符串 */
const used = new Map(); // name → 来自哪个文件
const add = (name, where) => { if (name) { if (!used.has(name)) used.set(name, new Set()); used.get(name).add(where); } };
function scan(src, where) {
  for (const m of src.matchAll(/class="([^"]*)"/g)) {
    /* 把 ${…} 整段挖掉之前，先把里面带引号的类名捡出来。
       比较运算右边的字符串（「是不是 distilled」）不是类名，先划掉。 */
    const raw = m[1].replace(/[!=]==?\s*['"][^'"]*['"]/g, ' ');
    for (const mm of raw.matchAll(/['"]([A-Za-z_][\w -]*)['"]/g)) {
      for (const n of mm[1].split(/\s+/)) add(n, where);
    }
    const stat = raw.replace(/\$\{[^}]*\}/g, ' ');
    for (const n of stat.split(/\s+/)) add(n, where);
  }
  for (const m of src.matchAll(/classList\.(?:add|remove|toggle|contains)\(([^)]*)\)/g)) {
    for (const mm of m[1].matchAll(/['"]([A-Za-z_][\w -]*)['"]/g)) {
      for (const n of mm[1].split(/\s+/)) add(n, where);
    }
  }
  for (const m of src.matchAll(/className\s*=\s*['"]([^'"]*)['"]/g)) {
    for (const n of m[1].split(/\s+/)) add(n, where);
  }
}
for (const f of ['app.js', 'vault.js', 'search.js', 'derive.js', 'units.js', 'ai.js']) {
  scan(fs.readFileSync(path.join(RES, 'js', f), 'utf8'), f);
}
scan(html, 'index.html');

/* 运行时才拼出来的类名（模板里算出来的）不算「没定义」，只提示。
   MARKERS 是代码里当记号用、故意不配样式的类。 */
const dynamic = new Set(['active', 'on', 'sel', 'part', 'open', 'flash', 'still', 'out', 'compact', 'other', 'derived', 'broken', 'pending', 'wide', 'warn', 'danger', 'info', 'readonly', 'l0', 'l1', 'l2', 'l3', 'whole', 'blank', 'raw', 'block', 'filled', 'builtin', 'editing', 'from', 'pick', 'more', 'in', 'clip', 'ok', 'bad', 'busy', 'off', 'full', 'grow', 'has-outline', 'has-seg', 'has-value', 'has-check', 'can-check', 'has-segbar', 'dropping']);
const MARKERS = new Set(['op', 'weak-more']);

const missing = [...used.keys()].filter((n) => !cssClasses.has(n) && !dynamic.has(n) && !MARKERS.has(n) && !n.endsWith('-')).sort();
const dead = [...cssClasses].filter((n) => !used.has(n)).sort();

let bad = 0;
console.log('界面代码用到、样式表没定义的 class：' + missing.length);
for (const n of missing) console.log('  ✗ .' + n + '   ← ' + [...used.get(n)].join(', '));
bad += missing.length;
console.log('样式表里有、界面代码没用到的 class：' + dead.length);
for (const n of dead) console.log('  · .' + n);
process.exit(bad ? 1 : 0);
