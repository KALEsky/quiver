/* 临时自检：把 app.js 里的差异视图那几个函数原样抠出来，放进沙箱里跑。
   不碰真实库、不发网络请求；只在 Node 里验证「差异是不是如实、会不会丢字」。
   用法：node .dev/diff-check.mjs */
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

const NAMES = ['diffLines', 'diffOps', 'lcsOps', 'tokenize', 'diffTokens', 'tidySegs', 'diffRow', 'diffHTML'];
const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const sandbox = { esc, console };
vm.runInNewContext(
  'const DIFF_RUN_CAP = 40; const DIFF_CAP = 400;\n'
  + NAMES.map(grab).join('\n\n')
  + '\n;globalThis.D = { diffLines, diffOps, lcsOps, diffTokens, diffHTML };',
  sandbox,
);
const D = sandbox.D;

let fails = 0;
const ok = (cond, msg) => {
  if (cond) console.log('  ✓ ' + msg);
  else { fails += 1; console.log('  ✗ ' + msg); }
};

/* 把一行差异 HTML 还原成纯文本（去掉标签、解开转义），用来验证「一个字都没丢」 */
const strip = (html) => html
  .replace(/<\/?(?:span|b|mark)\b[^>]*>/g, '')
  .replace(/&nbsp;/g, '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const rows = (html) => html.match(/<span class="(?:ctx|del|add)[^"]*">[\s\S]*?<\/span><\/span>|<span class="ctx">[\s\S]*?<\/span>/g) || [];
const rowTexts = (html) => rows(html).map((r) => strip(r).replace(/^(原文|提炼)/, ''));

console.log('1. 两边完全一致');
{
  const html = D.diffHTML({ distilled: '第一行\n第二行', raw: '第一行\n第二行' });
  ok(html.includes('两者完全一致'), '头部写「两者完全一致」');
  ok(!html.includes('class="add"') && !html.includes('class="del"'), '没有任何增删行');
}

console.log('2. 提炼稿是重写：原文一段、提炼稿多行');
{
  const raw = '你现在是委员会的审稿人，请以挑剔但讲道理的方式审这篇论文，论文摘要是：……请按下面几块给出意见，每条都要指到具体位置：1. 贡献是否成立 2. 方法是否自洽 3. 实验是否撑得住 4. 写作问题 最后给一个总体判断：接收 / 小修 / 大修 / 拒稿';
  const distilled = [
    '你现在是 {{venue}} 的审稿人，请以挑剔但讲道理的方式审这篇论文。',
    '',
    '论文摘要：',
    '{{paper_abstract}}',
    '',
    '请按下面几块给出意见，每条都要指到具体位置：',
    '',
    '1. 贡献是否成立（增量在哪、和已有工作比差在哪）',
    '2. 方法是否自洽（假设、实验设计、结论是否对得上）',
    '3. 实验是否撑得住（缺哪些对照、指标是否选得合理）',
    '4. 写作问题（哪段读不懂、哪句在打太极）',
    '',
    '提醒：不要写「总体来说写得不错」这种空话，每条意见都要能落到具体段落。',
    '',
    '最后给一个总体判断：接收 / 小修 / 大修 / 拒稿，并说明最关键的那一条理由。',
  ].join('\n');
  const html = D.diffHTML({ distilled, raw });
  const texts = rowTexts(html);
  ok(texts.length > 0, '有差异行');
  /* 每一行还原回来必须和原文/提炼稿里的某一行逐字相同 */
  const pool = new Set([...raw.split('\n'), ...distilled.split('\n')]);
  const bad = texts.filter((t) => !pool.has(t));
  ok(bad.length === 0, '每一行还原后都和原文/提炼稿逐字一致' + (bad.length ? '（' + JSON.stringify(bad.slice(0, 2)) + '）' : ''));
  ok(html.includes('改动了'), '头部给了改动行数');
  ok(/<mark class="d-n">/.test(html) && /<mark class="d-x">/.test(html), '行内标出了新增和删掉的词');
  ok((html.match(/class="add(?: whole)?"/g) || []).length >= 5, '提炼稿新增的多行都在');
  /* 原文只有一行、提炼稿有十几行：只配第一对，其余整行算新增 */
  ok(/class="del"[^>]*>(?!.*whole)/.test(html) || html.includes('<span class="del">'), '第一对是行内对照');
  ok((html.match(/class="add whole"/g) || []).length >= 5, '没配上的提炼行整行标为新增');
}

console.log('3. 中间插一段、删一段：上下文的行原样留着');
{
  const raw = ['甲', '乙', '丙', '丁'].join('\n');
  const distilled = ['甲', '乙', '丙（改过）', '丁'].join('\n');
  const ops = D.diffOps(distilled.split('\n'), raw.split('\n'));
  ok(ops.filter((o) => o.t === 'ctx').length === 3, '三行没动的仍是上下文');
  ok(ops.filter((o) => o.t === 'del').length === 1 && ops.filter((o) => o.t === 'add').length === 1, '只有一行删、一行增');
  const html = D.diffHTML({ distilled, raw });
  ok(html.includes('<span class="ctx">甲</span>') && html.includes('<span class="ctx">丁</span>'), '上下文行原样渲染');
  ok(/<mark class="d-n">（改过）<\/mark>/.test(html), '只把真正新增的「（改过）」标出来');
  ok(/<span class="del"><b class="d-tag">原文<\/b><span class="d-text">丙<\/span>/.test(html), '原文那一行没被标成改动（整行未配对时只标整行）');
}

console.log('4. 一边是空的');
{
  const onlyRaw = D.diffHTML({ distilled: '', raw: '只有原文\n第二行' });
  ok((onlyRaw.match(/class="del whole"/g) || []).length === 2, '提炼稿为空：原文两行都是整行删除');
  ok(!onlyRaw.includes('class="add"'), '没有新增行');
  const onlyDistilled = D.diffHTML({ distilled: '只有提炼', raw: '' });
  ok((onlyDistilled.match(/class="add whole"/g) || []).length === 1, '原文为空：提炼稿整行新增');
  const bothEmpty = D.diffHTML({ distilled: '', raw: '' });
  ok(bothEmpty.includes('两者完全一致'), '两边都空：说完全一致，不说「改动了 0 行」');
  const trailing = D.diffHTML({ distilled: '同一行\n', raw: '同一行' });
  ok(trailing.includes('两者完全一致'), '结尾多一个换行符不算改动');
  const blankInside = D.diffHTML({ distilled: '甲\n\n乙', raw: '甲\n乙' });
  ok(!/<mark/.test(blankInside), '多出来的空行不拿去和正文配对');
  ok(/class="add whole blank"/.test(blankInside), '空行整行算新增，而且不挂「提炼」标签');
  ok(!/<b class="d-tag">提炼<\/b>/.test(blankInside), '空行上没有标签');
  ok(blankInside.includes('&nbsp;'), '空行仍然占一行高度');
}

console.log('5. 配对顺序：先原文、后提炼');
{
  const html = D.diffHTML({ distilled: '新的一行', raw: '旧的一行' });
  ok(html.indexOf('class="del"') < html.indexOf('class="add"'), '删行排在增行前面');
  ok(html.includes('<b class="d-tag">原文</b>') && html.includes('<b class="d-tag">提炼</b>'), '每行带「原文 / 提炼」标签');
}

console.log('6. 行内标词：一个字都不能丢、不能多');
{
  const cases = [
    ['请把 {{内容}} 整理成 {{格式}}', '请把这段内容整理成表格格式'],
    ['Say no without sounding like a robot', 'Say no without sounding like a machine'],
    ['完全一样的一行', '完全一样的一行'],
    ['abc', ''],
    ['', 'xyz'],
    ['中文混排 English 和 123 数字', '中文混排 English 和 456 数字'],
  ];
  let allGood = true;
  for (const [x, y] of cases) {
    const [sx, sy] = D.diffTokens(x, y);
    const back = (segs) => (segs ? segs.map((s) => s.s).join('') : null);
    if (back(sx) !== x || back(sy) !== y) {
      allGood = false;
      console.log('    还原失败：', JSON.stringify({ x, y, sx: back(sx), sy: back(sy) }));
    }
    /* 两边标成「没改」的字加起来，必须等于公共部分——这里只要求不多不少地等于各自原文 */
  }
  ok(allGood, '行内分段拼回去和原文逐字一致（' + cases.length + ' 组）');
}

console.log('7. 夹在改动之间的零碎公共字并进改动里');
{
  const [sx] = D.diffTokens('把这段内容整理成表格', '把那段内容整理成清单');
  const tiny = sx.filter((s) => s.same && s.s.length <= 2 && sx.indexOf(s) > 0 && sx.indexOf(s) < sx.length - 1);
  ok(tiny.length === 0, '中间不再留一两个字的「没改」碎片');
  const sameAll = sx.filter((s) => s.same).map((s) => s.s).join('');
  ok(sameAll.includes('内容整理成'), '真正没改的连续片段仍然留着');
}

console.log('8. HTML 转义');
{
  const distilled = '<script>alert(1)</script>';
  const raw = '<img src=x onerror=alert(1)>';
  const html = D.diffHTML({ distilled, raw });
  ok(!/<script/.test(html) && !/<img /.test(html), '原文里的标签被转义，不会真的插进页面');
  const pool = new Set([distilled, raw]);
  const texts = rowTexts(html);
  ok(texts.length === 2 && texts.every((t) => pool.has(t)), '转义后的两行还原回来仍是原文');
}

console.log('9. 行数上限');
{
  const big = Array.from({ length: 400 }, (_, i) => '第 ' + i + ' 行').join('\n');
  const html = D.diffHTML({ distilled: big, raw: big.split('\n').map((l) => l + '（旧）').join('\n') });
  ok(html.includes('这一处还有'), '同一处改动太长时如实说还有多少行没显示');
  ok((html.match(/class="del(?: whole)?"/g) || []).length === 40, '原文一侧最多列 40 行');
  ok((html.match(/class="add(?: whole)?"/g) || []).length === 40, '提炼一侧最多列 40 行（不会只看得见删、看不见增）');
  ok(html.includes('改动了 800 行'), '头部说的是全部改动行数，不是列出来的行数');
  ok(rows(html).length <= 401, '实际渲染的行数不超过总上限');
}

console.log('10. 性能与兜底');
{
  const mk = (n, tag) => Array.from({ length: n }, (_, i) => tag + ' 第 ' + i + ' 行 ' + '内容'.repeat(8)).join('\n');
  const t0 = performance.now();
  const html = D.diffHTML({ distilled: mk(400, '新'), raw: mk(400, '旧') });
  const ms = performance.now() - t0;
  ok(ms < 400, '400 行 × 400 行在 ' + ms.toFixed(1) + 'ms 内出结果');
  ok(html.includes('class="del"') && html.includes('class="add"'), '结果里两类行都有');

  const t1 = performance.now();
  const huge = D.diffHTML({ distilled: mk(3000, '新'), raw: mk(3000, '旧') });
  const ms2 = performance.now() - t1;
  ok(ms2 < 400, '3000 行 × 3000 行走兜底，' + ms2.toFixed(1) + 'ms 内出结果');
  ok(/class="del whole"/.test(huge) && !/<mark/.test(huge), '兜底时整段标成「删了又重写」，不做行内配对');

  const t2 = performance.now();
  const long = D.diffHTML({ distilled: '字'.repeat(6000), raw: '词'.repeat(6000) });
  const ms3 = performance.now() - t2;
  ok(ms3 < 200, '超长单行（6000 字）不卡：' + ms3.toFixed(1) + 'ms');
  ok(/class="del whole"/.test(long) || /class="add whole"/.test(long), '超长单行只标整行');
}

console.log(fails ? `\n有 ${fails} 项没过` : '\n全部通过');
process.exit(fails ? 1 : 0);
