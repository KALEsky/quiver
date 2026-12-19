/* 锦囊 · 本地自动补齐（不联网、不调用任何模型）
   粘贴进来之后，标题、类型、标签、集合都由这里补——用户什么都不用填。
   三条底线：
   1. 标签和集合只用库里已有的，绝不凭空造一个：造出来的标签以后搜不到，等于没打。
   2. 拿不准就留空：留空只是少一条线索，猜错会把条目藏到找不到的地方。
   3. 不编摘要：没有摘要时列表会显示正文开头那一行（颜色淡一档），那是如实的。 */
(function (root) {
  'use strict';
  const SY = (root.SY = root.SY || {});

  const URL_ONLY = /^https?:\/\/\S+$/i;

  /* 标题：取第一行有字的，去掉 markdown 记号和句末标点，太长截断。
     链接单独处理——整条 URL 当标题又长又没信息，取「域名 + 路径」好认得多。 */
  function title(raw) {
    const text = String(raw || '');
    const line = (text.split(/\r?\n/).find((l) => l.trim()) || '').trim();
    const bare = line.replace(/^[#>*\-\s]+/, '').replace(/^```.*$/, '').trim();
    if (URL_ONLY.test(bare)) {
      try {
        const u = new URL(bare);
        const t = (u.hostname + u.pathname).replace(/\/+$/, '');
        return t.length > 40 ? t.slice(0, 40).trim() + '…' : t;
      } catch (e) { /* 不是标准 URL 就走下面那条 */ }
    }
    const clean = bare.replace(/[。．.，,；;：:！!？?、…\s]+$/, '');
    const base = clean || line;
    return base.length > 40 ? base.slice(0, 40).trim() + '…' : base;
  }

  /* 「这段像不像代码」：有围栏基本就是；否则看代码行占比。
     宁可漏判（当提示词存）也别把一段提示词误判成片段——类型猜错只是标签不对，
     但会让人以为这条不能直接复制去用。 */
  const CODE_LINE = /^\s*(?:const|let|var|function|class|import|export|from|def|return|if|else|for|while|switch|case|public|private|protected|static|void|package|using|#include|@Override|SELECT|INSERT|UPDATE|DELETE)\b/;
  const CODE_TOKEN = /(?:=>|::|->|&&|\|\||;\s*$|\{\s*$|\}\s*$)/;
  function looksLikeCode(text) {
    const s = String(text || '');
    if (/```/.test(s)) return true;
    const lines = s.split(/\r?\n/).filter((l) => l.trim());
    if (!lines.length) return false;
    let hits = 0;
    let indented = 0;
    for (const l of lines) {
      if (CODE_LINE.test(l) || CODE_TOKEN.test(l)) hits++;
      if (/^(?: {4}|\t)/.test(l)) indented++;
    }
    if (hits >= 3 && hits / lines.length >= 0.3) return true;
    if (indented >= 3 && indented / lines.length >= 0.5) return true;
    return false;
  }

  /* 「这段是不是在指挥人干活」：命中就算提示词。
     锦囊本来存的就是提示词，所以拿不准时默认 prompt，而不是 note 或 idea：
     类型猜错只是标签不对，但用户按「提示词」筛的时候会把这条漏掉。 */
  const INSTRUCTION = /(?:请|帮我|麻烦|帮忙|你(?:现在)?是|扮演|当作|把.{0,24}(?:改|写|翻|总|整理|提炼|润色|压缩|扩写|拆)|改写|翻译|总结|概括|提炼|列出|生成|写一[段篇份条个]|输出|按(?:下面|以下)|要求[:：]|步骤[:：]|规则[:：]|不要(?:写|加|改)|prompt|you are|please|rewrite|translate|summari[sz]e)/i;
  /* 只有自己明说「这是个想法」才算想法，不靠长短猜——短提示词太常见了。 */
  const IDEA = /(?:想法|灵感|点子|突然想到|也许可以|要不要|可以试试|记一下|备忘)/;

  /* 「这段是不是一篇文稿」：AI 给的方案、报告、长篇输出。
     判据是结构，不是长短——长提示词也长，但提示词是「指挥人干活」的：
     开头两行里出现指令语气就一律不算文稿。
     结构证据：三个以上标题；或者够长（800 字以上）且带标题 / 表格 / 成串的引用。 */
  const HEADING = /^#{1,6}\s+\S/;
  const TABLE_LINE = /^\s*\|.*\|\s*$/;
  const QUOTE_LINE = /^\s*>\s?\S/;
  function looksLikeDoc(text) {
    const s = String(text || '');
    const lines = s.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 6) return false;
    if (INSTRUCTION.test(lines[0]) || INSTRUCTION.test(lines[1])) return false;
    let headings = 0, tables = 0, quotes = 0;
    for (const l of lines) {
      if (HEADING.test(l)) headings++;
      else if (TABLE_LINE.test(l)) tables++;
      else if (QUOTE_LINE.test(l)) quotes++;
    }
    if (headings >= 3) return true;
    if (s.replace(/\s+/g, '').length < 800) return false;
    return headings >= 1 || tables >= 3 || quotes >= 5;
  }

  function guessType(raw) {
    const text = String(raw || '').trim();
    if (!text) return 'prompt';
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    const head = (lines[0] || '').trim();
    if (URL_ONLY.test(head) && text.length <= 400) return 'link';
    if (lines.length === 1 && URL_ONLY.test(text)) return 'link';
    /* 文稿排在代码前面：AI 给的长文里经常夹着代码块，先认结构再认代码。 */
    if (looksLikeDoc(text)) return 'doc';
    if (looksLikeCode(text)) return 'snippet';
    if (INSTRUCTION.test(text)) return 'prompt';
    if (IDEA.test(text)) return 'idea';
    if (text.length > 240) return 'note';
    return 'prompt';
  }

  /* 标签：只从已有标签里挑正文里真出现过的，按用得多不多排。
     一个字的标签太容易误命中（「我」「的」），直接跳过。 */
  function pickTags(raw, vocab, max) {
    const text = String(raw || '').toLowerCase();
    const limit = max || 4;
    const hits = [];
    for (const row of vocab || []) {
      const tag = row && row[0];
      if (!tag || String(tag).length < 2) continue;
      if (!text.includes(String(tag).toLowerCase())) continue;
      hits.push({ tag: String(tag), n: (row && row[1]) || 0 });
    }
    hits.sort((a, b) => b.n - a.n || a.tag.localeCompare(b.tag, 'zh-CN'));
    return hits.slice(0, limit).map((h) => h.tag);
  }

  /* 集合：只在已有集合里选。两条线索——
     1. 这条命中的标签，在哪个集合里最常出现（标签和集合本来就是一起长出来的）；
     2. 集合名自己出现在正文里（最硬的证据）。
     分数不够就留空：把一条塞进不相干的集合，比不分类更难找。 */
  function pickCollection(raw, tags, opts) {
    const o = opts || {};
    const text = String(raw || '').toLowerCase();
    const names = (o.collections || []).map((r) => r && r[0]).filter((c) => c && c !== '未分类');
    if (!names.length) return '';
    const want = new Set((tags || []).map((t) => String(t)));
    const score = new Map(names.map((n) => [n, 0]));
    for (const it of o.items || []) {
      const c = it && it.collection;
      if (!c || !score.has(c)) continue;
      let s = 0;
      for (const t of it.tags || []) if (want.has(t)) s += 1;
      if (s) score.set(c, score.get(c) + s);
    }
    let best = '';
    let bestScore = 0;
    for (const n of names) {
      let s = score.get(n) || 0;
      if (String(n).length >= 2 && text.includes(String(n).toLowerCase())) s += 3;
      if (s > bestScore) { best = n; bestScore = s; }
    }
    return bestScore >= 2 ? best : '';
  }

  SY.Derive = { title, guessType, pickTags, pickCollection, looksLikeCode, looksLikeDoc };
})(typeof window !== 'undefined' ? window : globalThis);
