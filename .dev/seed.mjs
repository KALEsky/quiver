/* 开发用样例库：只在 .dev/ 里生成，绝不碰用户真实的库。
   运行：node .dev/seed.mjs   （server.mjs 启动时会自动调用） */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SEED_DIR = path.join(HERE, 'seed', 'vault');

function fm(o) {
  const rows = [
    ['id', JSON.stringify(o.id)],
    ['title', JSON.stringify(o.title)],
    ['summary', JSON.stringify(o.summary || '')],
    ['type', o.type || 'prompt'],
    ['collection', JSON.stringify(o.collection || '')],
    ['tags', '[' + (o.tags || []).map((t) => JSON.stringify(t)).join(', ') + ']'],
    ['source', JSON.stringify(o.source || '')],
    ['lang', o.lang || 'zh'],
    ['starred', o.starred ? 'true' : 'false'],
    ['archived', o.archived ? 'true' : 'false'],
    ['needs_review', o.needsReview ? 'true' : 'false'],
    ['created_at', o.createdAt],
    ['updated_at', o.updatedAt || o.createdAt],
    ['last_used_at', o.lastUsedAt || ''],
    ['use_count', String(o.useCount || 0)],
  ];
  let body = `---\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n\n`;
  if (o.distilled && o.distilled.trim()) body += `## 提炼版\n\n${o.distilled.trim()}\n\n`;
  body += `## 原始稿\n\n${(o.raw || '').trim()}\n`;
  return body;
}

const days = (n) => new Date(Date.now() - n * 864e5).toISOString();

/* ───────── 长短与情境这一轮的样例 ─────────
   下面三条不是凑数用的，每一条都对应一样必须被看见的东西：
   · 长文：有目录（至少三个标题）、标题旁有「整节」可复制、列表里挂「长文」徽标
   · 超长文：正文超过 5 万字，详情分批渲染、目录能跳进还没渲染的那一批、点「编辑」前先问一句
   · 内置变量：同时有「复制时自动算的」和「要你填的」两类变量，外加一个要点了才读的剪贴板
   文字尽量写得像真会用上的东西——截图里出现的句子不该是「测试测试测试」。 */

const FILLER = [
  '把东西存下来的时候就想清楚：以后我会用什么词来找它。',
  '标题不是给现在的自己看的，是给三个月后的自己看的。',
  '摘要那一行是检索的入口，要写成你真会搜的说法。',
  '标签别超过五个，超过五个等于没打。',
  '长文先拆成节，每一节都能单独复制，才算真的能复用。',
  '短条目别逼它起标题，第一句话就是标题。',
  '一条内容只解决一件事，两件事就拆成两条。',
  '复制之前先看一眼变量填没填，填错比没填更麻烦。',
  '情境不是文件夹，是「我在做这件事时的桌面」。',
  '搜不到的时候先换个说法，别急着怀疑库坏了。',
  '严格命中和沾边的命中要分开摆，混在一起就看不出哪个是真要找的。',
  '目录只在长文里出现，三节以下正文本身就是目录。',
  '正文里的命中要能一处一处跳，不然长文里等于没标。',
  '复制永远是整篇，分批只影响看，不影响用。',
  '改错了能退回上一个版本，比什么提醒都实在。',
  '写提示词先给角色和目标，再给约束，最后才给格式。',
  '例子比形容词有用，「写得清楚点」等于没说。',
  '一次只让模型做一件事，两件事一起做必然有一件做不好。',
  '把常用的开头存成模板，省下来的时间够多写两段。',
  '不要为了归档而归档，一个月没碰过的东西先别删。',
  '待复核的东西要单独放，不然它会一直混在能用的里面。',
  '原文和提炼版要分开放：原文是你当时的话，提炼版是给以后用的。',
  '链接类的东西要记一句「它讲了什么」，不然以后不会点开。',
  '代码片段要连着「为什么这么写」一起存，不然半年后你自己也看不懂。',
  '翻译类的提示词要把语气写进去，语气是最容易丢的东西。',
  '灵感类的东西趁热存，凉了就不记得当时为什么觉得它好。',
  '周期性任务适合存成一个情境，而不是一个集合。',
  '别把「相关」和「相似」混为一谈：相似是长得像，相关是用得上。',
  '一条内容如果从来不用，问题多半出在标题和摘要上。',
  '检索慢的时候先看是不是把几千条全塞进了内存。',
];
const TOPICS = [
  '存进去的那一刻', '标题与摘要', '标签与集合', '长文怎么拆', '短条目怎么存', '变量与模板',
  '情境的用法', '检索的三层退路', '目录与跳转', '复制与复用', '版本与回退', '什么时候该归档',
];
const SUBTOPICS = ['一个常见的反例', '换个说法就通了', '边界情况', '为什么这条值得记', '可以直接抄的句式', '和上一节的关系'];
const LEADS = ['这里记一条：', '再补一句：', '换个说法：', '更具体一点：', '顺带记一句：', '另外，'];

