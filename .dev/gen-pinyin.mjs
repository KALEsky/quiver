// 生成 resources/js/pinyin.js：GB2312 汉字区（6763 字）的拼音首字母表。
// 锦囊运行时不依赖任何包，这张表是提前生成好、直接进包的。
//
// 用法（只在想重新生成时才需要，产物已经提交）：
//   mkdir -p /tmp/pinyin && cd /tmp/pinyin
//   npm pack pinyin-pro && tar -xzf pinyin-pro-*.tgz
//   node app/shiyi/.dev/gen-pinyin.mjs /tmp/pinyin/package
//
// 数据来源：pinyin-pro（MIT，© 2022-present zh-lx）。只取「首字母」这一层，
// 多音字另存一份首字母不同的读音，免得「行」只认 xing 不认 hang。
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(process.argv[2] || './package');
const require = createRequire(import.meta.url);
const { pinyin } = require(path.join(dir, 'dist/index.js'));
const pkg = require(path.join(dir, 'package.json'));

// GB2312 汉字区：高位 0xB0–0xF7，低位 0xA1–0xFE
const dec = new TextDecoder('gbk');
const chars = [];
for (let hi = 0xb0; hi <= 0xf7; hi++) {
  for (let lo = 0xa1; lo <= 0xfe; lo++) {
    const ch = dec.decode(Uint8Array.from([hi, lo]));
    if (ch.length === 1 && /[一-龥]/.test(ch)) chars.push(ch);
  }
}

const groups = {};
const alt = {};
let skipped = 0;
for (const ch of chars) {
  const raw = pinyin(ch, { pattern: 'first', toneType: 'none', multiple: true });
  const readings = String(raw).trim().toLowerCase().split(/\s+/).filter((x) => /^[a-z]$/.test(x));
  if (!readings.length) { skipped++; continue; }
  const primary = readings[0];
  (groups[primary] = groups[primary] || []).push(ch);
  const others = Array.from(new Set(readings.slice(1))).filter((x) => x !== primary);
  if (others.length) alt[ch] = others.join('');
}

const letters = Object.keys(groups).sort();
const total = letters.reduce((n, k) => n + groups[k].length, 0);
const body = letters.map((k) => `    ${k}: ${JSON.stringify(groups[k].join(''))},`).join('\n');
const altBody = Object.keys(alt).sort().map((k) => `    ${JSON.stringify(k)}: ${JSON.stringify(alt[k])},`).join('\n');

const out = `/* 锦囊 · 拼音首字母
   中文用户找东西有个习惯：输入法还在英文状态时直接敲首字母（论文 → lw、审稿 → sg）。
   这张表让搜索框认这种打法，不用切输入法也能在几秒内摸到那条。
   本文件由 .dev/gen-pinyin.mjs 生成，不要手改。

   数据来源：pinyin-pro ${pkg.version}（MIT License，Copyright (c) 2022-present zh-lx），
   只取 GB2312 汉字区 ${total} 个汉字的「首字母」，不含读音全拼与声调。 */
(function () {
  'use strict';
  const SY = (window.SY = window.SY || {});

  /* 常用读音的首字母，按字母分组。 */
  const GROUPS = {
${body}
  };

  /* 多音字里首字母不同的另一个读音（长 c/z、率 l/s、行 x/h…）。
     没有这一份的话，「银行」能搜 yh、「行长」却搜不到 hz。 */
  const ALT = {
${altBody}
  };

  let MAP = null;
  let ALTMAP = null;
  function ensure() {
    if (MAP) return;
    MAP = new Map();
    ALTMAP = new Map();
    for (const k in GROUPS) for (const ch of GROUPS[k]) MAP.set(ch, k);
    for (const ch in ALT) ALTMAP.set(ch, ALT[ch]);
  }

  /* 一段文字的首字母串。a 用常用读音，b 用多音字的另一个读音，两者等长：
     查的时候两条都试，命中哪条算哪条。非汉字（英文、数字、标点）不参与，
     免得英文标题被拼出一串没意义的字母。 */
  function initials(text) {
    ensure();
    const s = String(text || '');
    let a = '';
    let b = '';
    for (let i = 0; i < s.length; i++) {
      if (s.charCodeAt(i) < 0x2e80) continue;
      const ch = s[i];
      const v = MAP.get(ch);
      if (!v) continue;
      a += v;
      b += ALTMAP.get(ch) || v;
    }
    return { a, b };
  }

  SY.Pinyin = { initials };
})();
`;

const target = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../resources/js/pinyin.js');
fs.writeFileSync(target, out, 'utf8');
const bytes = Buffer.byteLength(out, 'utf8');
console.log(`汉字 ${chars.length} 个，入表 ${total} 个，跳过 ${skipped} 个，多音字 ${Object.keys(alt).length} 个`);
console.log(`字母 ${letters.join('')}`);
console.log(`写入 ${target}（${(bytes / 1024).toFixed(1)} KB）`);
