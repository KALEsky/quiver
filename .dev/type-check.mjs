/* 字号守门员：绝对字号只允许走六档 token（12.5 / 13.5 / 15 / 17 / 22 / 28）。
   以前样式表里散着 11 / 11.5 / 12.5 / 13.5 / 14 / 15 / 15.5 / 17 / 18 / 21 / 22 十几种零碎值，
   看着像「这里大一点、那里小一点」，其实没人说得清为什么——这就是界面显得不讲究的来源之一。
   v0.6 把六档整体抬了一号：1080p 上原来那套字太小，读起来费劲。
   允许的例外只有「按所在字号缩放」：正文标题（1.45 / 1.28 / 1.14 / 1.02em）和行内代码、变量记号（.95em / .92em）。
   用法：node .dev/type-check.mjs */
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../resources/styles.css', import.meta.url), 'utf8');
const js = fs.readFileSync(new URL('../resources/js/app.js', import.meta.url), 'utf8');

const TOKENS = { '--t-xs': '12.5px', '--t-sm': '13.5px', '--t-base': '15px', '--t-md': '17px', '--t-lg': '22px', '--t-xl': '28px' };
const ALLOWED_EM = new Set(['1.45em', '1.28em', '1.14em', '1.02em', '1em', '.95em', '.92em']);

let fails = 0;
const ok = (cond, msg) => {
  if (cond) console.log('  ✓ ' + msg);
  else { fails += 1; console.log('  ✗ ' + msg); }
};

console.log('1. 六档 token 还在，值没被改过');
for (const [name, px] of Object.entries(TOKENS)) {
  const m = css.match(new RegExp(`${name}:\\s*([^;]+);`));
  ok(!!m && m[1].trim() === px, `${name} = ${px}`);
}

console.log('2. 样式表里没有 token 之外的绝对字号');
{
  const bad = [];
  css.split('\n').forEach((line, i) => {
    const re = /font-size:\s*([^;}]+)/g;
    let m;
    while ((m = re.exec(line))) {
      const v = m[1].trim();
      const isToken = /^var\(--t-(xs|sm|base|md|lg|xl)\)$/.test(v);
      if (!isToken && v !== 'inherit' && !ALLOWED_EM.has(v)) bad.push(`第 ${i + 1} 行：font-size: ${v}`);
    }
  });
  ok(bad.length === 0, 'styles.css 全部走 token 或按比例缩放' + (bad.length ? '\n      ' + bad.join('\n      ') : ''));
}

console.log('3. 脚本里的行内字号同样走 token');
{
  const bad = [];
  js.split('\n').forEach((line, i) => {
    const re = /font-size:\s*([^;"]+)/g;
    let m;
    while ((m = re.exec(line))) {
      const v = m[1].trim();
      if (!/^var\(--t-(xs|sm|base|md|lg|xl)\)$/.test(v)) bad.push(`第 ${i + 1} 行：font-size: ${v}`);
    }
  });
  ok(bad.length === 0, 'app.js 里的行内字号全部走 token' + (bad.length ? '\n      ' + bad.join('\n      ') : ''));
}

console.log('4. 六档都真的有人用（没哪一档是摆设）');
{
  const count = (name) => (css.match(new RegExp(`var\\(${name}\\)`, 'g')) || []).length
    + (js.match(new RegExp(`var\\(${name}\\)`, 'g')) || []).length;
  for (const name of Object.keys(TOKENS)) {
    const n = count(name);
    ok(n > 0, `${name} 被用了 ${n} 次`);
  }
}

console.log(fails ? `\n有 ${fails} 项没过` : '\n全部通过');
process.exit(fails ? 1 : 0);