/* 段落按固定的步长从句库里取：同一节里五句互不重复，整个种子库每次生成都一模一样。 */
function fillerPara(n, p) {
  const base = (n * 5 + p * 3) % FILLER.length;
  const pick = (k) => FILLER[(base + k * 7) % FILLER.length];
  return LEADS[p % LEADS.length] + pick(0) + pick(1) + pick(2) + pick(3) + pick(4);
}

function hugeDoc() {
  const count = (s) => s.replace(/\s+/g, '').length;
  const out = [
    '这份笔记是故意塞到六万字以上的样例，用来验证三件事：',
    '',
    '- 详情页先只渲染前面一部分，点「继续显示后面 N 段」再往下加',
    '- 目录能跳到还没渲染的那一批里（点了不能没反应）',
    '- 点「编辑」之前会先问一句，而不是把整篇塞进编辑框卡住',
    '',
    '正文本身没有意义：句子是从一个固定的句库里轮着取的，所以每次生成的种子库一模一样。',
    '',
  ];
  let n = 0;
  let chars = out.reduce((s, l) => s + count(l), 0);
  while (chars < 62000) {
    n += 1;
    const head = `## 第 ${n} 节 · ${TOPICS[(n - 1) % TOPICS.length]}`;
    out.push(head, '');
    chars += count(head);
    for (let p = 0; p < 6; p++) {
      const para = fillerPara(n, p);
      out.push(para, '');
      chars += count(para);
    }
    if (n % 3 === 0) {
      const sub = `### ${n}.1 ${SUBTOPICS[(n / 3 - 1) % SUBTOPICS.length]}`;
      out.push(sub, '');
      chars += count(sub);
      for (let p = 0; p < 2; p++) {
        const para = fillerPara(n, 6 + p);
        out.push(para, '');
        chars += count(para);
      }
    }
  }
  return out.join('\n');
}

