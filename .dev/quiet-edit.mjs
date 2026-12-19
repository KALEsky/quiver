/* 开发用：趁浏览器还开着，从宿主这一侧「悄悄」改一个库文件。
   改完把修改时间原样放回去、字节数也不变，所以锦囊的索引缓存
   （按「修改时间 + 字节数」认）认不出这次改动，内存里那条的哈希就过期了。
   用来验证两件事：
     1. 批量改动撞上「别处刚改过、锦囊还没扫到」的文件时，是跳过而不是盖掉；
     2. 冲突横幅里的「重新扫描库」真的能把这样的改动读进来（而不是点了等于没点）。

   用法：
     node .dev/quiet-edit.mjs pin  <库内相对路径> <毫秒时间戳>
         把文件的修改时间钉成一个整数秒（先于浏览器启动做，
         这样锦囊第一次扫描记下来的就是这个值，后面还原时不会因为精度丢失而对不上）
     node .dev/quiet-edit.mjs edit <库内相对路径> <原文里的一段> <换成同样字节数的一段>
         改内容并把修改时间还原；原文必须正好出现一次，替换前后字节数必须一样

   只动 .dev/work/app/锦囊 里的文件，不出这台电脑。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, 'work', 'app', '锦囊');

const [mode, rel, a, b] = process.argv.slice(2);
if (!mode || !rel) {
  console.error('用法：node .dev/quiet-edit.mjs pin|edit <库内相对路径> …');
  process.exit(2);
}
const file = path.join(ROOT, rel);
if (!file.startsWith(ROOT + path.sep)) { console.error('只能改库里面的文件'); process.exit(2); }
if (!fs.existsSync(file)) { console.error('没有这个文件：' + rel); process.exit(2); }

if (mode === 'pin') {
  const ms = Number(a);
  if (!Number.isFinite(ms) || ms % 1000 !== 0) { console.error('时间戳要正好是整数秒'); process.exit(2); }
  fs.utimesSync(file, ms / 1000, ms / 1000);
  const st = fs.statSync(file);
  console.log(`钉住 ${rel}：修改时间 = ${st.mtimeMs}（要求 ${ms}）`);
  if (st.mtimeMs !== ms) { console.error('没钉准，别往下测了'); process.exit(3); }
  process.exit(0);
}

if (mode !== 'edit') { console.error('不认识的模式：' + mode); process.exit(2); }
if (!a || !b) { console.error('edit 要给「原文」和「替换」两段'); process.exit(2); }

const before = fs.readFileSync(file, 'utf8');
const st = fs.statSync(file);
const hits = before.split(a).length - 1;
if (hits !== 1) { console.error(`「${a}」在文件里出现了 ${hits} 次，要正好 1 次`); process.exit(3); }
if (Buffer.byteLength(a, 'utf8') !== Buffer.byteLength(b, 'utf8')) {
  console.error('替换前后字节数不一样，索引缓存会认出来');
  process.exit(4);
}
fs.writeFileSync(file, before.replace(a, b), 'utf8');
fs.utimesSync(file, st.atimeMs / 1000, st.mtimeMs / 1000);

const st2 = fs.statSync(file);
const text = fs.readFileSync(file, 'utf8');
const same = st.size === st2.size && st.mtimeMs === st2.mtimeMs && text !== before && text.includes(b);
console.log(
  `${rel}：${same ? '改好了' : '没改对'}；大小 ${st.size} → ${st2.size}；`
  + `修改时间 ${st.mtimeMs} → ${st2.mtimeMs}；内容确实变了：${text !== before}`,
);
if (!same) process.exit(5);
