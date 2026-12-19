/* 临时自检：导入（Vault.importJSON）。
   背景：设置里的「导出」早就有了，导入是这一轮补上的。导入要同时守住三件事——
   同一个备份导两次必须什么都不发生（去重，且跳过时一步磁盘都不碰）、
   坏数据只返回 reason 绝不抛（badjson / notshiyi / readonly）、
   单条写失败只记一条、继续导下一条（并发写会抢同一个文件名，所以必须一条一条来）。
   这里把 vault.js 原样放进沙箱里跑，文件系统是纯内存的：不碰真实磁盘，也不用 .dev/work/。

   用法：node .dev/import-check.mjs */
import fs from 'node:fs';
import vm from 'node:vm';

const src = fs.readFileSync(new URL('../resources/js/vault.js', import.meta.url), 'utf8');

/* ───────── 假的 Neutralino：纯内存文件系统 ───────── */
function makeFake() {
  const files = new Map();          // 绝对路径 → { data, createdAt, modifiedAt }
  const dirs = new Set(['/']);
  const log = [];                   // 每一次「会改磁盘」的调用：{ op, path }
  let tick = 0;
  let failWrite = null;             // 测试用：让某些路径写入失败

  const err = (code, p) => { const e = new Error(code + ': ' + p); e.code = code; return e; };
  const norm = (p) => { const s = String(p).replace(/\\/g, '/').replace(/\/+$/, ''); return s || '/'; };
  const parentOf = (p) => { const i = p.lastIndexOf('/'); return i <= 0 ? '/' : p.slice(0, i); };

  function mkdir(q) {
    if (files.has(q)) throw err('NE_FS_DIRCRERR', q);
    if (dirs.has(q)) return;
    const parent = parentOf(q);
    if (!dirs.has(parent)) mkdir(parent);
    dirs.add(q);
    log.push({ op: 'createDirectory', path: q });
  }
  function write(q, data) {
    log.push({ op: 'write', path: q });
    if (failWrite && failWrite(q)) throw err('NE_FS_WRPERM', q);
    const prev = files.get(q);
    tick += 1;
    files.set(q, { data: String(data), createdAt: prev ? prev.createdAt : tick, modifiedAt: tick });
  }

  const filesystem = {
    async getStats(p) {
      const q = norm(p);
      if (dirs.has(q)) return { size: 0, isFile: false, isDirectory: true, createdAt: 0, modifiedAt: 0 };
      const rec = files.get(q);
      if (!rec) throw err('NE_FS_NOPATH', q);          // 不存在就抛，和真的一样
      return {
        size: Buffer.byteLength(rec.data), isFile: true, isDirectory: false,
        createdAt: rec.createdAt, modifiedAt: rec.modifiedAt,
      };
    },
    async readFile(p) {
      const q = norm(p);
      const rec = files.get(q);
      if (!rec) throw err('NE_FS_NOPATH', q);
      return rec.data;
    },
    async writeFile(p, data) {
      const q = norm(p);
      if (!dirs.has(parentOf(q))) throw err('NE_FS_NOPATH', parentOf(q));
      if (dirs.has(q)) throw err('NE_FS_ISDIR', q);
      write(q, data);
      return null;
    },
    async appendFile(p, data) {
      const q = norm(p);
      if (!dirs.has(parentOf(q))) throw err('NE_FS_NOPATH', parentOf(q));
      const prev = files.get(q);
      write(q, (prev ? prev.data : '') + String(data));
      return null;
    },
    async createDirectory(p) {
      mkdir(norm(p));
      return null;
    },
    async readDirectory(p, opts) {
      const base = norm(p);
      if (!dirs.has(base)) throw err('NE_FS_NOPATH', base);
      const recursive = !!(opts && opts.recursive);
      const out = [];
      const walk = (d, rel) => {
        for (const sub of dirs) {
          if (sub === d || parentOf(sub) !== d) continue;
          const name = sub.slice(sub.lastIndexOf('/') + 1);
          const r = rel ? rel + '/' + name : name;
          out.push({ entry: name, path: r, type: 'DIRECTORY' });
          if (recursive) walk(sub, r);
        }
        for (const f of files.keys()) {
          if (parentOf(f) !== d) continue;
          const name = f.slice(f.lastIndexOf('/') + 1);
          out.push({ entry: name, path: rel ? rel + '/' + name : name, type: 'FILE' });
        }
      };
      walk(base, '');
      return out;
    },
    async remove(p) {
      const q = norm(p);
      if (files.has(q)) { files.delete(q); return null; }
      if (dirs.has(q)) {
        for (const f of [...files.keys()]) if (f === q || f.startsWith(q + '/')) files.delete(f);
        for (const d of [...dirs]) if (d === q || d.startsWith(q + '/')) dirs.delete(d);
        return null;
      }
      throw err('NE_FS_NOPATH', q);
    },
    async copy(s, d, opts) {
      const from = norm(s), to = norm(d);
      const rec = files.get(from);
      if (!rec) throw err('NE_FS_NOPATH', from);
      const o = opts || {};
      if ((files.has(to) || dirs.has(to)) && !o.overwrite) throw err('NE_FS_COPYERR', to);
      if (dirs.has(to)) throw err('NE_FS_ISDIR', to);
      if (!dirs.has(parentOf(to))) throw err('NE_FS_NOPATH', parentOf(to));
      log.push({ op: 'copy', path: to });
      if (failWrite && failWrite(to)) throw err('NE_FS_WRPERM', to);
      tick += 1;
      files.set(to, { data: rec.data, createdAt: rec.createdAt, modifiedAt: tick });
      return null;
    },
  };

  const store = new Map();
  const NL = {
    filesystem,
    os: {
      async getPath(name) { return name === 'documents' ? '/home/dev/Documents' : '/home/dev/data'; },
    },
    storage: {
      async getData(key) { if (!store.has(key)) throw err('NE_ST_NOSTKEX', key); return store.get(key); },
      async setData(key, data) { store.set(key, String(data)); return null; },
    },
  };

  return {
    NL, files, dirs, log,
    resetLog() { log.length = 0; },
    setFail(fn) { failWrite = fn; },
  };
}