export const ITEMS = [
  {
    id: '01J9X8K2M4N6P8Q0R2S4T6V8W0',
    file: '论文/审稿/以审稿人视角挑论文毛病.md',
    title: '以审稿人视角挑论文毛病',
    summary: '用审稿人的眼睛把论文的毛病一条条挑出来，别客气',
    type: 'prompt', collection: '论文/审稿',
    tags: ['论文', '审稿', '学术写作'],
    source: '自己写的', starred: true, useCount: 12,
    createdAt: days(0.05), updatedAt: days(0.05), lastUsedAt: days(0.02),
    distilled: `你现在是 {{venue}} 的审稿人，请以挑剔但讲道理的方式审这篇论文。

论文摘要：
{{paper_abstract}}

请按下面几块给出意见，每条都要指到具体位置：

1. 贡献是否成立（增量在哪、和已有工作比差在哪）
2. 方法是否自洽（假设、实验设计、结论是否对得上）
3. 实验是否撑得住结论（缺哪些对照、指标是否选得合理）
4. 写作问题（哪段读不懂、哪句在打太极）

> 提醒：不要写「总体来说写得不错」这种空话，每条意见都要能落到具体段落。

---

最后给一个总体判断：接收 / 小修 / 大修 / 拒稿，并说明最关键的那一条理由。`,
    raw: `你现在是顶会的审稿人，请以挑剔但讲道理的方式审这篇论文。论文摘要是：……请按下面几块给出意见：1. 贡献是否成立；2. 方法是否自洽；3. 实验是否撑得住结论；4. 写作问题。最后给一个总体判断：接收/小修/大修/拒稿，并说明最关键的那一条理由。`,
  },
  {
    id: '01J9X8K2M4N6P8Q0R2S4T6V8W1',
    file: '写作/把口语想法整理成能发给别人的话.md',
    title: '把口语想法整理成能发给别人的话',
    summary: '脑子里一堆零碎想法，理成一段别人一看就懂的说明',
    type: 'prompt', collection: '写作',
    tags: ['写作', '整理', '沟通'],
    source: '自己写的', needsReview: true, useCount: 2,
    createdAt: days(2), updatedAt: days(2),
    distilled: `我把想法零碎地说给你，你帮我整理成一段能直接发给 {{对方}} 的说明。

要求：

- 先用一句话说清「这件事是什么、为什么要做」
- 再列 3 条以内的要点，每条一行，别写长句
- 结尾给一个明确的下一步（要对方做什么）
- 不要加我没说过的事实

我的零碎想法：
{{想法}}`,
    raw: `我把想法零碎地说给你，你帮我整理成一段能直接发给别人看的说明。要求：先用一句话说清这件事是什么、为什么要做；再列 3 条以内的要点，每条一行；结尾给一个明确的下一步。不要加我没说过的事实。`,
  },
  {
    id: '01J9X8K2M4N6P8Q0R2S4T6V8W2',
    file: '代码/给一段代码写为什么这么写的注释.md',
    title: '给一段代码写「为什么这么写」的注释',
    summary: '不是解释这行干什么，而是解释当初为什么这么选',
    type: 'prompt', collection: '代码',
    tags: ['代码', '注释', '可读性'],
    source: '自己写的', useCount: 5,
    createdAt: days(18), updatedAt: days(6), lastUsedAt: days(4),
    distilled: `给下面这段代码补注释，但只写「为什么」，不写「是什么」。

规则：

- 变量名、函数名已经能说明的，一律不注
- 只在下面三种地方写：取舍（为什么不用另一种写法）、坑（哪里容易改错）、外部约束（为什么必须这么写）
- 每条注释不超过一行，能删掉就删掉

代码：

\`\`\`js
{{code}}
\`\`\``,
    raw: `给下面这段代码补注释，但只写「为什么」，不写「是什么」。规则：变量名函数名已经能说明的不注；只在取舍、坑、外部约束三种地方写；每条不超过一行。代码：……`,
  },
  {
    id: '01J9X8K2M4N6P8Q0R2S4T6V8W3',
    file: '翻译/中英互译但保留语气.md',
    title: '中英互译但保留语气',
    summary: '翻译时别把人的语气磨平，书面语和口语要分得开',
    type: 'prompt', collection: '翻译',
    tags: ['翻译', '语气', '英语'],
    source: 'https://example.com/prompt-notes',
    lang: 'zh', useCount: 8,
    createdAt: days(25), updatedAt: days(9), lastUsedAt: days(2),
    distilled: `把下面这段翻译成 {{目标语言}}，但要保住原文的语气。

- 原文是书面还是口语，译文就保持同样的松紧
- 别为了通顺把「其实」「说白了」这类词删掉
- 拿不准的专有名词保留原文，并在括号里给一个译法

原文：
{{原文}}

参考：[语气词对照表](https://example.com/tone-guide)`,
    raw: `把下面这段翻译成英文，但要保住原文的语气。原文是书面还是口语，译文就保持同样的松紧；别为了通顺把「其实」「说白了」这类词删掉；拿不准的专有名词保留原文。`,
  },
  {
    id: '01J9X8K2M4N6P8Q0R2S4T6V8W4',
    file: '灵感/周末项目：把会议录音变成待办.md',
    title: '周末项目：把会议录音变成待办',
    summary: '录音转写完一堆废话，先抽待办再抽决定',
    type: 'idea', collection: '灵感',
    tags: ['灵感', '效率'],
    source: '和朋友聊天', needsReview: true,
    createdAt: days(1), updatedAt: days(1),
    distilled: `先把转写稿里「谁在什么时候要做什么」抽成待办，再把「已经拍板的决定」单独列一节。

- 待办要带负责人和截止时间，没有就写「待定」
- 决定只写结论，不写讨论过程
- 讨论没结论的，标成「悬而未决」`,
    raw: `周末可以试试：录音转写完一堆废话，先抽待办再抽决定。待办带负责人和截止时间，决定只写结论。`,
  },
  {
    id: '01J9X8K2M4N6P8Q0R2S4T6V8W5',
    file: '链接/一篇讲提示词工程的长文.md',
    title: '一篇讲提示词工程的长文',
    summary: '把「把话说清楚」这件事讲得挺系统，值得回头再读',
    type: 'link', collection: '链接',
    tags: ['提示词', '阅读'],
    source: 'https://example.com/prompt-engineering-101',
    archived: true, useCount: 1,
    createdAt: days(60), updatedAt: days(30),
    distilled: `核心观点：好提示词不是咒语，是把「我要什么」写到对方不用猜。

- 先给角色和目标，再给约束，最后给输出格式
- 例子比形容词有用
- 一次只让模型做一件事`,
    raw: `https://example.com/prompt-engineering-101 —— 讲提示词工程的长文。`,
  },
  {
    id: '01J9X8K2M4N6P8Q0R2S4T6V8W6',
    file: '代码/查最近 7 天没被访问过的条目.md',
    title: '查最近 7 天没被访问过的条目',
    summary: '一段能直接粘进终端的 SQL，用来找该归档的东西',
    type: 'snippet', collection: '代码',
    tags: ['代码', 'SQL'],
    source: '自己写的', useCount: 3,
    createdAt: days(12), updatedAt: days(12), lastUsedAt: days(11),
    distilled: `\`\`\`sql
SELECT id, title, last_used_at
FROM items
WHERE last_used_at IS NULL
   OR last_used_at < datetime('now', '-7 days')
ORDER BY last_used_at IS NULL DESC, last_used_at ASC;
\`\`\`

配合「归档」视图用：查出来的东西先别删，归档一个月后再看。`,
    raw: `SELECT id, title, last_used_at FROM items WHERE last_used_at IS NULL OR last_used_at < datetime('now','-7 days') ORDER BY last_used_at IS NULL DESC, last_used_at ASC;`,
  },
  {
    id: '01J9X8K2M4N6P8Q0R2S4T6V8W7',
    file: '还没想好标题的一条.md',
    title: '还没想好标题的一条',
    summary: '',
    type: 'note', collection: '',
    tags: [],
    source: '粘贴',
    createdAt: days(0.2), updatedAt: days(0.2),
    distilled: '',
    raw: `今天看到一句话，记下来免得忘了：\n\n「你缺的不是更好的工具，是把已经有的东西用完的耐心。」\n\n（还没想好这条以后放哪儿）`,
  },
  {
    id: '01J9X8K2M4N6P8Q0R2S4T6V8W8',
    file: '灵感/一个特别特别长的标题用来测试列表里到底会怎么截断显示不要撑破布局.md',
    title: '一个特别特别长的标题用来测试列表里到底会怎么截断显示不要撑破布局',
    summary: '这条的标题故意写得很长，用来看列表和详情里会不会炸掉',
    type: 'idea', collection: '灵感',
    tags: ['测试'],
    source: '测试', starred: true,
    createdAt: days(5), updatedAt: days(5),
    distilled: `标题很长的时候，列表应该只显示一行并且省略号收尾，详情里可以完整换行显示。`,
    raw: `标题很长的时候，列表应该只显示一行并且省略号收尾。`,
  },
  {
    id: '01J9X8K2M4N6P8Q0R2S4T6V8W9',
    file: 'English/rewrite-a-reject-email.md',
    title: 'Rewrite a rejection email so it stays polite',
    summary: 'Say no without sounding like a robot',
    type: 'prompt', collection: 'English',
    tags: ['writing', 'email'],
    source: 'own', lang: 'en', useCount: 4,
    createdAt: days(15), updatedAt: days(15), lastUsedAt: days(7),
    distilled: `Rewrite the draft below into a polite decline.

- Keep it under {{words}} words
- Open with thanks, not with an apology
- Say no once, clearly, in the second paragraph
- Close with something concrete you can offer instead

Draft:
{{draft}}`,
    raw: `Rewrite the draft below into a polite decline. Keep it short, open with thanks, say no once clearly, close with something concrete you can offer.`,
  },
  {
    id: '01J9X8K2M4N6P8Q0R2S4T6V8WB',
    file: '论文/写作/把一段材料改写成引言（长文模板）.md',
    title: '把一段材料改写成引言（长文模板）',
    summary: '给一段零散材料，按「背景—缺口—做法—结果—贡献」五节改写成能直接用的引言',
    type: 'prompt', collection: '论文/写作',
    tags: ['论文', '写作', '引言', '学术写作'],
    source: '自己写的', useCount: 6,
    createdAt: days(7), updatedAt: days(3), lastUsedAt: days(1),
    distilled: `你要把下面这段零散材料，改写成一段能直接放进论文的引言。

材料：
{{材料}}

改写时按下面五节来写。每一节有它自己的任务，别把五节写成五段同样的话。

## 一、背景：读者现在知道什么

这一节的任务是让读者站到你出发的地方，而不是从零开始。

- 先写领域里已经确定的事，一两句话够，别写成综述
- 再写这件事为什么值得做（代价、频率、后果），用具体的数或场景，不用形容词
- 最后一句把话题收到「所以大家现在都怎么做」，给下一节留口子

### 1.1 什么时候可以省掉背景

如果你的读者就是做这件事的人（方法类论文、或者投的是专题会议），背景压到两句：一句说现状，一句说现状不够。写多了会被审稿人当成凑字数。

### 1.2 背景写多长算够

一个粗略的标尺：背景占整段引言的四分之一以内。超过一半，读者读完还不知道你要干什么。

## 二、缺口：已有的做法卡在哪

这一节是整段引言的支点。缺口写不具体，后面的做法就立不住。

- 缺口要落在具体哪一步：不是「现有方法不好」，而是「现有方法在 X 这一步会 Y」
- 说明这个缺口为什么不是小毛病：会漏掉什么、会多花多少、会让谁做不了决定
- 如果已有工作其实解决了一部分，就承认它，再说你补的是哪一块——比假装没人做过更可信

### 2.1 不要把缺口写成「没人做过」

「据我们所知，这是第一个……」这种句子在审稿人眼里很危险。真的没有人做过吗？前人做过但是没这么叫、没发在你会看的地方，都算做过。

稳妥的写法是：把已有工作按「解决到哪一步」分两类，然后指出第二类停在哪里。

## 三、做法：你打算怎么补

这一节只回答一个问题：你的做法怎么把上面那个缺口堵上。

1. 一句话说出核心想法（不是方法名，是想法本身）
2. 再说它为什么能堵上——对应缺口里的哪一步
3. 最后交代代价：多花多少计算、多了哪一步人工、需要什么前提

不要在这里展开细节，细节留给方法那一节。引言里的做法只要让读者相信「这条路走得通」。

## 四、结果：补完之后好在哪

只写和缺口直接对应的改进，数字要带条件（数据集、对比对象、指标）。

- 至少给一个能体现「缺口被堵上」的结果，而不是只给总体指标
- 负结果也写一句：在什么情况下你的做法不占优。审稿人对这种句子印象很好
- 别在这里解释结果为什么好，那是讨论的事

## 五、贡献：读者为什么要记住这篇

一到三条，每条一行，动词开头。

> 贡献不是「我们提出了 X」，而是「X 让 Y 这件事从做不到变成做得到」。

## 六、三种最常见的写坏的样子

### 6.1 通篇在夸自己的方法

每一节都在说「我们的方法很好」，读者读完只知道你很自信，不知道问题在哪。把夸自己的话删掉，换成「这一步以前怎么做、现在怎么做」。

### 6.2 缺口和方法对不上

缺口说的是「慢」，方法解决的是「不准」。这种错位审稿人一眼就能看出来。改法很笨但有效：把缺口那句话里的动词抄下来，看你的做法是不是正好作用在那个动词上。

### 6.3 结果只有总体指标

总体指标好看，但看不出缺口被堵上了。补一个「专门看那一类样本」的切片结果，哪怕数字没那么好看。

## 七、给不同体裁的变体

### 7.1 短文与扩展摘要

五节压成三段：背景和缺口合成一段，做法一段，结果和贡献合成一段。字数砍掉一半，顺序别动。

### 7.2 综述里的引言

综述的「缺口」不是某一步做不了，而是「这几条线还没人把它们放在一起看」。做法那一节改成「本文按什么线索组织」，结果那一节直接删掉。

## 交稿前自查

- 五节是不是各干各的事，有没有哪两节在说同一件事
- 缺口那一节能不能指着某一步说「就是这里」
- 有没有形容词在替数字干活（「显著提升」不如「提升 4.2 个点」）
- 背景有没有超过四分之一
- 读完最后一句，读者能不能说出「这篇要解决什么」

改写好之后直接把引言给我，不要解释你为什么这么写。`,
    raw: `把下面这段零散材料改写成一段能直接放进论文的引言，按背景、缺口、做法、结果、贡献五节来写，每一节各干各的事。材料：……`,
  },
  {
    id: '01J9X8K2M4N6P8Q0R2S4T6V8WC',
    file: '链接/一份很长的调研笔记汇总（超长示例）.md',
    title: '一份很长的调研笔记汇总（超长示例）',
    summary: '故意塞到六万字以上，用来看长文分批渲染、目录跳转和「超长」编辑保护',
    type: 'note', collection: '链接',
    tags: ['测试', '长文'],
    source: '测试',
    createdAt: days(9), updatedAt: days(9),
    distilled: hugeDoc(),
    raw: '（这条的原始稿就是正文本身，这里只留一句说明，免得「原始稿」页签空着。）',
  },
  {
    id: '01J9X8K2M4N6P8Q0R2S4T6V8WD',
    file: '写作/晨间写作开场（内置变量示例）.md',
    title: '晨间写作开场',
    summary: '每天早上打开就能写：日期、星期、时间自动填好，剪贴板里的东西要你点一下才读',
    type: 'prompt', collection: '写作',
    tags: ['写作', '日记'],
    source: '自己写的', useCount: 9,
    createdAt: days(4), updatedAt: days(4), lastUsedAt: days(0.3),
    distilled: `今天是 {{日期}}（{{星期}}），现在 {{时间}}。

我今天想写的是：{{今天想写的事}}

请按下面的方式陪我写：

1. 先用两句话把我上面那句话展开成一段，别急着给建议
2. 问我一个具体的问题（不要问「你感觉怎么样」这种）
3. 如果下面有内容，就先帮我把它整理成要点；没有就跳过这一步：

{{剪贴板}}

写完之后，在最后一行写上「写于 {{日期时间}}」。`,
    raw: `每天早上打开就能写的一段开场白：日期、星期、时间自动填好，剪贴板里的东西要点了才读。`,
  },
  {
    /* 「AI 给的一篇方案」长什么样：有标题层级、有表格、有引用、有分隔线，正文本身就是要复用的东西。
       这条故意不写提炼稿——它考的是「从原文里挑几段存成提炼版」这条路走不走得通。 */
    id: '01J9X8K2M4N6P8Q0R2S4T6V8WE',
    file: '方案/检索评测方案（AI 输出示例）.md',
    title: '检索评测方案（AI 输出示例）',
    summary: '',
    type: 'doc', collection: '方案',
    tags: ['评测', '检索', '方案'],
    source: 'AI 输出',
    createdAt: days(1.2), updatedAt: days(1.2),
    raw: `# 检索评测方案

这份方案回答一个问题：我们怎么知道新版本的检索到底比旧版本好。下面的指标、数据集和流程都是为这个判断服务的，任何一项拿掉，结论都会变得不可信。

## 一、目标与范围

这次只评「检索」这一段：从用户输入一句话，到系统给出候选条目为止。排序、重写、生成都不在范围内。

> 范围收窄不是偷懒。检索之外的环节一旦混进来，指标变差时就没法判断是哪一环出的问题。

## 二、指标定义

| 指标 | 定义 | 为什么要看它 |
| --- | --- | --- |
| 命中率@10 | 前 10 条里至少有一条是用户后来真正用过的 | 衡量「找得到吗」 |
| 平均名次 | 被用过的那条排在第几位 | 衡量「找得快吗」 |
| 零结果率 | 一条都没返回的查询占比 | 衡量「会不会空手而归」 |
| 误用率 | 被复制走但后来没再用的比例 | 衡量「是不是在骗人」 |

四个指标要一起看：只看命中率，排序好坏看不出来；只看平均名次，零结果的那部分会被悄悄平均掉。

## 三、数据集与切分

1. 从最近三个月的真实查询里抽 400 条
2. 每条查询记下「当时真正被用掉的那几条」
3. 按查询类型分层：短词、长句、带标签、带集合

### 3.1 切分方式

按时间切：前两个月做调参，后一个月只做最终评测。随机切会把同一周的相似查询分到两边，结论会虚高。

### 3.2 泄漏检查

评测集里的任何一条查询，都不能出现在调参集里；同一天里的重复查询只留一条。

---

## 四、实验流程

1. 冻结旧版本，给它一个编号 \`v1\`
2. 新版本跑同一批查询，记为 \`v2\`
3. 两边都用同一套日志，不允许中途换日志格式
4. 跑完先看整体，再看四个分层

每一步都留一份原始输出（CSV），不要只留汇总数字：汇总数字没法回答「哪一类变差了」。

## 五、风险与取舍

| 风险 | 会发生什么 | 怎么办 |
| --- | --- | --- |
| 样本太少 | 400 条里某一类只有十几条，结论不稳 | 分层结果只做参考，不做结论 |
| 标注有偏 | 「被用过」不等于「是对的」 | 抽 50 条人工复核 |
| 指标被优化 | 为了指标好看而改排序规则 | 评测期间不改线上逻辑 |

## 六、交付物

- 一份能复跑的脚本：输入日志，输出四个指标
- 一张分层对照表：v1 与 v2 在四类查询上的差别
- 一段结论：哪一类变好了、哪一类变差了、建议先上还是先不上`,
  },
];

