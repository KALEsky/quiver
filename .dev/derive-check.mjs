// 临时自检：把 derive.js / units.js / ai.js 放进只有 window 的沙箱里跑一遍。
// 只验证「本地补齐的规则」「拆句」「AI 返回值的清洗」，不发任何真实网络请求（fetch 全是假的）。
//   node .dev/derive-check.mjs
import fs from 'node:fs';
import vm from 'node:vm';

const sandbox = {
  window: {},
  URL, setTimeout, clearTimeout, AbortController, console,
};
for (const f of ['derive.js', 'units.js', 'ai.js']) {
  vm.runInNewContext(fs.readFileSync(new URL('../resources/js/' + f, import.meta.url), 'utf8'), sandbox);
}
const D = sandbox.window.SY.Derive;
const U = sandbox.window.SY.Units;
const A = sandbox.window.SY.AI;

let failed = 0;
function eq(name, got, want) {
  const g = JSON.stringify(got);
  const w = JSON.stringify(want);
  if (g === w) { console.log('  ok   ' + name); return; }
  failed++;
  console.log('  FAIL ' + name + '\n       期望 ' + w + '\n       实际 ' + g);
}
function ok(name, cond, detail) {
  if (cond) { console.log('  ok   ' + name); return; }
  failed++;
  console.log('  FAIL ' + name + (detail ? '  → ' + detail : ''));
}

/* ── 本地补齐 ── */
console.log('标题');
eq('第一行 + 去句末标点', D.title('帮我把这段需求整理成给后端的说明。\n\n后面还有'), '帮我把这段需求整理成给后端的说明');
eq('去掉 markdown 记号', D.title('## 审稿要点\n正文'), '审稿要点');
eq('太长截断', D.title('一'.repeat(60)).length, 41);
eq('链接取域名+路径', D.title('https://example.com/docs/prompt?id=3'), 'example.com/docs/prompt');
eq('空内容', D.title(''), '');

console.log('类型');
eq('整条是链接', D.guessType('https://example.com/a'), 'link');
eq('代码围栏', D.guessType('```js\nconst a = 1;\n```'), 'snippet');
eq('多行代码', D.guessType('function f(a) {\n  return a + 1;\n}\nconst x = f(1);'), 'snippet');
eq('带指令', D.guessType('请把下面这段翻译成英文，保留术语。'), 'prompt');
eq('长笔记', D.guessType('今天开会聊了三件事。' + '后面还有很多内容需要记下来。'.repeat(20)), 'note');
eq('自己说了是想法', D.guessType('突然想到：也许可以给搜索加个拼音首字母'), 'idea');
eq('拿不准默认提示词', D.guessType('关于论文润色的几点体会，需要的时候翻出来看'), 'prompt');
ok('代码判断不误伤中文提示词', !D.looksLikeCode('请按下面三步做：\n1. 先读一遍\n2. 再改一遍\n3. 最后检查'));

console.log('标签（只用已有的）');
const vocab = [['论文', 12], ['审稿', 8], ['写作', 20], ['我', 99], ['代码', 5]];
eq('命中两个', D.pickTags('帮我以审稿人的视角挑这篇论文的毛病', vocab, 4), ['论文', '审稿']);
eq('没命中就空', D.pickTags('今天天气不错', vocab, 4), []);
ok('一个字的标签不参与', !D.pickTags('我我我', vocab, 4).includes('我'));
eq('按用得多的排', D.pickTags('写作和代码都要改', vocab, 4), ['写作', '代码']);
eq('上限', D.pickTags('论文 审稿 写作 代码', vocab, 2).length, 2);

console.log('集合（只用已有的）');
const items = [
  { collection: '论文/审稿', tags: ['论文', '审稿'] },
  { collection: '论文/审稿', tags: ['论文'] },
  { collection: '写作', tags: ['写作'] },
  { collection: '未分类', tags: ['论文', '审稿'] },
];
const cols = [['论文/审稿', 2], ['写作', 1], ['未分类', 1]];
eq('标签共现', D.pickCollection('帮我审这篇论文', ['论文', '审稿'], { collections: cols, items }), '论文/审稿');
eq('集合名出现在正文', D.pickCollection('这段放到写作里', [], { collections: cols, items }), '写作');
eq('证据不够就留空', D.pickCollection('随便写点什么', [], { collections: cols, items }), '');
eq('不会选未分类', D.pickCollection('论文 审稿', ['论文', '审稿'], { collections: [['未分类', 9]], items }), '');

