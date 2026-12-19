/* 锦囊 · 数据层
   vault = 一个普通文件夹。Markdown + YAML frontmatter 是唯一真相，
   .shiyi/ 里放索引缓存、版本、回收站、统计、随笔。
   任何写入都先比对文件哈希，绝不静默覆盖。 */
(function () {
  'use strict';

  const NL = window.Neutralino;
  const fs = NL.filesystem;

  const ITEMS_DIR = 'items';
  const META_DIR = '.shiyi';
  const TRASH_DIR = '.shiyi/trash';
  const VER_DIR = '.shiyi/versions';
  const INDEX_FILE = '.shiyi/index.json';
  const STATS_FILE = '.shiyi/stats.json';
  const NOTES_FILE = '.shiyi/notes.md';
  const CONTEXTS_FILE = '.shiyi/contexts.json';
  const PROBE_FILE = '.shiyi/.write-probe';

  /* 名字从「拾遗」改成了「锦囊」，但老用户机器上的文件夹还叫旧名字
     （资料目录下的配置、exe 旁边的库都可能是）。规则只有一条：
     新的在就用新的；新的不在、旧的在，就继续用旧的；两个都不在，才用新的。
     这样改名不会把人已有的库和配置晾在一边。 */
  const APP_NAME = '锦囊';
  const LEGACY_NAME = '拾遗';

  /* Neutralino 的 storage 只认 [a-zA-Z0-9_-]{1,50} 的 key，带点的会被服务端直接拒掉，
     而且是悄悄拒掉（这里 catch 掉了）——所以 key 里一个点都不能有。 */
  const CONFIG_STORE_KEY = 'shiyi_config';

  /* 启动扫描的并发上限：每个文件一次 IPC，太低会把冷启动拖成十几秒，
     太高会一次性塞满 IPC 让界面卡住。64 是「几千条瞬间过、1 万条也不卡」的那个档。 */
  const STAT_CONCURRENCY = 64;
  const TRASH_CONCURRENCY = 24;
  /* 索引缓存攒多久再写：够短，掉电也只多读几个文件；够长，连续编辑不会一次一整份。 */
  const INDEX_SAVE_DELAY = 1500;

  const SY = (window.SY = window.SY || {});

  /* ───────── 工具 ───────── */

  const CROCK = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  function ulid() {
    let t = Date.now();
    let time = '';
    for (let i = 0; i < 10; i++) { time = CROCK[t % 32] + time; t = Math.floor(t / 32); }
    const rnd = new Uint8Array(16);
    crypto.getRandomValues(rnd);
    let rand = '';
    for (let i = 0; i < 16; i++) rand += CROCK[rnd[i] % 32];
    return time + rand;
  }

  function hash(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, '0') + ':' + str.length;
  }

  function nowISO() { return new Date().toISOString(); }

  function norm(p) { return String(p).replace(/\\/g, '/').replace(/\/+$/, ''); }
  function join(a, b) { return norm(a) + '/' + String(b).replace(/^[\\/]+/, ''); }

  async function exists(p) {
    try { await fs.getStats(p); return true; } catch (e) { return false; }
  }
  /* 只看「存在」不够：同名文件占着位置时，建文件夹会失败，写文件也会失败，
     而 exists() 这时候照样返回 true，错误就只会以「写入失败」的样子冒出来。 */
  async function isDir(p) {
    try { const st = await fs.getStats(p); return !!st.isDirectory; } catch (e) { return false; }
  }
  async function readIfExists(p) {
    try { return await fs.readFile(p); } catch (e) { return null; }
  }
  async function ensureDir(p) {
    try { await fs.createDirectory(p); } catch (e) { /* 已存在 */ }
  }
  async function listDir(p) {
    try { return await fs.readDirectory(p, { recursive: true }); } catch (e) { return []; }
  }
  async function removeIfExists(p) {
    try { await fs.remove(p); } catch (e) { /* ignore */ }
  }

  /* 在 parent 下面挑一个「我们的」文件夹：优先新名字，其次旧名字，都没有就按新名字算。 */
  async function pickNamedDir(parent) {
    if (!parent) return '';
    const fresh = join(parent, APP_NAME);
    if (await isDir(fresh)) return fresh;
    const old = join(parent, LEGACY_NAME);
    if (await isDir(old)) return old;
    return fresh;
  }
  /* 并发跑一批 IO，但不让它一次全打出去。
     启动时要逐个 getStats 校验索引缓存：1 万条时一个一个 await 会把冷启动拖成十几秒，
     全打出去又会瞬间塞满 IPC。限并发、保持结果顺序，后面还能按文件顺序处理。 */
  async function mapPool(list, limit, fn) {
    const out = new Array(list.length);
    let next = 0;
    const n = Math.min(limit, list.length);
    const workers = [];
    for (let w = 0; w < n; w++) {
      workers.push((async () => {
        while (next < list.length) {
          const i = next++;
          try { out[i] = await fn(list[i], i); } catch (e) { out[i] = null; }
        }
      })());
    }
    await Promise.all(workers);
    return out;
  }

  /* ───────── YAML（够用即可） ───────── */

  function yq(v) {
    return '"' + String(v == null ? '' : v)
      .replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, '\\n') + '"';
  }
  function unq(v) {
    if (v.length >= 2 && v[0] === '"' && v[v.length - 1] === '"') {
      return v.slice(1, -1).replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    }
    return v;
  }
  function parseScalar(raw) {
    const v = raw.trim();
    if (v === '') return '';
    if (v[0] === '"') return unq(v);
    if (v[0] === '[') {
      const inner = v.slice(1, v.lastIndexOf(']'));
      if (!inner.trim()) return [];
      return splitTop(inner).map((s) => unq(s.trim())).filter((s) => s !== '');
    }
    if (v === 'true') return true;
    if (v === 'false') return false;
    if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
    return v;
  }
  function splitTop(s) {
    const out = [];
    let cur = '', q = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '"' && s[i - 1] !== '\\') q = !q;
      if (c === ',' && !q) { out.push(cur); cur = ''; continue; }
      cur += c;
    }
    if (cur.trim()) out.push(cur);
    return out;
  }

  function parseFrontmatter(text) {
    const lines = text.split(/\r?\n/);
    if (lines[0].trim() !== '---') return null;
    let end = -1;
    for (let i = 1; i < lines.length; i++) {
      if (lines[i].trim() === '---') { end = i; break; }
    }
    if (end < 0) return null;
    const fm = {};
    for (let i = 1; i < end; i++) {
      const line = lines[i];
      if (!line.trim() || /^\s*#/.test(line)) continue;
      const m = line.match(/^([A-Za-z0-9_]+)\s*:\s*(.*)$/);
      if (!m) continue;
      const key = m[1];
      let val = m[2];
      if (val.trim() === '') {
        // 支持块状列表：key: 换行后 - item
        const list = [];
        let j = i + 1;
        while (j < end && /^\s*-\s+/.test(lines[j])) {
          list.push(unq(lines[j].replace(/^\s*-\s+/, '').trim()));
          j++;
        }
        if (list.length) { fm[key] = list; i = j - 1; continue; }
      }
      fm[key] = parseScalar(val);
    }
    return { fm, body: lines.slice(end + 1).join('\n') };
  }

  function splitBody(body) {
    const lines = body.split(/\r?\n/);
    let d = -1, r = -1;
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim();
      if (d < 0 && /^##\s*提炼版/.test(t)) d = i;
      else if (r < 0 && /^##\s*原始稿/.test(t)) r = i;
    }
    if (d < 0 && r < 0) return { distilled: '', raw: body.trim() };
    if (d >= 0 && r > d) {
      return { distilled: lines.slice(d + 1, r).join('\n').trim(), raw: lines.slice(r + 1).join('\n').trim() };
    }
    if (d >= 0) return { distilled: lines.slice(d + 1).join('\n').trim(), raw: '' };
    return { distilled: '', raw: lines.slice(r + 1).join('\n').trim() };
  }

  /* ───────── 条目 ───────── */

  function firstLine(s) {
    const line = String(s || '').split(/\r?\n/).find((l) => l.trim());
    return line ? line.trim().slice(0, 60) : '';
  }

  /* AI 推荐的「这几句是一组」：只认 {label, from, to}，from/to 是 units() 的全篇编号。
     解析不了就当没有——整理结果只是锦上添花，绝不能因为它坏了而读不出条目。 */
  function parseGroups(v) {
    let arr = v;
    if (typeof v === 'string') {
      if (!v.trim()) return [];
      try { arr = JSON.parse(v); } catch (e) { return []; }
    }
    if (!Array.isArray(arr)) return [];
    const out = [];
    for (const g of arr) {
      if (!g || typeof g !== 'object') continue;
      const from = Number(g.from), to = Number(g.to);
      if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < from) continue;
      out.push({ label: String(g.label || '').slice(0, 40), from, to });
    }
    return out.slice(0, 12);
  }

  function itemFromText(text, relPath, st) {
    const parsed = parseFrontmatter(text);
    const body = parsed ? parsed.body : text;
    const fm = parsed ? parsed.fm : {};
    const parts = splitBody(body);
    const broken = !parsed;
    return {
      id: typeof fm.id === 'string' && fm.id ? fm.id : 'local-' + hash(relPath).slice(0, 8),
      path: relPath,
      title: (typeof fm.title === 'string' && fm.title.trim()) || firstLine(parts.raw) || '未命名条目',
      summary: typeof fm.summary === 'string' ? fm.summary : '',
      type: typeof fm.type === 'string' && fm.type ? fm.type : 'prompt',
      collection: typeof fm.collection === 'string' ? fm.collection : '',
      tags: Array.isArray(fm.tags) ? fm.tags.filter((t) => typeof t === 'string' && t) : [],
      source: typeof fm.source === 'string' ? fm.source : '',
      lang: typeof fm.lang === 'string' ? fm.lang : 'zh',
      starred: fm.starred === true,
      archived: fm.archived === true,
      needsReview: fm.needs_review === true,
      createdAt: typeof fm.created_at === 'string' ? fm.created_at : '',
      updatedAt: typeof fm.updated_at === 'string' ? fm.updated_at : '',
      lastUsedAt: typeof fm.last_used_at === 'string' ? fm.last_used_at : '',
      useCount: Number(fm.use_count) || 0,
      aiGroups: parseGroups(fm.ai_groups),
      aiSig: typeof fm.ai_sig === 'string' ? fm.ai_sig : '',
      aiDone: fm.ai_done === true,
      aiDistilled: fm.ai_distilled === true,
      distilled: parts.distilled,
      raw: parts.raw,
      broken,
      hash: hash(text),
      mtime: st ? st.modifiedAt : 0,
      size: st ? st.size : 0,
    };
  }

  function serialize(item) {
    /* 两个时间戳必须同源：坏文件被修好时 createdAt 是空的，如果各自取 nowISO()，
       写出来的 created_at 可能比 updated_at 还晚，排序和「存于」就都不可信了。 */
    const created = item.createdAt || item.updatedAt || nowISO();
    const updated = item.updatedAt || created;
    const rows = [
      ['id', yq(item.id)],
      ['title', yq(item.title)],
      ['summary', yq(item.summary || '')],
      ['type', item.type || 'prompt'],
      ['collection', yq(item.collection || '')],
      ['tags', '[' + (item.tags || []).map(yq).join(', ') + ']'],
      ['source', yq(item.source || '')],
      ['lang', item.lang || 'zh'],
      ['starred', item.starred ? 'true' : 'false'],
      ['archived', item.archived ? 'true' : 'false'],
      ['needs_review', item.needsReview ? 'true' : 'false'],
      ['created_at', created],
      ['updated_at', updated],
      ['last_used_at', item.lastUsedAt || ''],
      ['use_count', String(item.useCount || 0)],
    ];
    /* AI 整理留下的痕迹只在有的时候才写：没整理过的条目不该因为多了几行而显得「被改过」。 */
    if (item.aiDone) rows.push(['ai_done', 'true']);
    if (item.aiDistilled) rows.push(['ai_distilled', 'true']);
    if (item.aiSig) rows.push(['ai_sig', yq(item.aiSig)]);
    if (item.aiGroups && item.aiGroups.length) rows.push(['ai_groups', yq(JSON.stringify(item.aiGroups))]);
    const fm = rows.map(([k, v]) => `${k}: ${v}`).join('\n');
    let body = '';
    if (item.distilled && item.distilled.trim()) {
      body += `## 提炼版\n\n${item.distilled.trim()}\n\n`;
    }
    body += `## 原始稿\n\n${(item.raw || '').trim()}\n`;
    return `---\n${fm}\n---\n\n${body}`;
  }

  /* Windows 文件名规则：\ / : * ? " < > | 和控制字符不能出现，结尾的点或空格会被系统悄悄吃掉，
     CON/PRN/AUX/NUL/COM1-9/LPT1-9 是保留设备名（带扩展名也算，CON.md 一样建不出来）。
     集合名会直接变成 items/ 下的文件夹，所以它和文件名都得先过这一关。 */
  const ILLEGAL = /[\\/:*?"<>|\u0000-\u001f]/g;
  const RESERVED = /^(con|prn|aux|nul|com[1-9\u00b9\u00b2\u00b3]|lpt[1-9\u00b9\u00b2\u00b3])$/i;

  function safeSegment(name) {
    const s = String(name || '')
      .replace(ILLEGAL, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 48)          // 先截断再收尾：截断可能把结尾重新变成点或空格
      .replace(/[. ]+$/, '');
    if (!s || s === '.' || s === '..') return '';
    return RESERVED.test(s) ? '_' + s : s;
  }

  /* 集合名 → 安全的相对路径：.. 段直接丢掉（不让它跳出 items/），非法字符去掉，
     总长封顶，免得深层嵌套把整条路径顶过 Windows 的 260 字符。 */
  function safeCollection(col) {
    const out = [];
    let len = 0;
    for (const seg of String(col || '').split(/[\\/]+/)) {
      const s = safeSegment(seg);
      if (!s) continue;
      if (len + s.length + (out.length ? 1 : 0) > 120) break;
      out.push(s);
      len += s.length + (out.length > 1 ? 1 : 0);
    }
    return out.join('/');
  }

  function slugify(title) {
    const s = String(title || '')
      .replace(/[\\/:*?"<>|]/g, ' ')
      .replace(/\s+/g, '-')
      .replace(/[^\w\u4e00-\u9fff\u3040-\u30ff-]/g, '')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    const base = s || '未命名';
    return RESERVED.test(base) ? '_' + base : base;
  }

  /* ───────── Vault ───────── */

  const Vault = {
    root: '',
    readOnly: false,
    items: [],       // 正常条目
    trashed: [],     // 回收站条目
    broken: [],      // 解析失败（待修复）
    config: { vaultPath: '', firstRun: true, statsEnabled: true, sortBy: 'relevance', seeded: false },
    stats: null,
    contexts: [],     // 保存的情境：{ id, name, query, sortBy, view, createdAt }
    _indexCache: {},
    _indexDirty: false,
    _indexTimer: null,
    _writeSeq: 0,     // 每次写盘都会 +1；扫描靠它判断「我扫的过程中有人写过」
    _ownHashes: new Map(),   // id → 我自己最后一次写进磁盘的内容哈希

    /* 配置存两处：
       1) 用户资料目录下的 锦囊/config.json —— 跟着人走，程序挪位置、重装都还在；
       2) Neutralino 自带的 storage —— 放在程序旁边，换个位置就没了，但不需要额外权限。
       读的时候取「保存时间晚的那份」，写的时候两处都写：哪一处坏了，另一处都还能用。 */
    _cfgDir: '',
    configSource: 'none',
    async _configDir() {
      if (this._cfgDir) return this._cfgDir;
      try {
        const data = await NL.os.getPath('data');
        this._cfgDir = data ? await pickNamedDir(data) : '';
      } catch (e) { this._cfgDir = ''; }
      return this._cfgDir;
    },
    async _readConfigFile() {
      try {
        const dir = await this._configDir();
        if (!dir) return null;
        const raw = await readIfExists(join(dir, 'config.json'));
        if (!raw) return null;
        const obj = JSON.parse(raw);
        return obj && typeof obj === 'object' ? obj : null;
      } catch (e) { return null; }
    },
    async _writeConfigFile(obj) {
      try {
        const dir = await this._configDir();
        if (!dir) return false;
        await ensureDir(dir);
        await fs.writeFile(join(dir, 'config.json'), JSON.stringify(obj, null, 2));
        return true;
      } catch (e) { return false; }
    },
    /* 密钥单独放一个文件，不混进 config.json —— 那个文件会被导出来给人看。 */
    async readSecret(name) {
      try {
        const dir = await this._configDir();
        if (!dir) return '';
        const raw = await readIfExists(join(dir, name));
        return raw ? String(raw).trim() : '';
      } catch (e) { return ''; }
    },
    async writeSecret(name, value) {
      try {
        const dir = await this._configDir();
        if (!dir) return false;
        await ensureDir(dir);
        await fs.writeFile(join(dir, name), String(value || ''));
        return true;
      } catch (e) { return false; }
    },

    async loadConfig() {
      let fromStore = null;
      try {
        const raw = await NL.storage.getData(CONFIG_STORE_KEY);
        if (raw) {
          const o = JSON.parse(raw);
          if (o && typeof o === 'object') fromStore = o;
        }
      } catch (e) { /* 首次运行，或者 storage 读不出来 */ }
      const fromFile = await this._readConfigFile();
      const stamp = (o) => (o ? Number(o.savedAt) || 0 : -1);
      const best = stamp(fromFile) >= stamp(fromStore) ? fromFile : fromStore;
      if (best) Object.assign(this.config, best);
      this.configSource = best === fromFile && fromFile ? 'file' : (fromStore ? 'storage' : 'none');
      return this.config;
    },
    async saveConfig() {
      const payload = Object.assign({}, this.config, { savedAt: Date.now() });
      this.config.savedAt = payload.savedAt;
      await this._writeConfigFile(payload);
      try { await NL.storage.setData(CONFIG_STORE_KEY, JSON.stringify(payload)); } catch (e) { /* ignore */ }
    },

    /* exe 所在的文件夹。NL_PATH 给的就是它（Neutralino 自己拿它拼 /resources.neu）；
       个别版本给的是可执行文件本身，那就退到上一级。拿不到就返回空串。 */
    async exeDir() {
      let p = '';
      try { p = norm(String(window.NL_PATH || '')); } catch (e) { p = ''; }
      if (!p) return '';
      if (/\.(exe|app|bin)$/i.test(p) || !(await isDir(p))) {
        const cut = p.lastIndexOf('/');
        if (cut > 0) p = p.slice(0, cut);
      }
      return p;
    },

    /* 库固定放在 exe 旁边：<exe 所在文件夹>/锦囊。
       以前默认放在「文档」下、还得让人选一次文件夹——现在不问了：exe 在哪，库就在哪，
       换台电脑把整个文件夹拷过去就行。
       旁边要是只有一个改名前的「拾遗」，就接着用它，不另起一个空库。 */
    async defaultRoot() {
      const dir = await this.exeDir();
      if (dir) return pickNamedDir(dir);
      return this.docsRoot();
    },

    /* 兜底位置：exe 旁边写不进去时才用（比如装在 Program Files 里）。 */
    async docsRoot() {
      try { return await pickNamedDir(await NL.os.getPath('documents')); } catch (e) { return ''; }
    },

    /* 把以前记住的库位置忘掉：不再认它，也不再往里写。
       两处配置（用户资料目录下的 config.json、程序旁边的 storage）都会跟着改掉。 */
    async forgetVault() {
      if (!this.config.vaultPath) return false;
      delete this.config.vaultPath;
      await this.saveConfig();
      return true;
    },

    /* opts.create = true：文件夹还没有也照样开（第一次用「用默认位置」就是这种情况）。
       不带它的时候，文件夹必须已经在那儿——不然 ensureDir 会把一个被挪走的库原地重建成空壳，
       盘没接上时更糟：一路吞错，最后变成一个空的只读库，看起来就像东西全没了。
       所以先问一句「在不在」，不在就原样抛出去，让启动那一层摆出「上次的库打不开」。 */
    async open(root, opts) {
      const p = norm(root);
      let st = null;
      let miss = null;
      try { st = await fs.getStats(p); } catch (e) { miss = e; }
      if (st && !st.isDirectory) {
        const e = new Error('NE_FS_NOTDIR: ' + p);
        e.code = 'NE_FS_NOTDIR';
        throw e;
      }
      if (!st && !(opts && opts.create)) throw miss || new Error('NE_FS_NOPATH: ' + p);

      this.root = p;
      this.config.vaultPath = p;
      this._ownHashes.clear();   // 换了库，别的库里的「自己写的」不能跟过来
      await this.saveConfig();
      await ensureDir(this.root);
      /* ensureDir 把错误吞掉了（已存在是正常的），但「建不出来」和「已存在」必须分开：
         盘没接上、程序被挪走、同名文件占着位置时，这里会一路吞错，最后开出一个空的只读库，
         看起来就像东西全没了。所以建完再问一句：它现在真的是个文件夹吗？ */
      if (!(await isDir(this.root))) throw miss || new Error('NE_FS_NOPATH: ' + p);
      await ensureDir(join(this.root, ITEMS_DIR));
      await ensureDir(join(this.root, META_DIR));
      await ensureDir(join(this.root, TRASH_DIR));
      await ensureDir(join(this.root, VER_DIR));
      this.readOnly = !(await this.probeWritable());
      await this.loadIndexCache();
      await this.loadStats();
      await this.loadContexts();
      await this.scan();
    },

    /* 「这条是我自己刚写的」——按内容哈希认，不靠时间窗。
       扫描和写入撞在一起时，调用方靠它把自己刚写的改动和外部改动分开；
       外部编辑器随后又改了这个文件，哈希对不上，就仍然会当成外部改动报出来。 */
    ownHash(id) { return this._ownHashes.get(id); },

    async probeWritable() {
      const p = join(this.root, PROBE_FILE);
      try {
        await fs.writeFile(p, String(Date.now()));
        await removeIfExists(p);
        return true;
      } catch (e) {
        return false;
      }
    },

    async loadIndexCache() {
      const raw = await readIfExists(join(this.root, INDEX_FILE));
      this._indexCache = {};
      if (!raw) return;
      try {
        const obj = JSON.parse(raw);
        if (obj && obj.entries) this._indexCache = obj.entries;
      } catch (e) { /* 缓存损坏，重建即可 */ }
    },
    async saveIndexCache() {
      if (!this._indexDirty) return;
      const entries = this._indexEntries();
      try {
        await fs.writeFile(join(this.root, INDEX_FILE), JSON.stringify({ version: 1, entries }));
        this._indexDirty = false;
      } catch (e) { /* 缓存写不进去不影响主流程 */ }
    },

    /* 索引条目只有这一处生成：写盘和刷新内存缓存用的是同一份，不会各算各的。 */
    _indexEntries() {
      const entries = {};
      for (const it of this.items.concat(this.trashed)) {
        entries[it.path] = { mtime: it.mtime, size: it.size, item: it };
      }
      return entries;
    },

    /* 索引缓存是整库一份：1 万条时一个文件十几 MB。
       每存一条就整份重写，编辑会一下一下地卡；攒一攒再写，退出前再落一次。
       缓存本身按 mtime / size 校验，晚写一会儿最多下次多读几个文件，不会读错。 */
    markIndexDirty() {
      this._indexDirty = true;
      if (this._indexTimer) return;
      this._indexTimer = setTimeout(() => {
        this._indexTimer = null;
        this.saveIndexCache();
      }, INDEX_SAVE_DELAY);
    },

    async flushIndex() {
      if (this._indexTimer) { clearTimeout(this._indexTimer); this._indexTimer = null; }
      await this.saveIndexCache();
    },

    async loadStats() {
      const def = {
        enabled: this.config.statsEnabled !== false,
        searches: 0, noResult: 0, copies: 0,
        noResultTerms: {},
        captures: { assistant: 0, paste: 0, import: 0 },
        lastUpdated: nowISO(),
      };
      const raw = await readIfExists(join(this.root, STATS_FILE));
      if (raw) {
        try { Object.assign(def, JSON.parse(raw)); } catch (e) { /* ignore */ }
      }
      this.stats = def;
    },
    async saveStats() {
      if (!this.stats || this.stats.enabled === false) return;
      this.stats.lastUpdated = nowISO();
      try { await fs.writeFile(join(this.root, STATS_FILE), JSON.stringify(this.stats, null, 2)); }
      catch (e) { /* 统计写不进去不该打断使用 */ }
    },
    recordSearch(term, hit) {
      if (!this.stats || this.stats.enabled === false) return;
      this.stats.searches += 1;
      if (!hit) {
        this.stats.noResult += 1;
        const t = term.trim().slice(0, 40);
        if (t) this.stats.noResultTerms[t] = (this.stats.noResultTerms[t] || 0) + 1;
      }
      this.saveStats();
    },
    recordCopy() {
      if (!this.stats || this.stats.enabled === false) return;
      this.stats.copies += 1;
      this.saveStats();
    },
    recordCapture(kind) {
      if (!this.stats || this.stats.enabled === false) return;
      this.stats.captures[kind] = (this.stats.captures[kind] || 0) + 1;
      this.saveStats();
    },
    async clearStats() {
      this.stats = {
        enabled: true, searches: 0, noResult: 0, copies: 0,
        noResultTerms: {}, captures: { assistant: 0, paste: 0, import: 0 },
        lastUpdated: nowISO(),
      };
      await this.saveStats();
    },

    /* 扫描：增量重建。
       opts.force = true 时不看索引缓存，逐个文件重读一遍。
       缓存是按「修改时间 + 字节数」认的：外部工具要是改了内容又把这俩都还原了
       （同步盘、rsync -t、编辑器保留时间戳），增量扫描永远发现不了，
       用户点「重新扫描库」也救不回来——只有真的重读一遍才行。
       自动监听触发的扫描不能带 force：一万条的库每次外部改动都全量重读会卡住。 */
    async scan(opts) {
      const force = !!(opts && opts.force);
      /* 扫描分三步：列目录 → 读文件 → 整体替换内存列表。这三步之间只要发生一次写入
         （自己刚存的那条、回收站还原、外部工具），替换出来的列表就会少一条，
         用户看到的是「刚存的东西在列表里消失了一下」，得等下一次扫描才回来。
         所以扫描期间有人写过就重扫一次，最多三次——写入本身很少，连续撞两次可以忽略。 */
      let res = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        const seq = this._writeSeq;
        res = await this._scanOnce(force);
        if (this._writeSeq === seq) break;
      }
      this.items = res.out;
      this.broken = res.broken;
      this.trashed = res.trashed;
      /* 内存里的索引缓存必须跟着这次扫描的结果走。以前它只在开库时从磁盘读一次，
         之后一直不更新：强制重扫刚读进来的新内容，下一次增量扫描会被开库时的旧条目
         换回去——用户刚点完「重新扫描库」看到新内容，一眨眼又变回旧的。 */
      this._indexCache = this._indexEntries();
      this._indexDirty = true;
      await this.saveIndexCache();
      return { count: res.out.length, broken: res.broken.length };
    },

    /* 任何会改磁盘的写入都要在「开始」和「落盘完成」各记一次：
       这样无论扫描是从写入前开始、还是从写入中途开始，都会被判定为过期。 */
    _bumpWrite() { this._writeSeq = (this._writeSeq || 0) + 1; },

    async _scanOnce(force) {
      const itemsDir = join(this.root, ITEMS_DIR);
      const entries = await listDir(itemsDir);
      const files = entries.filter((e) => {
        const t = String(e.type || '').toUpperCase();
        const name = e.entry || e.path || '';
        return t !== 'DIRECTORY' && /\.md$/i.test(name);
      });

      const seen = new Set();
      const uniq = [];
      for (const e of files) {
        const abs = this._abs(e, itemsDir);
        const rel = this._rel(abs);
        if (seen.has(rel)) continue;
        seen.add(rel);
        uniq.push({ abs, rel });
      }

      /* getStats 并发跑（每条都要一次 IPC），但判定和收集仍按文件顺序走，
         这样 out / toRead 的顺序和以前一样，索引缓存的写入顺序也就没变。 */
      const stats = await mapPool(uniq, STAT_CONCURRENCY, (f) => fs.getStats(f.abs));

      const out = [];
      const broken = [];
      const toRead = [];
      uniq.forEach((f, i) => {
        const st = stats[i];
        if (!st) return;
        const cached = force ? null : this._indexCache[f.rel];
        if (cached && cached.mtime === st.modifiedAt && cached.size === st.size && cached.item) {
          cached.item.mtime = st.modifiedAt;
          cached.item.size = st.size;
          out.push(cached.item);
          return;
        }
        toRead.push({ abs: f.abs, rel: f.rel, st });
      });

      // 分批读，避免一次打太多 IPC
      const BATCH = 40;
      for (let i = 0; i < toRead.length; i += BATCH) {
        const slice = toRead.slice(i, i + BATCH);
        const texts = await Promise.all(slice.map((f) => readIfExists(f.abs)));
        slice.forEach((f, idx) => {
          const text = texts[idx];
          if (text == null) return;
          const item = itemFromText(text, f.rel, f.st);
          if (item.broken) broken.push(item); else out.push(item);
        });
      }

      return { out, broken, trashed: await this._scanTrash() };
    },

    async _scanTrash() {
      const dir = join(this.root, TRASH_DIR);
      const entries = await listDir(dir);
      const files = entries.filter((e) => {
        const name = e.entry || e.path || '';
        return String(e.type || '').toUpperCase() !== 'DIRECTORY' && /\.md$/i.test(name);
      });
      /* 回收站不自动清空，也可能堆几百条；同样并发读，别让启动被它拖住。 */
      const loaded = await mapPool(files, TRASH_CONCURRENCY, async (e) => {
        const name = e.entry || e.path || '';
        const abs = this._abs(e, dir);
        const text = await readIfExists(abs);
        if (text == null) return null;
        let st = null;
        try { st = await fs.getStats(abs); } catch (err) { /* ignore */ }
        const item = itemFromText(text, this._rel(abs), st);
        item.trashed = true;
        item.trashName = name;
        return item;
      });
      return loaded.filter(Boolean);
    },

    _abs(e, baseDir) {
      const p = String(e.path || '');
      if (/^[A-Za-z]:[\\/]/.test(p) || p.startsWith('/')) return norm(p);
      if (p) return join(baseDir, p);
      return join(baseDir, e.entry || '');
    },
    _rel(abs) {
      const a = norm(abs), r = this.root;
      return a.startsWith(r + '/') ? a.slice(r.length + 1) : a;
    },

    /* ── 路径分配 ── */
    async allocPath(item) {
      /* 集合名会直接变成 items/ 下的文件夹：Windows 不允许的字符、.. 越级、保留设备名
         都得先在这里挡掉，否则要么建不出文件夹（保存失败，提示还误导人），
         要么把文件写到 items/ 外面去。落盘时集合名也用规范化后的值，
         这样 frontmatter 里的集合和文件所在的文件夹永远对得上。 */
      const col = safeCollection(item.collection);
      item.collection = col;
      const dir = col ? join(join(this.root, ITEMS_DIR), col) : join(this.root, ITEMS_DIR);
      await ensureDir(dir);
      const base = slugify(item.title);
      let name = base + '.md';
      let n = 2;
      while (await exists(join(dir, name))) {
        const cur = this.items.find((it) => it.path === this._rel(join(dir, name)));
        if (cur && cur.id === item.id) break;
        name = `${base}-${n++}.md`;
      }
      return this._rel(join(dir, name));
    },

    /* ── 写入：冲突检测 + 版本快照 + 近似原子写 ── */
    async save(item, opts = {}) {
      if (this.readOnly) return { ok: false, reason: 'readonly' };
      this._bumpWrite();
      /* 坏文件被「修好保存」时，id 不能留着 local-xxxx 这种占位值，
         否则以后去重、迁移、版本目录都对不上；修好之后也要从「待修复」里摘掉，
         不然同一条会同时出现在两个列表里。 */
      const prevId = item.id;
      const prevCreated = item.createdAt;
      const prevUpdated = item.updatedAt;
      const wasBroken = !!item.broken;
      let brokenIdx = -1;
      if (!item.id || String(item.id).startsWith('local-')) item.id = ulid();
      if (wasBroken) {
        item.broken = false;
        brokenIdx = this.broken.findIndex((it) => it.path === item.path);
        if (brokenIdx >= 0) this.broken.splice(brokenIdx, 1);
      }
      /* 没写进去就不能留下「已经修好」的假象：id、时间戳和待修复名单都还原，
         否则磁盘上它还是个坏文件，界面上却以正常条目存在，两边对不上。 */
      const rollback = () => {
        if (!wasBroken) return;
        item.broken = true;
        item.id = prevId;
        item.createdAt = prevCreated;
        item.updatedAt = prevUpdated;
        if (brokenIdx >= 0 && !this.broken.some((it) => it.path === item.path)) {
          this.broken.splice(Math.min(brokenIdx, this.broken.length), 0, item);
        }
      };
      if (!item.createdAt) item.createdAt = item.updatedAt || nowISO();
      if (!item.updatedAt) item.updatedAt = item.createdAt;
      const text = serialize(item);
      const oldRel = item.path;
      const oldCol = item.collection;
      let abs = join(this.root, oldRel);

      let current = null;
      if (await exists(abs)) current = await fs.readFile(abs);

      if (current !== null && opts.expectHash && hash(current) !== opts.expectHash && !opts.force) {
        rollback();
        return { ok: false, conflict: true, current };
      }

      // 提炼稿变了才留版本
      if (current !== null && opts.snapshot !== false) {
        const prev = itemFromText(current, oldRel, null);
        if (prev.distilled !== item.distilled) {
          await this.snapshot(item.id, current);
        }
      }

      /* 换了集合：文件要搬到新文件夹去。顺序是「先在新位置写好，再删旧文件」，
         中途任何一步失败，旧文件都原封不动，界面上也不会出现
         「内存里说它在某个集合、磁盘上却还在老地方」的状态。 */
      let movedFrom = null;
      if (opts.rehome) {
        const newRel = await this.allocPath(item);   // 顺手把集合名规范化，并建好文件夹
        if (newRel !== oldRel) {
          movedFrom = abs;
          abs = join(this.root, newRel);
          item.path = newRel;
        }
      }

      /* 文件夹建不出来（或被挪走了）时写入必然失败，而底层给的错误码是「文件不存在」，
         照着翻译会变成「目标文件不在了」，用户会去翻回收站。提前探一次，把话说准。 */
      const dir = abs.slice(0, abs.lastIndexOf('/'));
      if (!(await isDir(dir))) {
        rollback();
        if (movedFrom) { item.path = oldRel; item.collection = oldCol; }
        return { ok: false, reason: 'nodir', known: this.items.some((it) => it.id === item.id) };
      }

      try {
        await this._atomicWrite(abs, text);
      } catch (e) {
        rollback();
        if (movedFrom) { item.path = oldRel; item.collection = oldCol; }
        return { ok: false, reason: 'io', error: String(e && e.message || e) };
      }

      /* 旧文件没删掉不算保存失败——新位置已经写好了——但要如实告诉调用方，
         不然重新扫描会扫出两条同 id 的条目，看起来像凭空多了一条。 */
      let stale = null;
      if (movedFrom) {
        try { await removeIfExists(movedFrom); }
        catch (e) { stale = oldRel; }
      }

      let st = null;
      try { st = await fs.getStats(abs); } catch (e) { /* ignore */ }
      item.hash = hash(text);
      this._ownHashes.set(item.id, item.hash);
      item.mtime = st ? st.modifiedAt : Date.now();
      item.size = st ? st.size : text.length;
      item.updatedAt = item.updatedAt || nowISO();
      const idx = this.items.findIndex((it) => it.id === item.id);
      if (idx >= 0) this.items[idx] = item; else this.items.unshift(item);
      this._bumpWrite();
      this.markIndexDirty();
      return stale ? { ok: true, stale } : { ok: true };
    },

    async _atomicWrite(abs, text) {
      const tmp = abs + '.tmp';
      try {
        await fs.writeFile(tmp, text);
        await fs.copy(tmp, abs, { recursive: false, overwrite: true, skip: false });
        await removeIfExists(tmp);
      } catch (e) {
        await removeIfExists(tmp);
        await fs.writeFile(abs, text); // 退化为直接写
      }
    },

    async snapshot(id, text) {
      const dir = join(join(this.root, VER_DIR), id);
      await ensureDir(dir);
      const name = new Date().toISOString().replace(/[:.]/g, '-') + '.md';
      try { await fs.writeFile(join(dir, name), text); } catch (e) { /* 版本失败不阻塞保存 */ }
      // 只留最近 20 个
      const list = (await listDir(dir)).filter((e) => /\.md$/i.test(e.entry || ''));
      if (list.length > 20) {
        const names = list.map((e) => e.entry).sort();
        for (const n of names.slice(0, names.length - 20)) {
          await removeIfExists(join(dir, n));
        }
      }
    },

    async versions(item) {
      const dir = join(join(this.root, VER_DIR), item.id);
      const list = await listDir(dir);
      const names = list
        .filter((e) => /\.md$/i.test(e.entry || ''))
        .map((e) => e.entry)
        .sort()
        .reverse();
      return names.map((n) => ({
        name: n,
        time: n.replace(/\.md$/, '').replace(/T/, ' ').replace(/-(\d{2})-(\d{2})-(\d{3})Z$/, ':$1:$2'),
        path: join(dir, n),
      }));
    },
    async readVersion(v) { return readIfExists(v.path); },

    /* ── 回收站 ── */
    async trash(item) {
      if (this.readOnly) return { ok: false, reason: 'readonly' };
      this._bumpWrite();
      const abs = join(this.root, item.path);
      const text = await readIfExists(abs);
      if (text === null) return { ok: false, reason: 'io' };
      const trashAbs = join(join(this.root, TRASH_DIR), item.id + '.md');
      try {
        await this._atomicWrite(trashAbs, text);
        await removeIfExists(abs);
      } catch (e) {
        return { ok: false, reason: 'io', error: String(e && e.message || e) };
      }
      this.items = this.items.filter((it) => it.id !== item.id);
      item.trashed = true;
      item.trashName = item.id + '.md';
      item.path = this._rel(trashAbs);
      this.trashed.unshift(item);
      this._bumpWrite();
      this.markIndexDirty();
      return { ok: true };
    },

    async restore(item) {
      if (this.readOnly) return { ok: false, reason: 'readonly' };
      this._bumpWrite();
      const trashAbs = join(join(this.root, TRASH_DIR), item.trashName || item.id + '.md');
      const text = await readIfExists(trashAbs);
      if (text === null) return { ok: false, reason: 'io' };
      const fresh = itemFromText(text, '', null);
      fresh.path = await this.allocPath(fresh);
      const abs = join(this.root, fresh.path);
      try {
        await this._atomicWrite(abs, text);
        await removeIfExists(trashAbs);
      } catch (e) {
        return { ok: false, reason: 'io', error: String(e && e.message || e) };
      }
      this.trashed = this.trashed.filter((it) => it.id !== item.id);
      fresh.trashed = false;
      this.items.unshift(fresh);
      this._ownHashes.set(fresh.id, fresh.hash);   // 刚写回 items/ 的就是这份，别让撞上的扫描当成外部新增
      this._bumpWrite();
      this.markIndexDirty();
      return { ok: true, item: fresh };
    },

    async purge(item) {
      if (this.readOnly) return { ok: false, reason: 'readonly' };
      this._bumpWrite();
      await removeIfExists(join(join(this.root, TRASH_DIR), item.trashName || item.id + '.md'));
      await removeIfExists(join(join(this.root, VER_DIR), item.id));
      this.trashed = this.trashed.filter((it) => it.id !== item.id);
      this._bumpWrite();
      this.markIndexDirty();
      return { ok: true };
    },

    /* ── 情境（保存的检索状态） ──
       一个情境 = 名字 + 查询串 + 排序 + 视图。它是「我在做这件事时的桌面」，不是文件夹：
       条目本身不动，换个情境只是换一组筛选条件。
       不存计数：计数会随库变，存了就得每次扫描去维护它，存错了还会骗人。 */
    async loadContexts() {
      this.contexts = [];
      const raw = await readIfExists(join(this.root, CONTEXTS_FILE));
      if (!raw) return this.contexts;
      try {
        const obj = JSON.parse(raw);
        const list = Array.isArray(obj) ? obj : (obj && Array.isArray(obj.contexts) ? obj.contexts : []);
        this.contexts = list
          .filter((c) => c && typeof c.name === 'string' && c.name.trim())
          .map((c) => ({
            id: String(c.id || ''),
            name: c.name.trim().slice(0, 40),
            query: String(c.query || ''),
            sortBy: String(c.sortBy || ''),
            view: String(c.view || 'all'),
            createdAt: String(c.createdAt || ''),
          }));
      } catch (e) { /* 文件坏了就当没有：不打断使用 */ }
      return this.contexts;
    },
    async saveContexts() {
      if (this.readOnly) return false;
      try {
        await fs.writeFile(join(this.root, CONTEXTS_FILE), JSON.stringify({ version: 1, contexts: this.contexts }, null, 2));
        return true;
      } catch (e) { return false; }
    },

    /* ── 随笔（记一笔） ── */
    async addNote(text) {
      const line = `- [${new Date().toLocaleString('zh-CN', { hour12: false })}] ${text.trim()}\n`;
      try { await fs.appendFile(join(this.root, NOTES_FILE), line); return true; }
      catch (e) { return false; }
    },
    async readNotes() {
      const raw = await readIfExists(join(this.root, NOTES_FILE));
      return raw ? raw.split(/\r?\n/).filter((l) => l.trim()) : [];
    },

    /* ── 导出 ── */
    async exportJSON() {
      const data = {
        exportedAt: nowISO(),
        count: this.items.length,
        items: this.items.map((it) => ({
          id: it.id, title: it.title, summary: it.summary, type: it.type,
          collection: it.collection, tags: it.tags, source: it.source,
          starred: it.starred, archived: it.archived, needsReview: it.needsReview,
          createdAt: it.createdAt, updatedAt: it.updatedAt,
          lastUsedAt: it.lastUsedAt, useCount: it.useCount,
          distilled: it.distilled, raw: it.raw,
        })),
      };
      return JSON.stringify(data, null, 2);
    },

    /* ── 导入 ──
       把导出的 JSON 读回来。这份文件是给人备份用的，所以「同一个备份导两次」必须什么都不发生：
       先按 id 认（正常条目和回收站里都算），再按「原始稿 + 提炼稿」的内容认，认出来的一律跳过，
       而且跳过时一步磁盘都不碰——要是顺手分配了路径，就会凭空建出空文件夹，
       同名文件也可能被重写一遍，字节就变了。
       写入必须一条一条来，不能并发：allocPath 和 save 都要先看磁盘上有没有同名文件，
       两条同时跑会抢到同一个文件名，后写的那条悄悄盖掉先写的那条。
       每条都当外来数据洗一遍：类型、标签、布尔、时间戳只认自己认识的样子，认不出就退到默认值，
       这样一份被改坏或手写过的文件也导得进来，不会把脏值写进 frontmatter。
       单条写失败只记一条、继续导下一条——一条坏数据不该让整批导入作废。
       不补 AI 字段：导出里本来就没有，导入回来的条目不该假装被 AI 整理过。 */
    async importJSON(text) {
      /* 只读库先说不行：解析、分配路径、写文件一律都不做。 */
      if (this.readOnly) return { ok: false, reason: 'readonly' };

      let parsed = null;
      try { parsed = JSON.parse(typeof text === 'string' ? text : ''); }
      catch (e) { return { ok: false, reason: 'badjson' }; }

      /* 只认导出的两种形状：{ items: [...] } 和裸数组。别的（哪怕是合法 JSON）都不是备份文件。 */
      const entries = Array.isArray(parsed)
        ? parsed
        : (parsed && typeof parsed === 'object' && Array.isArray(parsed.items) ? parsed.items : null);
      if (!entries) return { ok: false, reason: 'notshiyi' };

      /* 类型只认界面认得的那几种（app.js 的 TYPE_LABEL / ai.js 的 TYPES）：认不出的归到提示词，
         总比留一个界面显示不出来的类型强。 */
      const TYPES = ['prompt', 'note', 'doc', 'link', 'snippet', 'idea'];
      const str = (v) => (typeof v === 'string' ? v : '');
      const tagsOf = (v) => {
        if (!Array.isArray(v)) return [];
        const out = [];
        for (const t of v) {
          if (typeof t !== 'string') continue;
          const s = t.trim().slice(0, 24).trim();
          if (!s || out.includes(s)) continue;
          out.push(s);
          if (out.length >= 8) break;
        }
        return out;
      };

      let added = 0;
      let skipped = 0;
      let failed = 0;
      let firstError = '';
      let sawError = false;
      const noteError = (msg) => {
        if (sawError) return;
        sawError = true;
        firstError = String(msg == null ? '' : msg);
      };

      for (const e of entries) {
        try {
          if (!e || typeof e !== 'object' || Array.isArray(e)) { skipped += 1; continue; }
          const raw = str(e.raw).trim();
          const distilled = str(e.distilled).trim();
          if (!raw && !distilled) { skipped += 1; continue; }

          /* local- 开头的是扫描时给坏文件编的占位 id，不是真 id：换一条新的，
             否则同一份备份导两次会多出两条一模一样的。 */
          const idIn = str(e.id);
          const id = idIn && idIn.trim() && !idIn.startsWith('local-') ? idIn : ulid();
          if (this.items.some((it) => it.id === id) || this.trashed.some((it) => it.id === id)) { skipped += 1; continue; }
          if (this.items.some((it) => str(it.raw).trim() === raw && str(it.distilled).trim() === distilled)) { skipped += 1; continue; }

          /* 两个时间戳必须同源：缺一个就两个都取现在，不然 created_at 会比 updated_at 还晚。 */
          let createdAt = str(e.createdAt);
          let updatedAt = str(e.updatedAt);
          if (!createdAt || !updatedAt) {
            const now = nowISO();
            createdAt = now;
            updatedAt = now;
          }

          const item = {
            id,
            title: str(e.title).trim() || firstLine(raw) || '未命名条目',
            summary: str(e.summary),
            type: TYPES.includes(e.type) ? e.type : 'prompt',
            collection: str(e.collection),
            tags: tagsOf(e.tags),
            source: str(e.source),
            lang: str(e.lang) || 'zh',
            starred: e.starred === true,
            archived: e.archived === true,
            needsReview: e.needsReview === true,
            createdAt,
            updatedAt,
            lastUsedAt: str(e.lastUsedAt),
            useCount: Number.isInteger(e.useCount) && e.useCount >= 0 ? e.useCount : 0,
            distilled,
            raw,
            hash: '', mtime: 0, size: 0,
          };
          /* 落盘只走 allocPath + save：路径规范化、建文件夹、原子写、冲突检测都在里面，
             自己另写一遍就可能把文件写到库外面去。 */
          item.path = await this.allocPath(item);
          const res = await this.save(item, { force: true, snapshot: false });
          if (res && res.ok) added += 1;
          else { failed += 1; noteError((res && (res.error || res.reason)) || ''); }
        } catch (err) {
          /* 单条里的意外错误只记一条，不让整批导入跟着作废。 */
          failed += 1;
          noteError((err && err.message) || err);
        }
      }

      return { ok: true, added, skipped, failed, firstError };
    },
  };

  SY.Vault = Vault;
  SY.util = { ulid, hash, nowISO, slugify, safeSegment, safeCollection, join, norm, ensureDir, exists, readIfExists, removeIfExists, listDir };
  SY.serialize = serialize;
  SY.itemFromText = itemFromText;
})();