/* 每个场景一份全新的沙箱：Vault 是单例，同一个实例里换库会带着旧状态。 */
function makeVault(root) {
  const fake = makeFake();
  const window = { Neutralino: fake.NL };
  const timers = new Map();
  let seq = 0;
  /* 定时器只记账不自己跑：索引缓存的延迟写入不会在断言中途插一脚。 */
  const sandbox = {
    window,
    console,
    crypto: globalThis.crypto,
    setTimeout: (fn) => { seq += 1; timers.set(seq, fn); return seq; },
    clearTimeout: (id) => { timers.delete(id); },
  };
  vm.runInNewContext(src, sandbox);
  return { root, fake, V: window.SY.Vault, SY: window.SY, timers };
}

let fails = 0;
const ok = (cond, msg) => {
  if (cond) console.log('  ✓ ' + msg);
  else { fails += 1; console.log('  ✗ ' + msg); }
};

const allWrites = [];   // { scenario, op, path, root }：所有场景里假文件系统见过的写入
const record = (scenario, v) => {
  for (const e of v.fake.log) allWrites.push({ scenario, op: e.op, path: e.path, root: v.root });
};

const filesUnder = (v) => [...v.fake.files.keys()].filter((p) => p.startsWith(v.root + '/'));
const mdUnder = (v) => filesUnder(v).filter((p) => /\.md$/i.test(p));
const bytesOf = (v) => filesUnder(v).map((p) => p + '\u0000' + v.fake.files.get(p).data).join('\u0001');

async function openVault(root, scenario) {
  const v = makeVault(root);
  await v.V.open(root, { create: true });
  await v.V.flushIndex();
  v.fake.resetLog();
  return v;
}

/* 读回来用 vault.js 自己的解析器：验证写出去的文件真的能被界面读回来 */
const readBack = (v, abs) => v.SY.itemFromText(v.fake.files.get(abs).data, abs.slice(v.root.length + 1), null);
const itemById = (v, id) => {
  for (const p of mdUnder(v)) {
    const it = readBack(v, p);
    if (it.id === id) return it;
  }
  return null;
};

