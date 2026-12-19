// 临时自检：把 search.js 放进一个只有 window 的沙箱里，用 1 万条合成条目量一下检索与排序耗时。
// 只测「内存检索」这一层，不含文件读写与界面渲染。
import fs from 'node:fs';
import vm from 'node:vm';

const sandbox = { window: {} };
for (const f of ['pinyin.js', 'search.js']) {
  vm.runInNewContext(fs.readFileSync(new URL('../resources/js/' + f, import.meta.url), 'utf8'), sandbox);
}
const S = sandbox.window.SY.Search;

const N = Number(process.argv[2] || 10000);
const rnd = (() => { let s = 42; return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; })();
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const words = ['论文', '审稿', '改写', '翻译', '语气', '摘要', '提纲', '录音', '待办', '会议', '纪要', '接口', '说明', '注释', '代码', '重构', '测试', '灵感', '周报', '复盘', '邮件', '英文', '口语', '读书', '笔记', '变量', '模板', '润色', '学术', '写作'];
const en = ['prompt', 'review', 'rewrite', 'translate', 'summary', 'outline', 'todo', 'meeting', 'api', 'doc', 'comment', 'refactor', 'test', 'idea', 'weekly', 'retro', 'email', 'english', 'notes', 'template'];
const cols = ['写作', '科研', '代码', '灵感', '翻译', '未分类', '论文/审稿', 'English'];
const types = ['prompt', 'note', 'link', 'snippet', 'idea'];
const sentence = (n) => Array.from({ length: n }, () => pick(words)).join('，') + '。';

const items = [];
for (let i = 0; i < N; i++) {
  const day = Math.floor(rnd() * 700);
  const d = new Date(Date.now() - day * 86400000).toISOString();
  items.push({
    id: 'id' + i,
    title: sentence(2 + Math.floor(rnd() * 4)),
    summary: sentence(6 + Math.floor(rnd() * 8)),
    distilled: sentence(20 + Math.floor(rnd() * 40)) + (rnd() < 0.5 ? ' {{变量' + i + '}}' : ''),
    raw: sentence(40 + Math.floor(rnd() * 80)),
    type: pick(types),
    collection: pick(cols),
    tags: Array.from({ length: 1 + Math.floor(rnd() * 4) }, () => pick(words)),
    source: pick(['手动粘贴', '助手整理', '导入']),
    lang: 'zh',
    starred: rnd() < 0.1,
    archived: rnd() < 0.05,
    needsReview: rnd() < 0.15,
    createdAt: d, updatedAt: d, lastUsedAt: rnd() < 0.5 ? d : '',
    useCount: Math.floor(rnd() * 20),
  });
}

function bench(name, fn, rounds = 60) {
  for (let i = 0; i < 8; i++) fn(i);            // 预热
  const ts = [];
  for (let i = 0; i < rounds; i++) {
    const t0 = performance.now();
    fn(i);
    ts.push(performance.now() - t0);
  }
  ts.sort((a, b) => a - b);
  const p50 = ts[Math.floor(ts.length * 0.5)];
  const p95 = ts[Math.floor(ts.length * 0.95)];
  console.log(`${name.padEnd(28)} p50 ${p50.toFixed(2)}ms  p95 ${p95.toFixed(2)}ms  max ${ts[ts.length - 1].toFixed(2)}ms`);
}

const queries = ['论文', '审稿', '翻译', '改写 论文', 'tag:写作', 'collection:科研', 'type:prompt', 'is:starred', 'prompt', 'english 语气', '润色 学术 写作', '提纲', '会议 纪要 待办', '注释 代码'];
const pinyinQueries = ['lw', 'sg', 'fy', 'xhs', 'lw sg'];   // 拼音首字母：论文 / 审稿 / 翻译 / 小红书
console.log(`条目数 ${N}`);
bench('检索（词）', (i) => S.run(items, queries[i % queries.length], 'relevance'));
bench('检索（拼音首字母）', (i) => S.run(items, pinyinQueries[i % pinyinQueries.length], 'relevance'));
bench('检索（带筛选）', (i) => S.run(items, queries[(i % 4) + 4], 'relevance'));
/* 粘贴进来的条目多半没有摘要：这时「字序相近」和拼音那一层要现算一段正文开头，
   得单独量一遍，免得只拿上面那组（有摘要）当成绩。 */
const bare = items.map((it) => Object.assign({}, it, { summary: '' }));
bench('检索（词，无摘要）', (i) => S.run(bare, queries[i % queries.length], 'relevance'));
bench('检索（拼音，无摘要）', (i) => S.run(bare, pinyinQueries[i % pinyinQueries.length], 'relevance'));
bench('检索（相近层，无摘要）', () => S.run(bare, '审稿论文', 'relevance'));
bench('空查询 + 按最近使用', () => S.run(items, '', 'recent'));
bench('空查询 + 按标题', () => S.run(items, '', 'title'));
bench('空查询 + 按复用次数', () => S.run(items, '', 'used'));
bench('空查询 + 按创建时间', () => S.run(items, '', 'created'));
const hits = S.run(items, '论文', 'relevance').results.length;
console.log('「论文」命中条数：', hits);
console.log('「lw」命中条数：', S.run(items, 'lw', 'relevance').results.length);
console.log('「审稿论文」（字序相近）命中条数：', S.run(items, '审稿论文', 'relevance').results.length, S.run(items, '审稿论文', 'relevance').mode);
