/* 临时自检：长度分级、内置变量、「可能相关」分组。
   背景：这一轮加了三样会改检索结果的东西——长度分级（is:short/mid/long）、内置变量（不算用户变量）、
   以及「严格命中非空时宽松命中另起一组」。前两样改的是「谁在结果里」，第三样改的是「结果长什么样」，
   三样都必须有守门脚本，不然改一处坏一处。

   把 search.js 原样放进只有 window 的沙箱里跑，不碰真实库、不发网络请求。
   用法：node .dev/len-check.mjs */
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

/* ───────── 1. 长度分级 ───────── */
console.log('1. 长度按主文本的非空白字符数计，阈值 120 / 800');
{
  const mk = (distilled, raw) => ({ id: 'x', title: 't', distilled, raw: raw || '' });
  ok(S.lenOf(mk('a'.repeat(120))) === 120, '120 字 → 120');
  ok(S.lenClass(mk('a'.repeat(120))) === 'short', '120 字算短');
  ok(S.lenClass(mk('a'.repeat(121))) === 'mid', '121 字算中');
  ok(S.lenClass(mk('a'.repeat(800))) === 'mid', '800 字算中');
  ok(S.lenClass(mk('a'.repeat(801))) === 'long', '801 字算长');
  ok(S.lenOf(mk(' '.repeat(500) + 'x')) === 1, '空格不算字数');
  ok(S.lenOf(mk('a　b\nc\td')) === 4, '全角空格、换行、制表都不算');
  ok(S.lenOf(mk('', '原始稿'.repeat(10))) === 30, '提炼稿为空 → 数原始稿');
  ok(S.lenOf(mk('   \n  ', '原始稿')) === 3, '提炼稿只有空白 → 数原始稿');
  ok(S.lenOf(mk('提炼', '原始稿'.repeat(100))) === 2, '提炼稿非空 → 只数提炼稿');
  /* 改了正文，分级要跟着变（缓存不能把旧长度一直留着） */
  const it = mk('a'.repeat(10));
  S.lenClass(it);
  it.distilled = 'b'.repeat(900);
  ok(S.lenClass(it) === 'long', '正文改了，长度跟着变');
}

console.log('2. is:short / is:mid / is:long 筛选');
{
  const items = [
    { id: 's', title: '短', distilled: 'a'.repeat(50), raw: '', tags: [], type: 'prompt' },
    { id: 'm', title: '中', distilled: 'a'.repeat(300), raw: '', tags: [], type: 'prompt' },
    { id: 'l', title: '长', distilled: 'a'.repeat(2000), raw: '', tags: [], type: 'prompt' },
  ];
  for (const [tok, want] of [['short', 's'], ['mid', 'm'], ['long', 'l']]) {
    const r = S.run(items, 'is:' + tok, 'recent').results.map((x) => x.item.id).join(',');
    ok(r === want, `is:${tok} → ${want}`);
  }
  ok(S.run(items, 'is:long is:short', 'recent').results.length === 0, '两个互斥的长度令牌 → 没有结果');
  ok(S.run(items, 'is:short 短', 'recent').results.map((x) => x.item.id).join(',') === 's', '长度令牌和搜索词一起用是「且」');
  ok(S.run(items, 'is:mid 短', 'recent').results.length === 0, '长度令牌先把不够格的去掉，再谈搜索词');
}

/* ───────── 2. 内置变量 ───────── */
console.log('3. 内置变量不算用户变量');
{
  ok(S.BUILTIN_VARS.join(',') === '日期,时间,日期时间,星期,剪贴板', '内置变量就是这五个');
  ok(S.isBuiltinVar('日期') && !S.isBuiltinVar('date') && !S.isBuiltinVar('主题'), '只认这五个中文名');
  ok(S.userVars('今天是 {{日期}}，请写 {{主题}}；{{主题}}').join(',') === '主题', '去重，且剔掉内置的');
  ok(S.userVars('{{日期}} {{时间}} {{日期时间}} {{星期}} {{剪贴板}}').length === 0, '全是内置的 → 没有用户变量');
  ok(S.userVars('{{ 日期 }} {{主题}}').join(',') === '主题', '占位符里带空格也认');
  const items = [
    { id: 'u', title: '有用户变量', distilled: '{{日期}} {{主题}}', raw: '', tags: [], type: 'prompt' },
    { id: 'b', title: '只有内置变量', distilled: '{{日期}} {{剪贴板}}', raw: '', tags: [], type: 'prompt' },
    { id: 'n', title: '没有变量', distilled: '平铺直叙', raw: '', tags: [], type: 'prompt' },
  ];
  ok(S.run(items, 'is:vars', 'recent').results.map((x) => x.item.id).join(',') === 'u', 'is:vars 只命中真有变量要填的那条');
}