/* 一条没有 frontmatter 的坏文件，用来验证「待修复」 */
const BROKEN = {
  file: '坏掉的条目.md',
  text: `这条没有 frontmatter，是从别处直接粘进来的。

## 提炼版

所以它应该出现在「待修复」里，而不是正常列表里。

## 原始稿

没有 frontmatter 的文件。
`,
};

/* 回收站里的一条 */
const TRASHED = {
  id: '01J9X8K2M4N6P8Q0R2S4T6V8WA',
  title: '已经删掉的一条',
  summary: '删掉的东西还会在这里躺 30 天',
  type: 'note', collection: '',
  tags: ['测试'],
  source: '测试',
  createdAt: days(20), updatedAt: days(20),
  distilled: '这条已经被移进回收站，用来验证回收站视图和恢复。',
  raw: '这条已经被移进回收站。',
};

/* 第一条的两个历史版本 */
const VERSIONS = [
  {
    id: '01J9X8K2M4N6P8Q0R2S4T6V8W0',
    name: '2026-11-20T09-15-00-000Z.md',
    text: fm({
      ...ITEMS[0],
      distilled: `你现在是审稿人，请挑这篇论文的毛病。

论文摘要：
{{paper_abstract}}

请给出意见：贡献是否成立、方法是否自洽、实验是否撑得住结论。

最后给一个总体判断。`,
      updatedAt: days(20),
    }),
  },
  {
    id: '01J9X8K2M4N6P8Q0R2S4T6V8W0',
    name: '2026-12-02T21-40-12-000Z.md',
    text: fm({
      ...ITEMS[0],
      distilled: `你现在是 {{venue}} 的审稿人，请以挑剔但讲道理的方式审这篇论文。

论文摘要：
{{paper_abstract}}

请按下面几块给出意见，每条都要指到具体位置：

1. 贡献是否成立
2. 方法是否自洽
3. 实验是否撑得住结论
4. 写作问题

最后给一个总体判断：接收 / 小修 / 大修 / 拒稿。`,
      updatedAt: days(8),
    }),
  },
];