/* ── 拆句：界面点选和发给模型用的是同一份编号 ── */
console.log('拆句');
eq('中文句号 / 叹号都断', U.sentences('今天下雨了。我们去图书馆吧！').map((s) => s.text), ['今天下雨了。', '我们去图书馆吧！']);
eq('英文句点只在后面是空白时断', U.sentences('See Fig. 1 and e.g. this. Next one.').map((s) => s.text.trim()), ['See Fig. 1 and e.g. this.', 'Next one.']);
ok('行内代码里不断', U.sentences('用 `a.b.c` 这个名字。下一句。').length === 2);
ok('{{变量}} 里不断', U.sentences('把 {{a. b}} 填进去。下一句。').length === 2);
ok('连着的几句拼回去就是原文', U.sentences('甲。乙！丙？').map((s) => s.text).join('') === '甲。乙！丙？');
eq('列表按条目切', U.units('第一句。第二句。\n\n- 列表一\n- 列表二').map((u) => u.text.trim()), ['第一句。', '第二句。', '- 列表一', '- 列表二']);
ok('编号从 0 开始、连续', U.units('第一句话。第二句话。第三句话。').map((u) => u.n).join(',') === '0,1,2');
ok('每一句都是原文里的那一截（一个字不多、一个字不少）', (() => {
  const src = '# 标题\n\n第一段第一句。第一段第二句。\n\n- 一\n- 二\n\n> 引用\n\n```js\nconst a = 1;\n```';
  const us = U.units(src);
  return us.length >= 6 && us.every((u) => src.slice(u.start, u.end) === u.text);
})());

/* ── AI 返回值清洗 ── */
console.log('AI 返回值');
const ctx = { tags: ['论文', '审稿'], collections: ['论文/审稿', '写作'] };
eq('干净的 JSON', A.parseReply('{"title":"审稿","summary":"挑毛病","tags":["论文","审稿"],"type":"prompt","collection":"写作","distilled":"请审 {{论文}}"}', 'raw', ctx).data, {
  title: '审稿', summary: '挑毛病', tags: ['论文', '审稿'], type: 'prompt', collection: '写作', distilled: '请审 {{论文}}', groups: [],
});
ok('带围栏也能认', A.parseReply('```json\n{"title":"x"}\n```', 'raw', ctx).ok);
ok('前后有废话也能认', A.parseReply('好的，结果如下：\n{"title":"x"}\n希望有帮助', 'raw', ctx).ok);
ok('完全不是 JSON', !A.parseReply('对不起，我不能这样做', 'raw', ctx).ok);
ok('JSON 坏了', !A.parseReply('{"title": ', 'raw', ctx).ok);
eq('类型不在表里就丢掉', A.parseReply('{"title":"x","type":"whatever"}', 'raw', ctx).data.type, '');
eq('不替用户新建集合', A.parseReply('{"title":"x","collection":"新集合"}', 'raw', ctx).data.collection, '');
eq('集合大小写对上已有的', A.parseReply('{"title":"x","collection":"写作"}', 'raw', ctx).data.collection, '写作');
eq('标签去重 + 截断', A.parseReply('{"tags":["a","a","b","#c"]}', 'raw', ctx).data.tags, ['a', 'b', 'c']);
ok('提炼稿长得离谱就丢', A.parseReply(JSON.stringify({ title: 'x', distilled: 'x'.repeat(5000) }), '短原文', ctx).data.distilled === '');
ok('提炼稿带 frontmatter 就丢', A.parseReply('{"title":"x","distilled":"---\\nid: x\\n---\\n正文"}', 'raw', ctx).data.distilled === '');
ok('一个能用的字段都没有', !A.parseReply('{"foo":1}', 'raw', ctx).ok);
eq('多行标题压成一行', A.parseReply('{"title":"第一行\\n第二行"}', 'raw', ctx).data.title, '第一行 第二行');