/* ───────── 3. 「可能相关」分组 ───────── */
const A = { id: 'A', title: '审稿意见模板', summary: '', tags: [], distilled: '给审稿人的意见', raw: '', collection: '', source: '', type: 'prompt', createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', useCount: 0 };
const B = { id: 'B', title: '论文润色', summary: '', tags: [], distilled: '润色这篇论文', raw: '', collection: '', source: '', type: 'prompt', createdAt: '2026-12-02T00:00:00.000Z', updatedAt: '2026-12-02T00:00:00.000Z', useCount: 0 };
const C = { id: 'C', title: '周报', summary: '', tags: [], distilled: '本周工作总结', raw: '', collection: '', source: '', type: 'prompt', createdAt: '2026-12-03T00:00:00.000Z', updatedAt: '2026-12-03T00:00:00.000Z', useCount: 0 };
const D = { id: 'D', title: '审稿 论文 模板', summary: '', tags: [], distilled: '两个词都有', raw: '', collection: '', source: '', type: 'prompt', createdAt: '2026-12-04T00:00:00.000Z', updatedAt: '2026-12-04T00:00:00.000Z', useCount: 0 };
const E = { id: 'E', title: '审的稿', summary: '周的报', tags: [], distilled: '', raw: '', collection: '', source: '', type: 'prompt', createdAt: '2026-12-05T00:00:00.000Z', updatedAt: '2026-12-05T00:00:00.000Z', useCount: 0 };

console.log('4. 严格命中非空：宽松命中另起一组，不混进主结果');
{
  const r = S.run([A, B, C, D], '审稿 论文', 'relevance');
  ok(r.mode === 'strict' && !r.loose, '模式还是严格');
  ok(ids(r.results) === 'D', '主结果只有两个词都命中的那条');
  /* 两条宽松命中的分数一样，按综合分排时谁前谁后看的是「最近」——这里只关心是哪两条 */
  ok(ids(r.weak).split(',').sort().join(',') === 'A,B' && r.weakCount === 2, '沾边的两条在「可能相关」里');
  ok(!r.weak.some((w) => r.results.some((x) => x.item.id === w.item.id)), '主结果和可能相关不重复');
  ok(!ids(r.weak).includes('C'), '一个词都没命中的不进来');
}
{
  const r = S.run([A, B, C, D], '审稿', 'relevance');
  ok(r.weakCount === 0 && ids(r.results) === 'A,D', '一个词：OR 和 AND 是同一批，没有「可能相关」');
}
{
  const r = S.run([A, B, C, D], '', 'recent');
  ok(r.weakCount === 0 && r.results.length === 4, '没有搜索词：没有「可能相关」');
}

console.log('5. 严格命中为空：和以前一样退到宽松，相近层当「可能相关」');
{
  const r = S.run([A, C, E], '审稿 周报', 'relevance');
  ok(r.mode === 'loose' && r.loose, '模式是宽松');
  ok(ids(r.results) === 'A,C', '主结果是命中任意一个词的');
  ok(ids(r.weak) === 'E' && r.weakCount === 1, '只在「相近」层命中的一条进了「可能相关」');
}
{
  const r = S.run([E], '审稿 周报', 'relevance');
  ok(r.mode === 'fuzzy' && ids(r.results) === 'E' && r.weakCount === 0, '宽松也为空：相近层当主结果，没有「可能相关」');
}

console.log('6. 分组与排序无关：换排法，「谁在结果里」不变');
{
  const pool = [A, B, C, D];
  const modes = ['relevance', 'recent', 'used', 'created', 'title'];
  const strong = modes.map((m) => ids(S.run(pool, '审稿 论文', m).results));
  const weak = modes.map((m) => ids(S.run(pool, '审稿 论文', m).weak));
  ok(strong.every((s) => s === strong[0]), '主结果集合不随排法变');
  ok(weak.every((w) => w === weak[0]), '「可能相关」集合不随排法变');
  for (const m of modes) {
    const r = S.run(pool, '审稿 论文', m);
    const picked = pool.filter((it) => weak[0].split(',').includes(it.id));
    const want = ids(S.applySort(picked.slice(), m));
    ok(ids(r.weak) === want, `${m}：组内顺序和列表里同一排法一致`);
  }
  ok(new Set(S.run(pool, '审稿 论文', 'title').weak.map((w) => w.item.id)).size === 2, '换排法不会让可能相关多出或丢掉条目');
}

console.log('7. 筛选令牌对「可能相关」同样生效');
{
  const a2 = Object.assign({}, A, { tags: ['学术'] });
  const b2 = Object.assign({}, B, { tags: ['写作'] });
  /* 不带筛选时 B 会在「可能相关」里；带上 tag:学术 之后库里只剩 A，宽松层成了主结果，「可能相关」为空 */
  const r = S.run([a2, b2, D], '审稿 论文 tag:学术', 'relevance');
  ok(ids(r.results) === 'A' && r.weakCount === 0, '带标签筛选：不在筛选范围内的条目不会出现在任何一组');
  const r2 = S.run([a2, b2, D], '审稿 论文 is:long', 'relevance');
  ok(r2.weakCount === 0 && r2.results.length === 0, '长度筛选把不够长的都挡在外面');
}

console.log('8. 输入顺序怎么变，主结果和可能相关的顺序都一样');
{
  const pool = [A, B, C, D];
  const orders = [(a) => a.slice(), (a) => a.slice().reverse(), (a) => a.filter((_, i) => i % 2 === 0).concat(a.filter((_, i) => i % 2 === 1))];
  const got = orders.map((f) => { const r = S.run(f(pool), '审稿 论文', 'relevance'); return ids(r.results) + '|' + ids(r.weak); });
  ok(got.every((g) => g === got[0]), '三种输入顺序得到同一个结果');
  const input = pool.slice();
  const before = ids(input);
  S.run(input, '审稿 论文', 'relevance');
  ok(ids(input) === before, 'run() 不改调用方的数组顺序');
}

console.log(fails ? `\n有 ${fails} 项没过` : '\n全部通过');
process.exit(fails ? 1 : 0);