/* 种子库自带的情境：三个正好覆盖情境能存的三种东西——
   查询串里的筛选令牌（tag:）、长度令牌（is:long）、以及一个不是「全部条目」的视图。
   真实的库第一次打开时没有这个文件，「没有情境」那条路另外单独验。 */
const CONTEXTS = [
  { id: '01J9X8K2M4N6P8Q0R2S4T6V8C0', name: '写论文', query: 'tag:论文', sortBy: 'recent', view: 'all', createdAt: days(3) },
  { id: '01J9X8K2M4N6P8Q0R2S4T6V8C1', name: '长文', query: 'is:long', sortBy: 'created', view: 'all', createdAt: days(2) },
  { id: '01J9X8K2M4N6P8Q0R2S4T6V8C2', name: '待复核', query: '', sortBy: 'recent', view: 'inbox', createdAt: days(1) },
];

export function buildSeed(dir = SEED_DIR) {
  fs.rmSync(dir, { recursive: true, force: true });
  for (const it of ITEMS) {
    const p = path.join(dir, 'items', it.file);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, fm(it), 'utf8');
  }
  const bp = path.join(dir, 'items', BROKEN.file);
  fs.mkdirSync(path.dirname(bp), { recursive: true });
  fs.writeFileSync(bp, BROKEN.text, 'utf8');

  const meta = path.join(dir, '.shiyi');
  fs.mkdirSync(path.join(meta, 'trash'), { recursive: true });
  fs.mkdirSync(path.join(meta, 'versions'), { recursive: true });
  fs.writeFileSync(path.join(meta, 'trash', TRASHED.id + '.md'), fm(TRASHED), 'utf8');
  for (const v of VERSIONS) {
    const vd = path.join(meta, 'versions', v.id);
    fs.mkdirSync(vd, { recursive: true });
    fs.writeFileSync(path.join(vd, v.name), v.text, 'utf8');
  }
  fs.writeFileSync(
    path.join(meta, 'notes.md'),
    `- [2026/12/8 21:03:11] 搜索框里打 tag: 之后没有自动补全，得手打完整标签名\n- [2026/12/9 09:41:52] 复制完没有提示，不知道到底复制成功没有\n`,
    'utf8'
  );
  fs.writeFileSync(
    path.join(meta, 'stats.json'),
    JSON.stringify({
      enabled: true, searches: 42, noResult: 6, copies: 17,
      noResultTerms: { '润色': 3, 'sql 优化': 2, '会议纪要': 1 },
      captures: { assistant: 4, paste: 9, import: 1 },
      lastUpdated: days(0.5),
    }, null, 2),
    'utf8'
  );
  fs.writeFileSync(
    path.join(meta, 'contexts.json'),
    JSON.stringify({ version: 1, contexts: CONTEXTS }, null, 2),
    'utf8'
  );
  return dir;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log('seed vault ->', buildSeed());
}