/* ───────── 准备：先用真的 exportJSON 造一份导出文件 ───────── */
const SRC = [
  {
    id: '01J9X8K2M4N6P8Q0R2S4T6V8W01', title: '周报模板', summary: '每周五用', type: 'prompt',
    collection: '写作', tags: ['周报', '模板'], source: '手动粘贴', lang: 'zh',
    starred: true, archived: false, needsReview: false,
    createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-02T00:00:00.000Z',
    lastUsedAt: '2026-12-03T00:00:00.000Z', useCount: 3,
    distilled: '一句话：本周做了什么、卡在哪、下周做什么',
    raw: '本周做了什么\n卡在哪\n下周做什么',
  },
  {
    id: '01J9X8K2M4N6P8Q0R2S4T6V8W02', title: '迁移方案', summary: '', type: 'doc',
    collection: '项目', tags: ['方案'], source: '', lang: 'zh',
    starred: false, archived: false, needsReview: true,
    createdAt: '2026-12-04T00:00:00.000Z', updatedAt: '2026-12-05T00:00:00.000Z',
    lastUsedAt: '', useCount: 0,
    distilled: '', raw: '第一版迁移方案全文，先不动旧库。',
  },
  {
    id: '01J9X8K2M4N6P8Q0R2S4T6V8W03', title: '取色函数', summary: '', type: 'snippet',
    collection: '', tags: [], source: '网页', lang: 'zh',
    starred: false, archived: true, needsReview: false,
    createdAt: '2026-12-06T00:00:00.000Z', updatedAt: '2026-12-06T00:00:00.000Z',
    lastUsedAt: '', useCount: 12,
    distilled: '', raw: 'function hex(n) { return n.toString(16).padStart(6, "0"); }',
  },
];

let exportText = '';
{
  const v = await openVault('/src-vault', 'export');
  for (const s of SRC) {
    const it = Object.assign({}, s, { hash: '', mtime: 0, size: 0 });
    it.path = await v.V.allocPath(it);
    const r = await v.V.save(it, { force: true, snapshot: false });
    if (!r.ok) throw new Error('准备导出数据失败：' + JSON.stringify(r));
  }
  exportText = await v.V.exportJSON();
}

console.log('1. 导出的文件导进空库：三条都进来，读回来字段对得上');
{
  const v = await openVault('/vault-1', 'import-1');
  ok(JSON.parse(exportText).items.length === 3, '导出文件里确实是三条（先确认这份夹具有东西）');
  const res = await v.V.importJSON(exportText);
  record('import-1', v);
  ok(res && res.ok === true, 'ok 为 true');
  ok(res.added === 3 && res.skipped === 0 && res.failed === 0, `added 3 / skipped 0 / failed 0（实际 ${res.added}/${res.skipped}/${res.failed}）`);
  ok(res.firstError === '', 'firstError 是空串');
  ok(mdUnder(v).length === 3, `库里有三个 .md 文件（实际 ${mdUnder(v).length}）`);
  ok(mdUnder(v).every((p) => p.startsWith(v.root + '/items/')), '三个文件都在 items/ 下面');
  ok(v.V.items.length === 3, '内存里的列表也是三条');
  let good = 0;
  for (const s of SRC) {
    const it = itemById(v, s.id);
    if (!it) continue;
    const same = it.title === s.title
      && it.collection === s.collection
      && it.distilled === s.distilled
      && it.raw === s.raw
      && JSON.stringify(it.tags) === JSON.stringify(s.tags);
    if (same) good += 1;
    else console.log('    （对不上）' + s.id + ' → ' + JSON.stringify(it));
  }
  ok(good === 3, '标题 / 标签 / 集合 / 提炼稿 / 原始稿 读回来都和导出时一样');
  const first = itemById(v, SRC[0].id);
  ok(first && first.starred === true && first.useCount === 3 && first.type === 'prompt', '星标、复用次数、类型也原样带回来了');
  ok(first && first.aiDone === false && !first.aiSig && first.aiGroups.length === 0, '没有假装被 AI 整理过');
}

console.log('2. 同一份文件再导一次：什么都不发生');
{
  const v = await openVault('/vault-2', 'import-2');
  const first = await v.V.importJSON(exportText);
  record('import-2a', v);
  await v.V.flushIndex();
  const before = filesUnder(v).length;
  const beforeBytes = bytesOf(v);
  v.fake.resetLog();
  const res = await v.V.importJSON(exportText);
  record('import-2b', v);
  ok(first.added === 3, '第一次导进去三条');
  ok(res.ok === true && res.added === 0 && res.skipped === 3 && res.failed === 0, `added 0 / skipped 3（实际 ${res.added}/${res.skipped}/${res.failed}）`);
  ok(filesUnder(v).length === before, `文件数没变（${before} → ${filesUnder(v).length}）`);
  ok(bytesOf(v) === beforeBytes, '每个文件的字节都没变');
  ok(v.fake.log.length === 0, '第二次导入一个字节都没写');
}

