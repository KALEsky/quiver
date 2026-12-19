/* 临时核对：抓文档页面，剥掉标签，只打印命中关键词的句子。
   用来确认「某个项目真的是这么做的」——写进文档的每条借鉴都要过这一关。
   用法：node .dev/doc-grep.mjs <url> 关键词1,关键词2 [--max N] */
const args = process.argv.slice(2);
const url = args[0];
const kws = (args[1] || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
const maxI = args.indexOf('--max');
const max = maxI >= 0 ? Number(args[maxI + 1]) || 12 : 12;

const UA = { 'user-agent': 'quiver-research/0.1 (local one-off verification)', 'accept-language': 'en' };
let r;
try {
  r = await fetch(url, { headers: UA, redirect: 'follow' });
} catch (e) {
  console.log(`# ${url}\n  抓取失败：${String((e && e.message) || e)}`);
  process.exit(0);
}
const html = await r.text();
console.log(`# ${url}\n  HTTP ${r.status}　原始 ${html.length} 字符`);

/* 去 script/style，再把标签换成换行，这样「一句一行」比较干净 */
const text = html
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<\/(p|div|li|h[1-6]|tr|section|br)>/gi, '\n')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ')
  .replace(/&amp;/g, '&')
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'")
  .replace(/[ \t]+/g, ' ');
const lines = text.split('\n').map((s) => s.trim()).filter((s) => s.length > 1);

let shown = 0;
const seen = new Set();
for (let i = 0; i < lines.length && shown < max; i++) {
  const low = lines[i].toLowerCase();
  if (!kws.some((k) => low.includes(k))) continue;
  const line = lines[i].slice(0, 420);
  if (seen.has(line)) continue;
  seen.add(line);
  console.log(`  · ${line}`);
  shown++;
}
if (!shown) console.log('  （没有命中任何关键词）');
