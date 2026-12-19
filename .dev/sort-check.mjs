/* 临时自检：排序的「先后」必须是确定的。
   背景：列表默认按时间排，而时间戳撞在一起的两条（种子库里就有）谁前谁后，
   以前取决于扫描时目录列出来的顺序——那个顺序会跟着写盘变（临时文件、索引缓存）。
   于是用户刚给一条加了标签，另一条就莫名其妙地挪了位置。
   这里把 search.js 原样放进沙箱里跑，只验证「同样的输入集合，顺序不随输入顺序变」。

   用法：node .dev/sort-check.mjs */
import fs from 'node:fs';
import vm from 'node:vm';

const src = fs.readFileSync(new URL('../resources/js/search.js', import.meta.url), 'utf8');
const window = { SY: {} };
vm.runInNewContext(src, { window, console });
const S = window.SY.Search;

let fails = 0;
const ok = (cond, msg) => {
  if (cond) console.log('  ✓ ' + msg);
  else { fails += 1; console.log('  ✗ ' + msg); }
};
const ids = (list) => list.map((x) => (x.item ? x.item.id : x.id)).join(',');

/* 一批故意「撞键」的条目：时间是三档、复用次数两档、标题两档，每档里放三条 */
const mk = (n, over) => Object.assign({
  id: '01J9X8K2M4N6P8Q0R2S4T6V8W' + String(n).padStart(2, '0'),
  title: n % 2 ? '标题甲' : '标题乙',
  summary: '摘要里有个词：检索',
  tags: ['标签'], distilled: '提炼稿', raw: '原始稿',
  collection: '写作', source: '', type: 'prompt',
  createdAt: '2026-12-0' + (1 + (n % 3)) + 'T00:00:00.000Z',
  updatedAt: '2026-12-0' + (1 + (n % 3)) + 'T00:00:00.000Z',
  lastUsedAt: '',
  useCount: n % 2 ? 3 : 0,
  starred: false, archived: false, needsReview: false,
}, over || {});
const base = [];
for (let i = 1; i <= 12; i++) base.push(mk(i));

/* 固定的几种「目录列出来的顺序」：正序、倒序、隔一个取一个再接回去 */
const orders = [
  (a) => a.slice(),
  (a) => a.slice().reverse(),
  (a) => a.filter((_, i) => i % 2 === 0).concat(a.filter((_, i) => i % 2 === 1)),
  (a) => a.filter((_, i) => i % 3 === 0).concat(a.filter((_, i) => i % 3 === 1)).concat(a.filter((_, i) => i % 3 === 2)),
];

console.log('1. 五种排序方式：输入顺序怎么变，结果顺序都一样');
for (const mode of ['relevance', 'recent', 'used', 'created', 'title']) {
  const got = orders.map((f) => ids(S.applySort(f(base), mode)));
  ok(got.every((g) => g === got[0]), `${mode}：四种输入顺序得到同一个结果`);
}

console.log('2. 撞键的那几条，规则要说得出是什么');
{
  /* 除了 id 之外全都一样：时间、复用次数、标题一个不差 */
  const tie = (n) => mk(n, {
    title: '同一个标题', useCount: 2, lastUsedAt: '',
    createdAt: '2026-12-05T00:00:00.000Z', updatedAt: '2026-12-05T00:00:00.000Z',
  });
  const tied = [tie(3), tie(1), tie(2)];
  const want = [tie(1).id, tie(2).id, tie(3).id].join(',');
  ok(S.applySort(tied.slice(), 'recent').map((x) => x.id).join(',') === want, '时间相同 → 按 id 从小到大');
  ok(S.applySort(tied.slice(), 'used').map((x) => x.id).join(',') === want, '复用次数相同 → 再按时间，相同就按 id');
  ok(S.applySort(tied.slice(), 'title').map((x) => x.id).join(',') === want, '标题相同 → 按 id');
  ok(S.applySort(tied.slice(), 'created').map((x) => x.id).join(',') === want, '创建时间相同 → 按 id');
}

console.log('3. 真正的「时间先后」不能被兜底规则盖掉');
{
  const a = mk(9, { updatedAt: '2026-12-09T00:00:00.000Z', createdAt: '2026-12-09T00:00:00.000Z' });
  const b = mk(1, { updatedAt: '2026-12-01T00:00:00.000Z', createdAt: '2026-12-01T00:00:00.000Z' });
  ok(ids(S.applySort([b, a], 'recent')) === a.id + ',' + b.id, '新的在前，id 大也没用');
  ok(ids(S.applySort([a, b], 'created')) === a.id + ',' + b.id, '按创建时间：新的在前');
  const c = mk(2, { lastUsedAt: '2026-12-10T00:00:00.000Z' });   // 没用过（useCount 0），但最近用过
  const d = mk(3, { updatedAt: '2026-12-09T00:00:00.000Z' });     // 复用过 3 次，但没「用过」时间
  ok(ids(S.applySort([d, c], 'recent')) === c.id + ',' + d.id, '按时间：用过的那条排在只改过的那条前面');
  ok(ids(S.applySort([c, d], 'used')) === d.id + ',' + c.id, '按复用次数：复用多的在前，和时间无关');
}

console.log('4. 带查询的检索：综合分一样时也必须固定');
{
  /* 十二条除了 id 之外完全一样 → 综合分、时间、复用次数全部相同 */
  const same = base.map((_, i) => mk(i + 1, {
    title: '同一个标题', useCount: 2, lastUsedAt: '',
    createdAt: '2026-12-05T00:00:00.000Z', updatedAt: '2026-12-05T00:00:00.000Z',
  }));
  const got = orders.map((f) => ids(S.run(f(same), '检索', 'relevance').results));
  ok(got.every((g) => g === got[0]), '十二条完全同分：四种输入顺序得到同一个结果');
  ok(got[0] === same.map((x) => x.id).sort().join(','), '同分时按 id 从小到大');
  const one = S.run(same.slice(), '检索', 'relevance').results;
  ok(one.length === same.length, '十二条都命中了');
}

console.log('5. run() 不许把调用方的数组顺序改掉');
{
  const input = base.slice();
  const before = ids(input);
  S.run(input, '', 'recent');
  S.run(input, '检索', 'relevance');
  ok(ids(input) === before, '传入的数组还是原来的顺序');
}

console.log('6. 搜着的时候换排法：顺序真的跟着变，「谁在结果里」不变');
{
  const q = '检索';
  const rel = S.run(base, q, 'relevance').results.map((r) => r.item.id);
  const picked = base.filter((it) => rel.includes(it.id));
  const same = (mode) => S.run(base, q, mode).results.map((r) => r.item.id).join(',')
    === S.applySort(picked.slice(), mode).map((x) => x.id).join(',');
  ok(rel.length === base.length, '十二条都命中（先确认这个检查有东西可排）');
  ok(['recent', 'used', 'created', 'title'].every(same), '四种排法都和列表里的同一排法一致');
  ok(S.run(base, q, 'relevance').results.map((r) => r.item.id).join(',') === rel.join(','), '按相关度时结果稳定');
  ok(new Set(S.run(base, q, 'title').results.map((r) => r.item.id)).size === rel.length, '换排法不会多出或丢掉条目');
  ok(S.run(base, q, 'title').results.map((r) => r.item.id).join(',') !== rel.join(','), '按标题和按相关度确实不是同一个顺序');
}

console.log(fails ? `\n有 ${fails} 项没过` : '\n全部通过');
process.exit(fails ? 1 : 0);