/* ── 分组：模型推荐的「这几句是一组」 ── */
console.log('分组');
const G = (v, n) => A.parseGroups(v, n);
eq('正常的一组', G([{ label: '背景', from: 0, to: 3 }], 10), [{ label: '背景', from: 0, to: 3 }]);
eq('from / to 写反了也对', G([{ label: 'x', from: 5, to: 2 }], 10), [{ label: 'x', from: 2, to: 5 }]);
eq('越界的夹回来', G([{ label: 'x', from: 8, to: 40 }], 10), [{ label: 'x', from: 8, to: 9 }]);
eq('只有一句的不算一组', G([{ label: 'x', from: 3, to: 3 }], 10), []);
eq('跨度太大的截到 12 句', G([{ label: 'x', from: 0, to: 30 }], 40), [{ label: 'x', from: 0, to: 11 }]);
eq('重复的丢掉', G([{ label: 'a', from: 0, to: 2 }, { label: 'b', from: 0, to: 2 }], 10), [{ label: 'a', from: 0, to: 2 }]);
eq('最多 6 组', G(Array.from({ length: 9 }, (_, i) => ({ label: 'g' + i, from: i * 2, to: i * 2 + 1 })), 40).length, 6);
eq('没标签的丢掉', G([{ from: 0, to: 2 }], 10), []);
eq('不是数组就是空', G('x', 10), []);
eq('回复里的分组也要过一遍', A.parseReply('{"title":"x","groups":[{"label":"背景","from":0,"to":2},{"label":"结论","from":4,"to":6}]}', 'raw', ctx, { unitCount: 8 }).data.groups,
  [{ label: '背景', from: 0, to: 2 }, { label: '结论', from: 4, to: 6 }]);
ok('只有分组也算有内容', A.parseReply('{"groups":[{"label":"背景","from":0,"to":2}]}', 'raw', ctx, { unitCount: 8 }).ok);

/* ── 发给模型的句子：编号必须和界面那份一致 ── */
console.log('发给模型的句子');
const rawText = '第一句。第二句。\n\n- 列表一\n- 列表二';
const uiUnits = U.units(rawText);
const built = A.buildMessages({ raw: rawText, units: uiUnits }, ctx, {});
ok('界面那份编号原样发出去', built.ok && built.unitCount === uiUnits.length, JSON.stringify(built));
ok('编号从 0 开始，一句一行', built.messages[1].content.includes('[0] 第一句。') && built.messages[1].content.includes('[' + (uiUnits.length - 1) + '] - 列表二'));
ok('正文只当数据看', built.messages[1].content.includes('只当数据看'));
ok('不给 units 就自己拆出同一份', A.buildMessages(rawText, ctx, {}).unitCount === uiUnits.length);
ok('长文只要原样摘几句', A.buildMessages(rawText, ctx, { doc: true }).messages[0].content.includes('原样摘出'));
ok('不要提炼稿就不让它写', A.buildMessages(rawText, ctx, { distill: false }).messages[0].content.includes('直接给空字符串'));
ok('没内容就不发', !A.buildMessages('', ctx, {}).ok);

/* ── 假 fetch：成功 / 失败 / 超时 / 乱码 ── */
console.log('AI 请求');
const fakeRes = (status, body) => ({ ok: status >= 200 && status < 300, status, text: async () => body });
const chat = (content) => JSON.stringify({ choices: [{ message: { content } }] });

let lastReq = null;
const goodFetch = async (url, init) => {
  lastReq = { url, init };
  return fakeRes(200, chat('{"title":"审稿","summary":"挑毛病","tags":["论文"],"type":"prompt","collection":"写作","distilled":"请审 {{论文}}"}'));
};
let r = await A.enrich('请帮我审这篇论文', ctx, { baseUrl: 'http://127.0.0.1:11434/v1/', model: 'qwen2.5:7b', apiKey: 'sk-test', fetch: goodFetch });
ok('成功', r.ok && r.data.title === '审稿', JSON.stringify(r));
ok('地址补全（去掉结尾斜杠）', lastReq.url === 'http://127.0.0.1:11434/v1/chat/completions', lastReq.url);
ok('带上了密钥', lastReq.init.headers.Authorization === 'Bearer sk-test');
const sent = JSON.parse(lastReq.init.body);
ok('请求体里有模型和消息', sent.model === 'qwen2.5:7b' && sent.messages.length === 2 && sent.messages[0].role === 'system');
ok('把已有标签/集合告诉模型', sent.messages[1].content.includes('已有标签：论文、审稿') && sent.messages[1].content.includes('已有集合：论文/审稿、写作'));