console.log('3. id 已经在库里（内容不一样）：跳过，已有文件原样不动');
{
  const v = await openVault('/vault-3', 'import-3');
  await v.V.importJSON(exportText);
  await v.V.flushIndex();
  const before = bytesOf(v);
  const victim = mdUnder(v).find((p) => readBack(v, p).id === SRC[0].id);
  const victimBefore = v.fake.files.get(victim).data;
  v.fake.resetLog();
  const res = await v.V.importJSON(JSON.stringify([{
    id: SRC[0].id, title: '完全不同的标题', type: 'doc', tags: ['新标签'],
    collection: '另一个集合', raw: '完全不同的原始稿', distilled: '完全不同的提炼稿',
  }]));
  record('import-3', v);
  ok(res.ok === true && res.added === 0 && res.skipped === 1 && res.failed === 0, `跳过一条（实际 ${res.added}/${res.skipped}/${res.failed}）`);
  ok(v.fake.files.get(victim).data === victimBefore, '已有文件的字节一模一样');
  ok(bytesOf(v) === before, '整个库一个字节都没变');
  ok(v.fake.log.length === 0, '跳过的条目一步磁盘都没碰');
}

console.log('4. 不是 JSON：返回 badjson，什么都不写');
{
  const v = await openVault('/vault-4', 'import-4');
  const before = filesUnder(v).length;
  const res = await v.V.importJSON('{ not json');
  record('import-4', v);
  ok(res && res.ok === false && res.reason === 'badjson', 'reason 是 badjson');
  ok(v.fake.log.length === 0 && filesUnder(v).length === before, '一个文件都没写');
}

console.log('5. 是 JSON 但不是导出文件：返回 notshiyi，什么都不写');
{
  const v = await openVault('/vault-5', 'import-5');
  const before = filesUnder(v).length;
  const res = await v.V.importJSON('{"foo":1}');
  record('import-5', v);
  ok(res && res.ok === false && res.reason === 'notshiyi', 'reason 是 notshiyi');
  ok(v.fake.log.length === 0 && filesUnder(v).length === before, '一个文件都没写');
}

console.log('6. 只读库：返回 readonly，什么都不写');
{
  const v = await openVault('/vault-6', 'import-6');
  v.V.readOnly = true;
  const before = filesUnder(v).length;
  const res = await v.V.importJSON(exportText);
  record('import-6', v);
  ok(res && res.ok === false && res.reason === 'readonly', 'reason 是 readonly');
  ok(v.fake.log.length === 0 && filesUnder(v).length === before, '一个文件都没写');
}

console.log('7. 混着坏数据的数组：坏的那条跳过，好的那条洗过再存');
{
  const v = await openVault('/vault-7', 'import-7');
  const tags = [];
  for (let i = 0; i < 20; i++) tags.push('标签' + i);
  const res = await v.V.importJSON(JSON.stringify([
    { id: 'BAD1', title: '什么都没有', raw: '   ', distilled: '' },
    { id: 'OK1', title: '类型和标签都不认识', type: 'video', tags, raw: '这条的类型和标签都不认识', distilled: '' },
  ]));
  record('import-7', v);
  ok(res.ok === true && res.added === 1 && res.skipped === 1 && res.failed === 0, `added 1 / skipped 1（实际 ${res.added}/${res.skipped}/${res.failed}）`);
  ok(mdUnder(v).length === 1, '库里只有一个文件（空的那条没有落盘）');
  const it = itemById(v, 'OK1');
  ok(!!it && it.type === 'prompt', '不认识的类型退成 prompt');
  ok(!!it && it.tags.length === 8, `标签封顶 8 个（实际 ${it ? it.tags.length : '无'}）`);
  ok(!!it && it.tags.join(',') === '标签0,标签1,标签2,标签3,标签4,标签5,标签6,标签7', '留下的是前 8 个');
}

