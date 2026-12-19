/* 临时自检：把 app.js 里标签治理 / 批量勾选那几个纯函数原样抠出来，放进沙箱里跑。
   不碰真实库、不发网络请求；只验证「改名的规则、计划的范围、区间选择」这几件
   决定「会不会改错东西」的事。用法：node .dev/tag-check.mjs */
import fs from 'node:fs';
import vm from 'node:vm';

const src = fs.readFileSync(new URL('../resources/js/app.js', import.meta.url), 'utf8');
const lines = src.split('\n');

/* 这些函数都是 IIFE 里的顶层函数：两格缩进开头，单独一行「  }」结尾 */
function grab(name) {
  const start = lines.findIndex((l) => l.startsWith(`  function ${name}(`));
  if (start < 0) throw new Error('找不到函数 ' + name);
  let end = -1;
  for (let i = start + 1; i < lines.length; i++) {
    if (lines[i] === '  }') { end = i; break; }
  }
  if (end < 0) throw new Error('找不到函数结尾 ' + name);
  return lines.slice(start, end + 1).join('\n');
}

const NAMES = ['normalizeTagName', 'tagRewrite', 'tagPlan', 'addTagsTo', 'rangeIds'];
const sandbox = { console };
vm.runInNewContext(
  NAMES.map(grab).join('\n\n')
  + '\n;globalThis.T = { normalizeTagName, tagRewrite, tagPlan, addTagsTo, rangeIds };',
  sandbox,
);
const T = sandbox.T;

