/* 开发用：把临时库里每一条的标签打出来（只读 items/，不写任何东西）。
   用来在「界面里看着改了」之外，再从磁盘这一侧确认一遍真的落盘了。
   用法：node .dev/disk-tags.mjs [只打标签里含这个词的条目] */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, 'work', 'app', '锦囊', 'items');
const needle = process.argv[2] || '';

const out = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!e.name.endsWith('.md')) continue;
    const text = fs.readFileSync(p, 'utf8');
    const fm = (text.match(/^---\r?\n([\s\S]*?)\r?\n---/) || [])[1] || '';
    const m = fm.match(/^tags:\s*(.*)$/m);
    const tags = m ? m[1].trim() : '（没有 tags 这一行）';
    if (needle && !tags.includes(needle)) continue;
    out.push(`${path.basename(p, '.md').slice(0, 16)} → ${tags}`);
  }
})(ROOT);

console.log(out.sort().join('\n') || '（没有符合条件的条目）');