console.log('8. 写过的每一个路径都在库文件夹里');
{
  ok(allWrites.length > 0, `一共记到 ${allWrites.length} 次写入（确认这个检查不是空跑）`);
  const stray = allWrites.filter((w) => !(w.path === w.root || w.path.startsWith(w.root + '/')));
  ok(stray.length === 0, stray.length ? '有写到库外面的：' + JSON.stringify(stray.slice(0, 5)) : '没有一次写到库外面');
  const ops = new Set(allWrites.map((w) => w.op));
  ok(ops.has('write') && ops.has('copy') && ops.has('createDirectory'), '写入、建文件夹、覆盖都走过一遍');
}

console.log('9. 其它形状与单条失败');
{
  const v = await openVault('/vault-9', 'import-9');
  const empty = await v.V.importJSON('[]');
  record('import-9-empty', v);
  ok(empty.ok === true && empty.added === 0 && empty.skipped === 0 && empty.failed === 0 && empty.firstError === '', '空数组：合法，四个数都是 0');
  ok(v.fake.log.length === 0, '空数组什么都没写');

  const bare = await v.V.importJSON(JSON.stringify([
    { id: 'BARE1', title: '裸数组里的一条', raw: '裸数组也要认', distilled: '' },
  ]));
  record('import-9-bare', v);
  ok(bare.ok === true && bare.added === 1, '裸数组也认');

  const local = await v.V.importJSON(JSON.stringify([
    { id: 'local-abc123', title: '占位 id', raw: '占位 id 要换新的', distilled: '' },
    { title: '', raw: '没有标题也没有 id', distilled: '' },
    { raw: 42, distilled: null, title: '两个正文都不是字符串' },
    'not an object', null, 7, [],
  ]));
  record('import-9-local', v);
  ok(local.ok === true && local.added === 2 && local.skipped === 5, `占位 id 换新的、没有标题的照样导进来（${local.added}/${local.skipped}/${local.failed}）`);
  const placeholder = mdUnder(v).map((p) => readBack(v, p)).find((it) => it.title === '占位 id');
  ok(!!placeholder && !placeholder.id.startsWith('local-') && placeholder.id.length === 26, 'local- 开头的 id 换成了新的 ULID');
  const untitled = mdUnder(v).map((p) => readBack(v, p)).find((it) => it.raw === '没有标题也没有 id');
  ok(!!untitled && untitled.title === '没有标题也没有 id', '没有标题时用原始稿的第一行');
  ok(v.V.items.length === 3, '内存里三条（非法条目一个都没进来）');
}

console.log('10. 一条写失败：只记一条，后面的照导');
{
  const v = await openVault('/vault-10', 'import-10');
  v.fake.setFail((p) => p.includes('会写失败的那条'));
  const res = await v.V.importJSON(JSON.stringify([
    { id: 'FAIL1', title: '会写失败的那条', raw: '这条写不进去', distilled: '' },
    { id: 'PASS1', title: '后面这条', raw: '前面失败了也要接着导', distilled: '' },
  ]));
  record('import-10', v);
  ok(res.ok === true && res.failed === 1 && res.added === 1 && res.skipped === 0, `failed 1 / added 1（实际 ${res.failed}/${res.added}/${res.skipped}）`);
  ok(typeof res.firstError === 'string' && res.firstError.length > 0, `firstError 记下了第一条的错：${res.firstError}`);
  ok(!!itemById(v, 'PASS1'), '失败之后的那条照样落盘了');

  /* 再让某一条在分配路径时直接抛异常：同样只记一条 */
  const v2 = await openVault('/vault-11', 'import-11');
  const orig = v2.V.allocPath.bind(v2.V);
  v2.V.allocPath = async (item) => {
    if (item.title === '会抛异常的那条') throw new Error('NE_FS_BOOM');
    return orig(item);
  };
  const res2 = await v2.V.importJSON(JSON.stringify([
    { id: 'BOOM1', title: '会抛异常的那条', raw: '这条会抛', distilled: '' },
    { id: 'BOOM2', title: '抛完还得继续', raw: '继续导', distilled: '' },
  ]));
  record('import-11', v2);
  ok(res2.ok === true && res2.failed === 1 && res2.added === 1, `抛异常也只记一条（实际 ${res2.failed}/${res2.added}）`);
  ok(res2.firstError === 'NE_FS_BOOM', `firstError 是第一条的错：${res2.firstError}`);
}

console.log(fails ? `\n有 ${fails} 项没过` : '\n全部通过');
process.exit(fails ? 1 : 0);