let fails = 0;
const ok = (cond, msg) => {
  if (cond) console.log('  ✓ ' + msg);
  else { fails += 1; console.log('  ✗ ' + msg); }
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log('1. 标签名要先过「存回去还读得出来」这一关');
{
  const n = T.normalizeTagName;
  ok(n('#写作').ok && n('#写作').name === '写作', '去掉开头的 #， trim');
  ok(n('###x').name === 'x', '多个 # 也去掉');
  ok(!n('').ok && !n('   ').ok, '空的不让过');
  ok(!n('a b').ok && !n('a\tb').ok, '带空格的不让过（存回去会被拆成两个）');
  ok(!n('a,b').ok && !n('a，b').ok && !n('a、b').ok, '带逗号 / 顿号的不让过');
  ok(!n('a:b').ok && !n('a：b').ok, '带冒号的不让过（筛选写的是 tag:名字）');
  ok(!n('a\u0007b').ok, '带控制字符的不让过');
  ok(n('x'.repeat(24)).ok, '24 个字可以');
  ok(!n('x'.repeat(25)).ok, '25 个字不行');
  ok(typeof n('a b').reason === 'string' && n('a b').reason.length > 0, '不过的时候要说得出原因');
}

console.log('2. 改名 / 合并 / 摘除：顺序不变，不重复，不改原数组');
{
  const r = T.tagRewrite;
  const src2 = ['a', 'b', 'c'];
  ok(same(r(src2, 'b', 'x'), ['a', 'x', 'c']), '原位替换，顺序不变');
  ok(same(src2, ['a', 'b', 'c']), '原数组没被动过');
  ok(same(r(['a', 'b', 'c'], 'b', 'a'), ['a', 'c']), '目标已经有了就只把旧的去掉');
  ok(same(r(['a', 'b'], 'a', '', 'remove'), ['b']), '摘除模式');
  ok(r(['a', 'b'], 'zzz', 'x') === null, '这条没有那个标签 → null（不动它）');
  ok(r(undefined, 'a', 'x') === null, '没有标签数组也安全');
  ok(same(r(['a', 'b', 'a'], 'a', 'x'), ['x', 'b']), '重复出现的旧标签只换一次');
  ok(same(r(['a'], 'a', '', undefined), []), '目标写成空 = 等同摘除（界面上进不来，normalizeTagName 会先拦）');
}

console.log('3. 计划：只动带那个标签的条目');
{
  const items = [
    { id: '1', title: '一', tags: ['写作', '邮件'] },
    { id: '2', title: '二', tags: ['代码'] },
    { id: '3', title: '三', tags: ['写作', '沟通'] },
    { id: '4', title: '四', tags: [] },
  ];
  const plan = T.tagPlan(items, '写作', '文案');
  ok(plan.length === 2, '只计划了 2 条');
  ok(same(plan.map((s) => s.id), ['1', '3']), '是带「写作」的那两条');
  ok(same(plan[0].before, ['写作', '邮件']) && same(plan[0].after, ['文案', '邮件']), 'before / after 都记下来了');
  ok(plan[0].before !== items[0].tags, 'before 是拷贝，不是条目的标签数组本身');
  ok(T.tagPlan(items, '不存在的', 'x').length === 0, '没有匹配就是空计划');
  const remove = T.tagPlan(items, '写作', '', 'remove');
  ok(same(remove[1].after, ['沟通']), '摘除模式也对');
  /* 已归档的条目照样进计划：治理要覆盖全库 */
  const withArchived = items.concat([{ id: '5', title: '五', tags: ['写作'], archived: true }]);
  ok(T.tagPlan(withArchived, '写作', '文案').length === 3, '归档的条目也在计划里');
}

console.log('4. 批量加标签：已有的不重复，满 8 个就停并如实记账');
{
  const a = T.addTagsTo(['x'], ['y', 'z']);
  ok(same(a.tags, ['x', 'y', 'z']) && a.added === 2 && a.skipped === 0 && a.changed, '按顺序加进去');
  const b = T.addTagsTo(['x', 'y'], ['y', 'z']);
  ok(same(b.tags, ['x', 'y', 'z']) && b.added === 1, '已有的不重复加');
  const c = T.addTagsTo(['1', '2', '3', '4', '5', '6', '7'], ['a', 'b']);
  ok(same(c.tags, ['1', '2', '3', '4', '5', '6', '7', 'a']) && c.added === 1 && c.skipped === 1, '满了 8 个就停，跳过的记 1');
  const d = T.addTagsTo(['x'], ['x']);
  ok(!d.changed && d.added === 0 && same(d.tags, ['x']), '一个都没加进去 → changed 为假');
  const src3 = ['x'];
  T.addTagsTo(src3, ['y']);
  ok(same(src3, ['x']), '原数组没被动过');
  const e = T.addTagsTo([], []);
  ok(same(e.tags, []) && !e.changed, '空对空');
}

console.log('5. Shift 区间选择');
{
  const ids = ['a', 'b', 'c', 'd', 'e'];
  ok(same(T.rangeIds(ids, 'b', 'd'), ['b', 'c', 'd']), '锚点在前：含两头');
  ok(same(T.rangeIds(ids, 'd', 'b'), ['b', 'c', 'd']), '锚点在后：同一段，顺序跟着列表走');
  ok(same(T.rangeIds(ids, 'c', 'c'), ['c']), '锚点就是目标');
  ok(same(T.rangeIds(ids, null, 'c'), ['c']), '没有锚点：只选目标这一个');
  ok(same(T.rangeIds(ids, 'zz', 'c'), ['c']), '锚点已经不在列表里（被搜掉了）：退化成只选目标');
  ok(same(T.rangeIds(ids, 'a', 'zz'), []), '目标不在列表里：什么都不选');
  ok(same(T.rangeIds([], 'a', 'b'), []), '空列表');
  ok(same(T.rangeIds(['a'], null, 'a'), ['a']), '只有一条');
}

console.log('6. 组合：一批条目里既有要改的、又有本来就有的');
{
  const items = [
    { id: '1', title: '一', tags: ['写作', '邮件'] },
    { id: '2', title: '二', tags: ['写作', '文案', '邮件'] },   // 旧标签和目标标签都在
    { id: '3', title: '三', tags: ['邮件'] },
  ];
  const plan = T.tagPlan(items, '写作', '文案');
  ok(plan.length === 2, '两条带「写作」的都进计划，不带的那条不进');
  ok(same(plan[1].after, ['文案', '邮件']), '第二条只是把旧的去掉，不重复');
  ok(same(items[1].tags, ['写作', '文案', '邮件']), '计划只是算出来，没动原条目');
}

console.log(fails ? `\n有 ${fails} 项没过` : '\n全部通过');
process.exit(fails ? 1 : 0);
