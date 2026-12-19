// 往 dev 临时库（.dev/work/app/锦囊/items）里灌 N 条合成条目，用来量启动耗时。
// 用法：先 node .dev/server.mjs，再 node .dev/gen-vault.mjs 10000，然后在内置浏览器里打开
//       http://127.0.0.1:5173/ 量「导航开始 → 列表第一行出现」。
// 量完还原：curl -X POST http://127.0.0.1:5173/__dev/reset
// 冷启动要先删掉索引缓存：rm .dev/work/app/锦囊/.shiyi/index.json
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ITEMS = path.join(HERE, 'work', 'app', '锦囊', 'items');
const N = Number(process.argv[2] || 10000);

let s = 20261211;
const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));

const CROCK = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const ulid = (i) => {
  let t = Date.parse('2026-01-01T00:00:00.000Z') + i * 1000;
  let time = '';
  for (let k = 0; k < 10; k++) { time = CROCK[t % 32] + time; t = Math.floor(t / 32); }
  let rand = '';
  for (let k = 0; k < 16; k++) rand += CROCK[Math.floor(rnd() * 32)];
  return time + rand;
};

const words = ['论文', '审稿', '改写', '翻译', '语气', '摘要', '提纲', '录音', '待办', '会议', '纪要', '接口', '说明', '注释', '代码', '重构', '测试', '灵感', '周报', '复盘', '邮件', '英文', '口语', '读书', '笔记', '变量', '模板', '润色', '学术', '写作', '小红书', '朋友圈', '标题', '开头', '结尾', '数据', '图表', '汇报', '面试', '简历', '合同', '条款', '风险', '需求', '评审', '排期', '复盘会', '客户', '报价'];
const cols = ['写作', '科研', '代码', '灵感', '翻译', '未分类', '论文/审稿', 'English', '工作', '会议', '读书', '面试', '合同', '数据', '周报', '产品', '设计', '运营', '客服', '法务', '财务', '学习', '生活', '杂项'];
const types = ['prompt', 'note', 'link', 'snippet', 'idea'];
const sources = ['手动粘贴', '助手整理', '自己写的', '导入'];
const verbs = ['帮我', '把', '给', '用', '按', '照着'];
const tails = ['写成大众能看懂的话', '挑出最严重的三处问题', '压到 200 字以内', '改成更口语的说法', '列出可执行的下一步', '补上缺失的前提', '拆成三段', '标出需要核实的地方'];

const sentence = (n) => {
  const out = [];
  for (let i = 0; i < n; i++) out.push(pick(verbs) + pick(words) + pick(words) + '，' + pick(tails));
  return out.join('。') + '。';
};

const make = (i) => {
  const col = cols[i % cols.length];
  const withSummary = rnd() < 0.6;
  const title = `${pick(words)}${pick(words)}：${pick(tails)}`.slice(0, 34);
  const tags = Array.from({ length: int(1, 4) }, () => pick(words));
  const day = int(0, 900);
  const d = new Date(Date.parse('2026-12-11T00:00:00.000Z') - day * 86400000).toISOString();
  const lastUsed = rnd() < 0.5 ? d : '';
  const hasVars = rnd() < 0.4;
  const distilled = sentence(int(4, 12)) + (hasVars ? `\n\n材料：\n{{${pick(words)}}}\n\n要求：${pick(tails)}。` : '');
  const raw = sentence(int(6, 18));
  const fm = [
    '---',
    `id: "${ulid(i)}"`,
    `title: "${title}"`,
    withSummary ? `summary: "${pick(verbs)}${pick(words)}${pick(tails)}，${pick(words)}用得上"` : null,
    `type: ${pick(types)}`,
    `collection: "${col}"`,
    `tags: [${tags.map((t) => `"${t}"`).join(', ')}]`,
    `source: "${pick(sources)}"`,
    'lang: zh',
    `starred: ${rnd() < 0.08}`,
    `archived: ${rnd() < 0.05}`,
    `needs_review: ${rnd() < 0.12}`,
    `created_at: ${d}`,
    `updated_at: ${d}`,
    lastUsed ? `last_used_at: ${lastUsed}` : null,
    `use_count: ${int(0, 20)}`,
    '---',
    '',
    '## 提炼版',
    '',
    distilled,
    '',
    '## 原始稿',
    '',
    raw,
    '',
  ].filter((l) => l !== null).join('\n');
  return { col, name: `${String(i).padStart(5, '0')}-${pick(words)}.md`, text: fm };
};

const t0 = Date.now();
for (const c of cols) await fsp.mkdir(path.join(ITEMS, c), { recursive: true });

const jobs = Array.from({ length: N }, (_, i) => make(i));
let written = 0;
const CONC = 256;
for (let i = 0; i < jobs.length; i += CONC) {
  const slice = jobs.slice(i, i + CONC);
  await Promise.all(slice.map((j) => fsp.writeFile(path.join(ITEMS, j.col, j.name), j.text, 'utf8')));
  written += slice.length;
}
console.log(`写入 ${written} 条到 ${ITEMS}，用时 ${Date.now() - t0}ms`);
console.log('量完还原：curl -X POST http://127.0.0.1:5173/__dev/reset');