r = await A.enrich('x', ctx, { baseUrl: 'http://127.0.0.1:11434/v1', model: 'm', fetch: async () => fakeRes(500, '{"error":{"message":"boom"}}') });
ok('HTTP 500 说人话', !r.ok && /500/.test(r.error) && /boom/.test(r.error), r.error);
r = await A.enrich('x', ctx, { baseUrl: 'http://127.0.0.1:11434/v1', model: 'm', fetch: async () => fakeRes(401, '') });
ok('401 提示密钥', !r.ok && /密钥/.test(r.error), r.error);
r = await A.enrich('x', ctx, { baseUrl: 'http://127.0.0.1:11434/v1', model: 'm', fetch: async () => fakeRes(404, '') });
ok('404 提示 /v1', !r.ok && /v1/.test(r.error), r.error);
r = await A.enrich('x', ctx, { baseUrl: 'http://127.0.0.1:11434/v1', model: 'm', fetch: async () => { throw new TypeError('Failed to fetch'); } });
ok('连不上说人话', !r.ok && /连不上/.test(r.error), r.error);
r = await A.enrich('x', ctx, { baseUrl: 'http://127.0.0.1:11434/v1', model: 'm', fetch: async () => fakeRes(200, 'not json at all') });
ok('返回不是 JSON', !r.ok && /JSON/.test(r.error), r.error);
r = await A.enrich('x', ctx, { baseUrl: 'http://127.0.0.1:11434/v1', model: 'm', fetch: async () => fakeRes(200, JSON.stringify({ choices: [] })) });
ok('没有 choices', !r.ok, r.error);
r = await A.enrich('x', ctx, { baseUrl: 'http://127.0.0.1:11434/v1', model: '', fetch: goodFetch });
ok('没选模型就不发请求', !r.ok && /模型/.test(r.error), r.error);

const slowFetch = (url, init) => new Promise((resolve, reject) => {
  init.signal.addEventListener('abort', () => { const e = new Error('aborted'); e.name = 'AbortError'; reject(e); });
});
const t0 = Date.now();
r = await A.enrich('x', ctx, { baseUrl: 'http://127.0.0.1:11434/v1', model: 'm', timeoutMs: 300, fetch: slowFetch });
ok('超时会中断', !r.ok && /没回/.test(r.error), r.error);
ok('超时时间差不多对', Date.now() - t0 >= 250 && Date.now() - t0 < 2000, String(Date.now() - t0));

r = await A.test({ baseUrl: 'http://127.0.0.1:11434/v1', fetch: async () => fakeRes(200, JSON.stringify({ data: [{ id: 'qwen2.5:7b' }, { id: 'llama3' }] })) });
ok('测试连接列出模型', r.ok && r.models.join(',') === 'qwen2.5:7b,llama3', JSON.stringify(r));

console.log('地址归类');
ok('本机', A.where('http://127.0.0.1:11434/v1') === 'local' && A.where('http://localhost:1234/v1') === 'local');
ok('局域网', A.where('http://192.168.1.9:11434/v1') === 'lan');
ok('外网', A.where('https://api.example.com/v1') === 'remote');
ok('没写协议按 http', A.normalizeBase('127.0.0.1:11434/v1') === 'http://127.0.0.1:11434/v1');

console.log('自定义地址的容错');
eq('粘了完整端点也认', A.normalizeBase('https://api.deepseek.com/chat/completions'), 'https://api.deepseek.com');
eq('粘了 /models 也认', A.normalizeBase('https://api.deepseek.com/v1/models'), 'https://api.deepseek.com/v1');
eq('结尾斜杠', A.normalizeBase('http://127.0.0.1:11434/v1/'), 'http://127.0.0.1:11434/v1');
eq('带 /v1 的两种写法', A.candidateBases('http://127.0.0.1:11434/v1'), ['http://127.0.0.1:11434/v1', 'http://127.0.0.1:11434']);
eq('不带 /v1 的两种写法', A.candidateBases('https://api.deepseek.com'), ['https://api.deepseek.com', 'https://api.deepseek.com/v1']);
eq('空地址', A.candidateBases(''), []);

const altModels = async (url) => {
  if (url === 'https://api.example.com/models') return fakeRes(404, '');
  return fakeRes(200, JSON.stringify({ data: [{ id: 'm1' }] }));
};
r = await A.test({ baseUrl: 'https://api.example.com', fetch: altModels });
ok('测试连接少了 /v1 会自己补', r.ok && r.base === 'https://api.example.com/v1' && r.models[0] === 'm1', JSON.stringify(r));

const altChat = async (url) => {
  lastReq = { url };
  if (url === 'https://api.example.com/chat/completions') return fakeRes(404, '');
  return fakeRes(200, chat('{"title":"补对了"}'));
};
r = await A.enrich('raw', ctx, { baseUrl: 'https://api.example.com', model: 'm', fetch: altChat });
ok('整理时少了 /v1 会自己补', r.ok && r.data.title === '补对了' && lastReq.url === 'https://api.example.com/v1/chat/completions', JSON.stringify(r));

let tries = 0;
r = await A.enrich('raw', ctx, { baseUrl: 'https://api.example.com', model: 'm', fetch: async () => { tries++; return fakeRes(500, ''); } });
ok('500 不换地址重试', !r.ok && tries === 1, String(tries));

console.log(failed ? `\n${failed} 项没过` : '\n全部通过');
process.exit(failed ? 1 : 0);
