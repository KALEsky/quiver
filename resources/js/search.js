/* 锦囊 · 检索
   摘要即索引：命中标题/摘要/标签的权重高于正文，
   再叠加「最近使用」与「复用次数」，让常用的自然浮上来。
   1–2 字的中文查询直接子串匹配，不依赖分词器。

   找不到的时候不要急着说「没有」，依次退三层：
     1. 严格：每个词都命中（AND）
     2. 宽松：命中任意一个词（OR）
     3. 相近：词的字按顺序出现在标题/摘要/标签里（记不全原话时用）；
        摘要没写的条目拿正文开头那一小段顶替摘要，不整篇参与。
   严格命中非空时，宽松命中不顶替它，而是另起一组「可能相关」附在下面（界面先露 3 条，其余折叠）：
   搜到一条时，沾边的也该看得见——只是别混进主结果里。
   中文用户还有一招：输入法留在英文状态直接敲拼音首字母（论文 → lw、审稿 → sg）。
   这一层和上面三层并行——只要词是纯小写字母，就额外去拼音首字母串里找。 */
(function () {
  'use strict';
  const SY = (window.SY = window.SY || {});

  const WEIGHT = { title: 3, summary: 2, tags: 2, distilled: 1, raw: 0.5, collection: 0.5, source: 0.5 };

  /* 拼音首字母：只有词是纯字母时才启用（否则「2024」「v2」这种也会去拼一遍）。
     标题里的首字母命中权重最高，摘要、标签次之，集合名最低——和上面那张表同一套思路。
     哪些词要走这一层在 run() 里先算好，中文查询一个字符都不会多跑。 */
  const PY = SY.Pinyin && SY.Pinyin.initials ? SY.Pinyin.initials : null;
  const INI_WEIGHT = { title: 2, summary: 1, tags: 1, collection: 0.5 };
  const PY_TERM = /^[a-z]{2,}$/;

  /* 标题和摘要按条目缓存：条目对象不变、这两个字符串没换，就不重算。
     重扫库之后条目是新的对象，旧缓存自然被回收，不会一直涨。 */
  const iniCache = new WeakMap();
  /* 标签和集合名很短、数量也少（几十到几百个），单独放一张小表。 */
  const shortMemo = new Map();

  function iniShort(text) {
    const s = String(text || '');
    let v = shortMemo.get(s);
    if (!v) {
      if (shortMemo.size > 4000) shortMemo.clear();
      v = PY(s);
      shortMemo.set(s, v);
    }
    return v;
  }

  function iniOf(item) {
    const title = item.title || '';
    /* 摘要没写就拿正文开头顶上（见 previewOf）：否则粘贴进来的条目只剩标题参与拼音这一层。 */
    const summary = item.summary || previewOf(item);
    let c = iniCache.get(item);
    if (c && c.title === title && c.summary === summary) return c;
    c = { title, summary, t: PY(title), s: PY(summary) };
    iniCache.set(item, c);
    return c;
  }

  /* iniScore 顺手记一笔「这一条是靠拼音首字母命中的」：界面据此告诉用户
     「有几条是按拼音找到的」——不然搜 lw 出来一堆结果，没人知道为什么。 */
  let hitByPinyin = false;

  function iniScore(item, term) {
    const c = iniOf(item);
    let s = 0;
    if (c.t.a.includes(term) || c.t.b.includes(term)) s += INI_WEIGHT.title;
    if (c.s.a.includes(term) || c.s.b.includes(term)) s += INI_WEIGHT.summary;
    for (const tag of item.tags || []) {
      const g = iniShort(tag);
      if (g.a.includes(term) || g.b.includes(term)) { s += INI_WEIGHT.tags; break; }
    }
    const col = iniShort(item.collection);
    if (col.a.includes(term) || col.b.includes(term)) s += INI_WEIGHT.collection;
    if (s) hitByPinyin = true;
    return s;
  }

  function parse(query) {
    const out = { terms: [], tag: [], collection: [], type: [], is: [], raw: String(query || '') };
    const parts = out.raw.split(/\s+/).filter(Boolean);
    for (const p of parts) {
      const m = p.match(/^(tag|collection|type|is)[:：](.+)$/i);
      if (m) {
        const key = m[1].toLowerCase();
        const val = m[2].replace(/^["「]|["」]$/g, '');
        if (key === 'tag') out.tag.push(val.toLowerCase());
        else if (key === 'collection') out.collection.push(val.toLowerCase());
        else if (key === 'type') out.type.push(val.toLowerCase());
        else out.is.push(val.toLowerCase());
        continue;
      }
      out.terms.push(p.toLowerCase());
    }
    return out;
  }

  /* ───────── 摘要缺位时用正文开头顶上 ─────────
     绝大多数条目是粘贴进来的，压根没有摘要。只让标题和标签参与「字序相近」和拼音首字母时，
     「记不全原话」那一层几乎只在标题里打转，召回率白白丢掉——而摘要本来就是为召回服务的。
     所以摘要为空时，拿正文（提炼稿优先）的开头一小段当摘要用；只取开头，不取全文：
     正文再长也不参与，否则什么词都能「按顺序」凑出来，凑出来也是噪音。
     列表第二行显示的也是这一段：搜到的和看到的用同一份文本，两边对得上。 */
  const PREVIEW_LEN = 70;
  const PREVIEW_NOISE = /^(```|~~~|(-{3,}|\*{3,}|_{3,})|#{1,6}\s*$)/;
  const PREVIEW_HEADING = /^#{1,6}\s+/;
  /* 「{{paper_abstract}}」「原文：{{原文}}」这种只有一个占位符（可带个短标签）的行：
     它是表单里的一栏，不是内容，拿来当第二行等于没说。 */
  const ONLY_VARS = /^[^：:]{0,14}[：:]?\s*(\{\{\s*[^{}]+\s*\}\}\s*)+$/;
  /* 「论文摘要：」「要求：」这种只有标签的行，后面那行才是内容。 */
  const ONLY_LABEL = /^[^：:]{1,14}[：:]\s*$/;
  /* 表格：分隔行没有信息量；表头行留作备选——整条只有一张表时才拿它顶，
     平时宁可往下找第一句正经话（表头那一串词，多半不是用户会搜的说法）。 */
  const PREVIEW_TABLE_SEP = /^\s*\|(?:\s*:?-+:?\s*\|)+\s*$/;
  const PREVIEW_TABLE_ROW = /^\s*\|.*\|\s*$/;
  const previewCache = new WeakMap();

  function normForCompare(s) {
    return String(s || '').toLowerCase().replace(/[\s#>*`\-—·…⋯。，、；：！？,.;:!?()（）「」《》"']/g, '');
  }

  function previewOf(item) {
    if (item.summary) return item.summary;
    const src = (item.distilled && item.distilled.trim()) ? item.distilled : (item.raw || '');
    let c = previewCache.get(item);
    if (c && c.src === src) return c.text;
    const nt = normForCompare(item.title);
    const cut = (t) => (t.length > PREVIEW_LEN ? t.slice(0, PREVIEW_LEN).trim() + '…' : t);
    let text = '';
    let tableRow = '';
    for (const line of String(src).split(/\r?\n/)) {
      let t = line.trim();
      /* 标题行、围栏、分隔线、只有占位符的行都没有信息量：标题那一行已经有标题了。 */
      if (!t || PREVIEW_NOISE.test(t) || PREVIEW_HEADING.test(t) || ONLY_VARS.test(t) || ONLY_LABEL.test(t)) continue;
      if (PREVIEW_TABLE_SEP.test(t)) continue;
      if (PREVIEW_TABLE_ROW.test(t)) {
        if (!tableRow) {
          const cells = t.replace(/^\|/, '').replace(/\|$/, '').split('|').map((x) => x.trim()).filter(Boolean);
          if (cells.length) tableRow = cut(cells.join(' · '));
        }
        continue;
      }
      t = t.replace(/^[#>*\-\s]+/, '').replace(/\s+/g, ' ').trim();
      if (!t) continue;
      /* 标题本来就是从第一行取的，这行再显示一遍等于没说 */
      const nl = normForCompare(t);
      if (nt && nl && (nl === nt || nl.includes(nt) || nt.includes(nl))) continue;
      text = cut(t);
      break;
    }
    if (!text) text = tableRow;
    previewCache.set(item, { src, text });
    return text;
  }

  function fieldsOf(item) {
    return {
      title: (item.title || '').toLowerCase(),
      summary: (item.summary || '').toLowerCase(),
      tags: (item.tags || []).join(' ').toLowerCase(),
      distilled: (item.distilled || '').toLowerCase(),
      raw: (item.raw || '').toLowerCase(),
      collection: (item.collection || '').toLowerCase(),
      source: (item.source || '').toLowerCase(),
    };
  }

  /* ───────── 长度分级 ─────────
     「短」和「长」是两种使用方式：短的在列表里就该读完、复制走；长的要目录、要跳转。
     分级只有这一处定义，列表、筛选、详情都来问它，别处不许自己数。
     主文本 = 提炼稿非空取提炼稿，否则原始稿；按非空白字符数计（空格和换行不算字）。 */
  const LEN_SHORT = 120;
  const LEN_LONG = 800;
  const lenCache = new WeakMap();

  function primaryText(item) {
    const d = item.distilled || '';
    return d.trim() ? d : (item.raw || '');
  }

  function lenOf(item) {
    const src = primaryText(item);
    const c = lenCache.get(item);
    if (c && c.src === src) return c.len;
    let n = 0;
    for (let i = 0; i < src.length; i++) {
      const ch = src.charCodeAt(i);
      /* 空格、制表、换行、回车、换页、不换行空格、全角空格 */
      if (ch === 32 || (ch >= 9 && ch <= 13) || ch === 160 || ch === 12288) continue;
      n++;
    }
    lenCache.set(item, { src, len: n });
    return n;
  }

  function lenClass(item) {
    const n = lenOf(item);
    return n <= LEN_SHORT ? 'short' : n > LEN_LONG ? 'long' : 'mid';
  }

  /* ───────── 内置变量 ─────────
     复制时现算，用户不用填。只认这五个中文名：英文别名（date / clipboard 之类）
     很容易和用户自己写的变量撞名，撞了名又说不清谁说了算。 */
  const BUILTIN_VARS = ['日期', '时间', '日期时间', '星期', '剪贴板'];
  const BUILTIN_SET = new Set(BUILTIN_VARS);
  const VAR_G = /\{\{\s*([^\s{}]+)\s*\}\}/g;

  const isBuiltinVar = (name) => BUILTIN_SET.has(name);

  /* 用户自己写的变量：内置的不算（它们不用填，也不该出现在「有变量要填的」筛选里）。 */
  function userVars(text) {
    const out = [];
    VAR_G.lastIndex = 0;
    let m;
    while ((m = VAR_G.exec(text || ''))) {
      if (!BUILTIN_SET.has(m[1]) && !out.includes(m[1])) out.push(m[1]);
    }
    return out;
  }

  function matchesFilters(item, q) {
    if (q.tag.length && !q.tag.every((t) => (item.tags || []).some((x) => x.toLowerCase().includes(t)))) return false;
    if (q.collection.length && !q.collection.every((c) => (item.collection || '').toLowerCase().includes(c))) return false;
    if (q.type.length && !q.type.includes((item.type || '').toLowerCase())) return false;
    for (const f of q.is) {
      if (f === 'starred' && !item.starred) return false;
      if (f === 'archived' && !item.archived) return false;
      if (f === 'review' && !item.needsReview) return false;
      if (f === 'unarchived' && item.archived) return false;
      /* 「有变量要填的」是复用时最常挑的一类：填完再复制 */
      if (f === 'vars' && !userVars(item.distilled || '').length) return false;
      /* 「有提炼版的」：只想用精炼过的那几句时，一筛就只剩它们 */
      if (f === 'distilled' && !String(item.distilled || '').trim()) return false;
      if ((f === 'short' || f === 'mid' || f === 'long') && lenClass(item) !== f) return false;
    }
    return true;
  }

  function recency(item, now) {
    const t = Date.parse(item.lastUsedAt || item.updatedAt || item.createdAt || '');
    if (!t) return 0;
    const days = ((now || Date.now()) - t) / 86400000;
    return Math.max(0, 1 - days / 180);
  }

  /* 三个打分函数都收「已经算好的字段」而不是自己去算：
     三层退路要把全库各扫一遍，fieldsOf() 每次都要 toLowerCase 七次再 join 一次，
     1 万条下这是最大的一笔开销——搜不到结果的查询会连扫三遍，代价翻三倍。
     所以在 run() 里按本次的候选池算一次，三层共用。 */
  function scoreItem(item, f, terms, pyTerms) {
    let score = 0;
    for (const term of terms) {
      let hit = false;
      for (const key in WEIGHT) {
        if (f[key].includes(term)) { score += WEIGHT[key]; hit = true; }
      }
      if (!hit && pyTerms.length && pyTerms.indexOf(term) >= 0) {
        const s = iniScore(item, term);
        if (s) { score += s; hit = true; }
      }
      if (!hit) return null; // AND 语义
    }
    return score;
  }

  function scoreItemLoose(item, f, terms, pyTerms) {
    let score = 0, hits = 0;
    for (const term of terms) {
      let local = 0;
      for (const key in WEIGHT) if (f[key].includes(term)) local += WEIGHT[key];
      if (!local && pyTerms.length && pyTerms.indexOf(term) >= 0) local = iniScore(item, term);
      if (local > 0) { hits++; score += local; }
    }
    return hits ? score + hits * 0.5 : null;
  }

  /* 字序相近：词的字按顺序出现就行，中间可以隔字（「审稿论文」→ 以审稿人视角挑论文毛病）。
     只看标题、摘要、标签——正文太长，几乎什么词都能「按顺序」凑出来，凑出来也是噪音。
     摘要没写的条目拿正文开头那一小段顶替（previewOf），不整篇参与。 */
  function subseq(hay, term) {
    let i = 0;
    for (let j = 0; j < hay.length && i < term.length; j++) {
      if (hay.charCodeAt(j) === term.charCodeAt(i)) i++;
    }
    return i === term.length;
  }

  function scoreItemFuzzy(item, f, terms) {
    let score = 0;
    for (const term of terms) {
      if (term.length < 2) return null;   // 一个字没有「相近」可言，那是上一层的事
      if (subseq(f.title, term)) score += 2;
      else if (subseq(f.summary || previewOf(item).toLowerCase(), term)) score += 1;
      else if ((item.tags || []).some((t) => subseq(String(t).toLowerCase(), term))) score += 1;
      else return null;
    }
    return score;
  }

  function run(items, query, sortBy) {
    const q = parse(query);
    const pool = items.filter((it) => matchesFilters(it, q));

    if (!q.terms.length) {
      const sorted = pool.slice();
      applySort(sorted, sortBy || 'recent');
      return { results: sorted.map((item) => ({ item, score: 0 })), weak: [], weakCount: 0, loose: false, mode: 'strict', pinyinHits: 0, q };
    }

    const pyTerms = PY ? q.terms.filter((t) => PY_TERM.test(t)) : [];
    let pinyinHits = 0;
    const F = pool.map(fieldsOf);
    const collect = (fn, countPinyin) => {
      const out = [];
      for (let i = 0; i < pool.length; i++) {
        hitByPinyin = false;
        const s = fn(pool[i], F[i], q.terms, pyTerms);
        if (s !== null) {
          out.push({ item: pool[i], score: s });
          if (countPinyin && hitByPinyin) pinyinHits++;
        }
      }
      return out;
    };

    /* 主结果：严格命中。严格命中为空才退到宽松，宽松也为空再退到相近（和以前一样）。
       「可能相关」：主结果非空时，把宽松命中（命中任意一个词）里主结果没有的另起一组附在下面。
       一个词的时候 OR 和 AND 是同一批条目，那一趟就省掉。 */
    let mode = 'strict';
    let results = collect(scoreItem, true);
    let weak = [];
    if (!results.length) {
      mode = 'loose';
      results = collect(scoreItemLoose, true);
      /* 主结果已经是「宽松」了，再往下一层是「相近」：它当「可能相关」附在下面，不顶替主结果。
         相近层和宽松层会有重叠（两个词按顺序出现在标题里，既是宽松命中也是相近命中），要去重。 */
      const seen = new Set(results.map((r) => r.item.id));
      weak = collect(scoreItemFuzzy, false).filter((r) => !seen.has(r.item.id));
    } else if (q.terms.length > 1) {
      const seen = new Set(results.map((r) => r.item.id));
      weak = collect(scoreItemLoose, false).filter((r) => !seen.has(r.item.id));
    }
    if (!results.length) { mode = 'fuzzy'; results = weak; weak = []; }
    const loose = mode !== 'strict';

    // 先把综合分算好再排：排序比较里现算 recency()/log() 会在 n·log n 次比较里重复解析时间戳，
    // 1 万条时这一项就占了大部分耗时。
    const now = Date.now();
    const rankAll = (list) => {
      for (const r of list) r.rank = r.score + recency(r.item, now) * 1.2 + Math.log(1 + (r.item.useCount || 0)) * 0.6;
    };
    rankAll(results);
    rankAll(weak);
    if (sortBy && sortBy !== 'relevance') {
      /* 用户明确换了排法：相关度只决定「谁在结果里」，先后按他选的那一栏来。
         以前这一段把 sortBy 整个忽略掉——搜着的时候点排序按钮，名字变了、顺序纹丝不动。 */
      const cmp = itemComparator(sortBy);
      results.sort((a, b) => cmp(a.item, b.item));
      weak.sort((a, b) => cmp(a.item, b.item));
    } else {
      const byRank = (a, b) => {
        if (Math.abs(b.rank - a.rank) > 0.01) return b.rank - a.rank;
        const ua = a.item.updatedAt || '', ub = b.item.updatedAt || '';
        if (ua !== ub) return ua < ub ? 1 : -1;   // ISO 时间戳按码位比较即可，不必走 localeCompare
        return cmpStr(String(a.item.id || ''), String(b.item.id || ''));
      };
      results.sort(byRank);
      weak.sort(byRank);
    }

    return { results, weak, weakCount: weak.length, loose, mode, pinyinHits, q };
  }

  // 时间戳都是 ISO 串，直接比码位；localeCompare 每次比较都要建一次排序器，1 万条时很慢。
  const cmpStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const zhCollator = typeof Intl !== 'undefined' && Intl.Collator ? new Intl.Collator('zh-CN') : null;

  /* 键相同的两条必须有固定的先后：否则它们谁前谁后取决于扫描时目录列出来的顺序，
     而那个顺序会跟着写盘变（临时文件、索引缓存）。用户刚给一条加了标签，
     另一条就莫名其妙地挪了位置。id 是稳定的，拿它兜底。 */
  function itemComparator(sortBy) {
    const timeKey = (it) => String(it.lastUsedAt || it.updatedAt || it.createdAt || '');
    const byId = (a, b) => cmpStr(String(a.id || ''), String(b.id || ''));
    const byTime = (a, b) => cmpStr(timeKey(b), timeKey(a)) || byId(a, b);
    if (sortBy === 'title') {
      return (a, b) => (zhCollator
        ? zhCollator.compare(String(a.title), String(b.title))
        : cmpStr(String(a.title), String(b.title))) || byId(a, b);
    }
    if (sortBy === 'used') return (a, b) => (b.useCount || 0) - (a.useCount || 0) || byTime(a, b);
    if (sortBy === 'created') return (a, b) => cmpStr(String(b.createdAt || ''), String(a.createdAt || '')) || byId(a, b);
    return byTime;
  }

  function applySort(list, sortBy) {
    return list.sort(itemComparator(sortBy || 'recent'));
  }

  function escapeHTML(s) {
    return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  function highlight(text, terms) {
    const src = String(text || '');
    if (!terms || !terms.length) return escapeHTML(src);
    let out = escapeHTML(src);
    const uniq = Array.from(new Set(terms.filter((t) => t && t.length >= 1))).sort((a, b) => b.length - a.length);
    for (const t of uniq) {
      const safe = escapeHTML(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (!safe) continue;
      out = out.replace(new RegExp(safe, 'gi'), (m) => `<mark>${m}</mark>`);
    }
    return out;
  }

  /* 结果行里的「命中位置」：标题和摘要没覆盖到的词，去正文里找第一行命中的，
     截成一行带上下文的片段。只给一行——列表要能一眼扫完，展开全文是详情页的事。
     围栏、分隔线这种没有信息的行直接跳过，不然片段会是「```js」这种废话。 */
  const NOISE_LINE = /^(```|~~~|(-{3,}|\*{3,}|_{3,})|#{1,6}\s*$)/;

  function snippet(item, terms, pad) {
    if (!terms || !terms.length) return null;
    const before = pad == null ? 16 : pad;
    const after = pad == null ? 30 : pad;
    const fields = [['distilled', item.distilled], ['raw', item.raw]];
    for (const [key, text] of fields) {
      const lines = String(text || '').split(/\r?\n/);
      for (const line of lines) {
        const t = line.trim();
        if (!t || NOISE_LINE.test(t)) continue;
        const low = t.toLowerCase();
        const hit = terms.find((x) => x && low.includes(x));
        if (!hit) continue;
        const i = low.indexOf(hit);
        const start = Math.max(0, i - before);
        const end = Math.min(t.length, i + hit.length + after);
        return { key, text: (start > 0 ? '…' : '') + t.slice(start, end) + (end < t.length ? '…' : '') };
      }
    }
    return null;
  }

  SY.Search = {
    parse, run, applySort, highlight, escapeHTML, recency, snippet, previewOf,
    lenOf, lenClass, primaryText, userVars, isBuiltinVar, BUILTIN_VARS,
  };
})();
