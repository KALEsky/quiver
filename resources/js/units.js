/* 锦囊 · 把正文拆成「能单独挑出来用的小块」
   两层粒度：
   - blocks(text)：整篇 → 段。段落 / 列表 / 标题 / 引用 / 表格 / 代码块。
   - units(text)：段 → 句。段落按句切，列表按条目切，标题 / 引用 / 表格 / 代码整块算一个。
   界面按 units 让人点选，AI 也按同一份 units 的编号回答「这几句是一组」——
   两边用同一个函数，编号才对得上。 */
(function (root) {
  'use strict';
  const SY = (root.SY = root.SY || {});

  /* ── Markdown 的几种行（渲染器和切段器共用） ── */
  const isFence = (l) => /^\s*(`{3,}|~{3,})\s*[\w+-]*\s*$/.test(l);
  const isHeading = (l) => /^#{1,6}\s+/.test(l);
  const isHr = (l) => /^\s*([-*_])\s*(\1\s*){2,}$/.test(l);
  const isQuote = (l) => /^\s*>\s?/.test(l);
  const listItem = (l) => l.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
  const isBlockStart = (l) => isFence(l) || isHeading(l) || isHr(l) || isQuote(l) || !!listItem(l);

  /* 表格：认「表头行 + 分隔行」这一对才算——单看一行竖线会把正文里带竖线的话误判成表格。 */
  const TABLE_ROW = /^\s*\|.*\|\s*$/;
  const TABLE_SEP = /^\s*\|(?:\s*:?-+:?\s*\|)+\s*$/;
  const isTableAt = (lines, i) => TABLE_ROW.test(lines[i] || '') && TABLE_SEP.test(lines[i + 1] || '');

  const indentOf = (l) => {
    const m = listItem(l);
    return m ? m[1].replace(/\t/g, '  ').length : -1;
  };

  /* 整篇 → 段。粒度按「用户想单独复用的最小单位」来定：
     一段话、一串列表（连同子项和续行）、一个代码块、一段引用、一个标题。
     分隔线没有内容，直接丢掉；标题不并进后面的段落——想连标题一起用就多挑一句，
     复制出来照样是对的。 */
  function blocks(text) {
    const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    const push = (kind, start, end, extra) => {
      const slice = lines.slice(start, end);
      /* lineStart 是这一段在整篇里的第几行：units() 靠它把段内下标换算成整篇下标 */
      out.push(Object.assign({ kind, lines: slice, text: slice.join('\n'), lineStart: start, lineEnd: end }, extra || {}));
    };
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim() || isHr(line)) { i++; continue; }

      const fence = line.match(/^\s*(`{3,}|~{3,})\s*([\w+-]*)\s*$/);
      if (fence) {
        const mark = fence[1][0];
        const close = new RegExp('^\\s*' + mark + '{' + fence[1].length + ',}\\s*$');
        const start = i;
        const body = [];
        i++;
        while (i < lines.length && !close.test(lines[i])) { body.push(lines[i]); i++; }
        const end = i < lines.length ? i + 1 : i;
        push('code', start, end, { code: body.join('\n') });
        i = end;
        continue;
      }

      if (isHeading(line)) { push('heading', i, i + 1, { level: (line.match(/^#{1,6}/) || ['#'])[0].length }); i++; continue; }

      if (isTableAt(lines, i)) {
        const start = i;
        i += 2;
        while (i < lines.length && TABLE_ROW.test(lines[i])) i++;
        push('table', start, i);
        continue;
      }

      if (isQuote(line)) {
        const start = i;
        while (i < lines.length && isQuote(lines[i])) i++;
        push('quote', start, i);
        continue;
      }

      if (listItem(line)) {
        const start = i;
        const base = indentOf(line);
        i++;
        while (i < lines.length) {
          const d = indentOf(lines[i]);
          if (d > base) { i++; continue; }                                    // 子项跟着走
          if (d < 0 && lines[i].trim() && /^\s{2,}/.test(lines[i])) { i++; continue; }  // 续行也跟着走
          break;
        }
        push('list', start, i);
        continue;
      }

      const start = i;
      while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i]) && !isHr(lines[i]) && !isTableAt(lines, i)) i++;
      push('para', start, i);
    }
    return out;
  }

  /* ── 断句 ──
     中文句号、叹号、问号直接断；英文的句点只在「后面是空白或结尾，且前面不是缩写」时才断——
     不然 e.g.、Fig. 1、3.14、v1.2 都会被劈成两半。
     行内代码（反引号）和 {{变量}} 里不断：那些是原样要用的东西，劈开就废了。 */
  const CJK_END = '。！？';
  const CLOSERS = '”’」』）)】》';
  const ABBREV = new Set([
    'e.g', 'i.e', 'etc', 'vs', 'mr', 'mrs', 'ms', 'dr', 'prof', 'no', 'fig', 'figs', 'eq', 'al',
    'inc', 'ltd', 'co', 'st', 'approx', 'ca', 'cf', 'resp', 'min', 'max', 'avg', 'ver', 'ch', 'sec', 'ref',
  ]);

  /* 这一处是不是句末；是的话返回这一句的结束下标（含收尾的引号、括号和后面的空白），不是返回 -1 */
  function endOfSentence(s, i) {
    const c = s[i];
    let j = -1;
    if (CJK_END.indexOf(c) >= 0) j = i + 1;
    else if (c === '!' || c === '?') j = i + 1;
    else if (c === '…') {
      let k = i;
      while (s[k] === '…') k++;
      if (k - i >= 2 || s[k] === '\n' || k >= s.length) j = k;
    } else if (c === '.') {
      const next = s[i + 1];
      const nextOk = next === undefined || /\s/.test(next) || CLOSERS.indexOf(next) >= 0 || next === '"' || next === "'";
      if (nextOk) {
        const word = (s.slice(0, i).match(/[A-Za-z][A-Za-z.]*$/) || [''])[0].toLowerCase();
        if (!ABBREV.has(word) && word.length > 1) j = i + 1;
      }
    }
    if (j < 0) return -1;
    /* 收尾的引号、括号跟这一句走；句后的空白也跟这一句走——这样下一句永远从干净的第一个字开始 */
    while (j < s.length && (CLOSERS.indexOf(s[j]) >= 0
      || ((s[j] === '"' || s[j] === "'") && (j + 1 >= s.length || /\s/.test(s[j + 1]))))) j++;
    while (j < s.length && /\s/.test(s[j])) j++;
    return j;
  }

  /* 一段文字 → 句。每句记着自己在原文里的起止下标，
     所以「连着的几句」拼回去就是原文那一截，一个字都不会多、也不会少。 */
  function sentences(text) {
    const s = String(text || '');
    const cuts = [];
    let i = 0, tick = 0, braces = 0;
    while (i < s.length) {
      const c = s[i];
      if (c === '`') { tick = tick ? 0 : 1; i++; continue; }
      if (c === '{' && s[i + 1] === '{') { braces++; i += 2; continue; }
      if (c === '}' && s[i + 1] === '}') { braces = Math.max(0, braces - 1); i += 2; continue; }
      if (!tick && !braces) {
        const j = endOfSentence(s, i);
        if (j > 0) { cuts.push(j); i = j; continue; }
      }
      i++;
    }
    const out = [];
    let start = 0;
    for (const end of cuts) {
      if (end <= start) continue;
      out.push({ start, end, text: s.slice(start, end) });
      start = end;
    }
    if (start < s.length) out.push({ start, end: s.length, text: s.slice(start) });

    /* 太短的句子（"好。""对。"）并进上一句：点起来费劲，读起来也不成话 */
    const merged = [];
    for (const u of out) {
      const prev = merged[merged.length - 1];
      if (prev && u.text.trim().length < 3) { prev.end = u.end; prev.text = s.slice(prev.start, prev.end); continue; }
      merged.push(u);
    }
    if (merged.length > 1 && merged[0].text.trim().length < 3) {
      const first = merged.shift();
      merged[0].start = first.start;
      merged[0].text = s.slice(first.start, merged[0].end);
    }
    return merged;
  }

  function unitsOfBlock(b) {
    const s = b.text;
    const whole = [{ start: 0, end: s.length, text: s }];
    if (b.kind === 'para') {
      const parts = sentences(s);
      return parts.length ? parts : whole;
    }
    if (b.kind === 'list') {
      const base = indentOf(b.lines[0] || '');
      const starts = [];
      b.lines.forEach((l, i) => { if (indentOf(l) >= 0 && indentOf(l) <= base) starts.push(i); });
      if (starts.length < 2) return whole;
      /* 每行在整段里的起始下标：切出来的东西要能原样拼回去 */
      const offsets = [0];
      let pos = 0;
      for (const l of b.lines) { pos += l.length + 1; offsets.push(pos); }
      const out = [];
      for (let k = 0; k < starts.length; k++) {
        const from = starts[k];
        const to = k + 1 < starts.length ? starts[k + 1] : b.lines.length;
        const start = offsets[from];
        const end = to >= b.lines.length ? s.length : offsets[to] - 1;
        out.push({ start, end, text: s.slice(start, end) });
      }
      return out;
    }
    return whole;
  }

  /* 整篇 → 可以单独点选的小块。n 是全篇编号（界面和 AI 用的是同一个 n）。
     start / end 是这一句在整篇里的下标：连着的几句拼回去就是原文那一截，一个字不多、一个字不少。 */
  function units(text) {
    const src = String(text || '').replace(/\r\n?/g, '\n');
    const lines = src.split('\n');
    /* off[i] = 第 i 行第一个字在整篇里的下标 */
    const off = [0];
    let pos = 0;
    for (const l of lines) { pos += l.length + 1; off.push(pos); }
    const out = [];
    blocks(src).forEach((b, bi) => {
      const base = off[b.lineStart] || 0;
      unitsOfBlock(b).forEach((p, ui) => {
        out.push({
          n: out.length,
          bi, ui,
          kind: b.kind,
          level: b.level || 0,
          code: b.kind === 'code' ? b.code : '',
          text: p.text,
          start: base + p.start,
          end: base + p.end,
        });
      });
    });
    return out;
  }

  /* 发给模型看的一句：压成一行，太长截断（截断只为省额度，编号和顺序不变） */
  function lineFor(u, max) {
    const t = String(u && u.text !== undefined ? u.text : u || '').replace(/\s*\n\s*/g, ' ').trim();
    const cap = max || 400;
    return t.length > cap ? t.slice(0, cap).trim() + '…' : t;
  }

  SY.Units = {
    isFence, isHeading, isHr, isQuote, listItem, isBlockStart, TABLE_ROW, TABLE_SEP, isTableAt, indentOf,
    blocks, sentences, units, lineFor,
  };
})(typeof window !== 'undefined' ? window : globalThis);
