/* 开发用本地服务：把 resources/ 原样端出来，但把 Neutralino 换成 mock，
   并把 mock 的文件系统请求桥接到 .dev/work/ 里的临时库。
   只监听 127.0.0.1；文件操作被限制在 .dev/work/ 下，绝不会碰到你真实的库。

   node .dev/server.mjs            # 默认 http://127.0.0.1:5173
   PORT=6001 node .dev/server.mjs */
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSeed, SEED_DIR } from './seed.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const RESOURCES = path.join(ROOT, 'resources');
/* QUIVER_DEV_WORK 可把临时库挪到别处，好让自检脚本和正在用的开发服务并存 */
const WORK = process.env.QUIVER_DEV_WORK
  ? path.resolve(process.env.QUIVER_DEV_WORK)
  : path.join(HERE, 'work');
const PORT = Number(process.env.PORT) || 5173;

/* 虚拟路径 → 真实目录。mock 只知道这几个虚拟根，其余一律拒绝。
   顺序要紧：/app/锦囊 必须排在 /app 前面，/home/dev/Documents 必须排在 /home/dev 前面，
   否则会被更宽的那条吃掉。
   第一个挂载点就是「exe 旁边的库」——应用默认开的就是它（NL_PATH=/app）。 */
const MOUNTS = [
  { v: '/app/锦囊', r: path.join(WORK, 'app', '锦囊') },
  { v: '/app', r: path.join(WORK, 'app') },
  { v: '/home/dev/Documents', r: path.join(WORK, 'documents') },
  { v: '/home/dev', r: path.join(WORK, 'home') },
];

function realPath(vp) {
  const p = String(vp || '').replace(/\\/g, '/').replace(/\/+$/, '') || '/';
  /* 模拟「移动硬盘没接上」：/gone/… 一律按 ENOENT 报错，
     用来验证「上次的库打不开」那条引导（不能把人踢回重新初始化）。 */
  if (p === '/gone' || p.startsWith('/gone/')) {
    const e = new Error('ENOENT: no such file or directory, ' + vp);
    e.code = 'ENOENT';
    throw e;
  }
  for (const m of MOUNTS) {
    if (p === m.v) return m.r;
    if (p.startsWith(m.v + '/')) {
      const rel = p.slice(m.v.length + 1);
      const abs = path.join(m.r, rel);
      if (!abs.startsWith(m.r)) throw new Error('NE_FS_PATHESC: ' + vp);
      return abs;
    }
  }
  throw new Error('NE_FS_NOPATHE: ' + vp);
}

function ensureWork() {
  if (!fs.existsSync(SEED_DIR)) buildSeed(SEED_DIR);
  for (const m of MOUNTS) {
    /* Windows 上刚写完一大批文件时，目录偶尔会被杀毒/索引占住，rmSync 直接 EPERM，
       整个服务就跟着死了。删不掉就多试几次，实在删不掉就退而求其次：清空里面的东西。 */
    let removed = false;
    for (let i = 0; i < 6 && !removed; i++) {
      try { fs.rmSync(m.r, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); removed = true; }
      catch (e) { if (i === 5) console.warn('  清空 ' + m.r + ' 失败（' + e.code + '），改为逐个删除内容'); }
    }
    if (!removed) {
      for (const name of fs.readdirSync(m.r)) {
        try { fs.rmSync(path.join(m.r, name), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
        catch (e) { console.warn('  删不掉 ' + name + '（' + e.code + '）'); }
      }
    }
    fs.mkdirSync(m.r, { recursive: true });
  }
  fs.cpSync(SEED_DIR, MOUNTS[0].r, { recursive: true });
  fs.mkdirSync(MOUNTS[1].r, { recursive: true });
}

let changeSeq = 1;
let watcher = null;
let watchTimer = null;
let lastFingerprint = null;

function itemsDir() {
  return path.join(MOUNTS[0].r, 'items');
}

/* 便宜的指纹：items 下每个文件的相对路径 + size + mtimeMs，排序后拼起来。
   只算文件不算目录——Windows 上目录元数据一变就可能冒通知，但那不算内容变化；
   靠指纹过滤掉「内容没变」的通知，免得白烧 CPU、每 1.2 秒打扰一次页面。 */
function itemsFingerprint() {
  const base = itemsDir();
  const parts = [];
  const walk = (dir, rel) => {
    let list;
    try { list = fs.readdirSync(dir, { withFileTypes: true }); }
    catch (e) { return; }
    for (const d of list) {
      const abs = path.join(dir, d.name);
      const r = rel ? rel + '/' + d.name : d.name;
      if (d.isDirectory()) { walk(abs, r); continue; }
      if (!d.isFile()) continue;
      try {
        const st = fs.statSync(abs);
        parts.push(r + '|' + st.size + '|' + st.mtimeMs);
      } catch (e) { /* 扫描期间被删掉的文件直接跳过 */ }
    }
  };
  walk(base, '');
  parts.sort();
  return parts.join('\n');
}

function closeWatcher() {
  if (watchTimer) { clearTimeout(watchTimer); watchTimer = null; }
  if (watcher) {
    try { watcher.close(); } catch (e) { /* 已经失效的句柄，关不掉也无所谓 */ }
    watcher = null;
  }
}

/* 一次写操作会触发好几条事件，防抖攒一下再算指纹，避免同一改动涨多次 seq */
function onWatchEvent() {
  if (watchTimer) clearTimeout(watchTimer);
  watchTimer = setTimeout(() => {
    watchTimer = null;
    const fp = itemsFingerprint();
    if (fp !== lastFingerprint) {
      lastFingerprint = fp;
      changeSeq += 1;
    }
  }, 120);
}

/* 重置临时库会把 items 整个删掉重建，旧句柄挂在已删除的目录上会空转，
   所以每次重置后都要先关旧句柄、再对重建好的目录重新挂一个。 */
function watchWork() {
  closeWatcher();
  try {
    const dir = itemsDir();
    lastFingerprint = itemsFingerprint();
    watcher = fs.watch(dir, { recursive: true }, onWatchEvent);
    watcher.on('error', (e) => {
      console.warn('  watcher 出错（' + ((e && e.code) || e) + '），已关闭');
      closeWatcher();
    });
  } catch (e) {
    watcher = null;
    /* 监听不上就靠 mock 自己的轮询兜底 */
  }
}

/* ── 文件系统桥 ── */
const OPS = {
  async readDirectory({ path: p, recursive }) {
    const abs = realPath(p);
    const out = [];
    const walk = async (dir, rel) => {
      const list = await fsp.readdir(dir, { withFileTypes: true });
      for (const d of list) {
        const r = rel ? rel + '/' + d.name : d.name;
        out.push({ entry: d.name, path: r, type: d.isDirectory() ? 'DIRECTORY' : 'FILE' });
        if (d.isDirectory() && recursive) await walk(path.join(dir, d.name), r);
      }
    };
    await walk(abs, '');
    return out;
  },
  async readFile({ path: p }) {
    return fsp.readFile(realPath(p), 'utf8');
  },
  async writeFile({ path: p, data }) {
    const abs = realPath(p);
    await fsp.writeFile(abs, String(data), 'utf8');
    changeSeq += 1;
    return null;
  },
  async appendFile({ path: p, data }) {
    await fsp.appendFile(realPath(p), String(data), 'utf8');
    changeSeq += 1;
    return null;
  },
  async createDirectory({ path: p }) {
    await fsp.mkdir(realPath(p), { recursive: true });
    return null;
  },
  async remove({ path: p }) {
    await fsp.rm(realPath(p), { recursive: true, force: false });
    changeSeq += 1;
    return null;
  },
  async copy({ src, dest, opts }) {
    const s = realPath(src), d = realPath(dest);
    if (!opts || !opts.overwrite) {
      if (fs.existsSync(d)) throw new Error('NE_FS_ALEXISTS: ' + dest);
    }
    await fsp.copyFile(s, d);
    changeSeq += 1;
    return null;
  },
  async getStats({ path: p }) {
    const st = await fsp.stat(realPath(p));
    return {
      size: st.size,
      isFile: st.isFile(),
      isDirectory: st.isDirectory(),
      createdAt: st.birthtimeMs,
      modifiedAt: st.mtimeMs,
    };
  },
  async createWatcher() { return 1; },
  async removeWatcher() { return null; },
  /* 不管在不在都删掉：mock 用它清「记住的库」，好验证首次引导。 */
  async wipe({ path: p }) {
    await fsp.rm(realPath(p), { recursive: true, force: true });
    changeSeq += 1;
    return null;
  },
};

/* 真模型测试用的密钥：只放在 .dev/ai-key.txt（已被 .gitignore 挡住），不写进代码、不进对话。
   只有页面带 ?ai=real 时才注入，而且只发给本机 127.0.0.1 的这个开发服务。 */
const AI_KEY_FILE = path.join(HERE, 'ai-key.txt');
function mockSource(req) {
  let src = fs.readFileSync(path.join(HERE, 'mock.js'), 'utf8');
  let key = '';
  try { key = fs.readFileSync(AI_KEY_FILE, 'utf8').trim(); } catch (e) { key = ''; }
  const ref = String(req.headers.referer || '');
  if (key && /[?&]ai=real(&|$)/.test(ref)) {
    src += '\n/* 开发服务注入的密钥（只在 ?ai=real 时） */\n'
      + 'try { localStorage.setItem("nl.storage.shiyi_aiKey", ' + JSON.stringify(key) + '); } catch (e) {}\n';
  }
  return src;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.md': 'text/markdown; charset=utf-8',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function send(res, code, body, type = 'application/json; charset=utf-8') {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body));
  res.writeHead(code, {
    'Content-Type': type,
    'Content-Length': buf.length,
    'Cache-Control': 'no-store',
  });
  res.end(buf);
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch (e) { return {}; }
}

/* ── 假的 OpenAI 兼容接口：只给「自动整理」做端到端验证，不碰真模型、不出这台电脑 ──
   地址写成 /__dev/ai/<mode>/v1/...，mode 决定这一回怎么回：
     ok（默认）  正常返回一份整理结果
     delay<毫秒>  正常返回，但先拖一会儿（看「整理中」和「期间用户改过就不覆盖」）
     slow        一直不回，用来验证超时
     http500     接口报错
     garbage     返回的根本不是 JSON
     notjson     返回的是 JSON，但 content 里不是 JSON
     empty       没有 choices
   每收到一次请求就记一行（GET /__dev/ai-log 能取），用来确认「到底把什么发出去了」。 */
const aiLog = [];
function fakeAiContent(body) {
  const msgs = (body && body.messages) || [];
  const sys = String((msgs[0] || {}).content || '');
  const user = String((msgs[msgs.length - 1] || {}).content || '');
  const m = user.match(/<<<\n([\s\S]*?)\n>>>/);
  const raw = m ? m[1] : user;
  /* 发过来的是带编号的句子：模型只要照着编号说「这几句是一组」就行。 */
  const rows = raw.split('\n')
    .map((l) => { const mm = l.match(/^\[(\d+)\]\s?(.*)$/); return mm ? { n: Number(mm[1]), text: mm[2].trim() } : null; })
    .filter(Boolean);
  const first = ((rows[0] && rows[0].text) || raw.split('\n').find((l) => l.trim()) || '').trim().slice(0, 14);
  /* 假模型把前一半、后一半各算一组，标签取那一组第一句的开头——
     够真：编号越界、单句成组这些毛病都能被 ai.js 那一关挡掉。 */
  const groups = [];
  if (rows.length >= 4) {
    const cut = Math.floor(rows.length / 2);
    const label = (r) => r.text.replace(/\s+/g, ' ').slice(0, 6) || '这一组';
    if (cut - 1 >= 1) groups.push({ label: label(rows[0]), from: rows[0].n, to: rows[cut - 1].n });
    if (rows.length - cut >= 2) groups.push({ label: label(rows[cut]), from: rows[cut].n, to: rows[rows.length - 1].n });
  }
  /* 文稿只许原样摘：假模型也照做，端到端才看得出这条规则有没有生效。 */
  const isDoc = /原样摘出/.test(sys);
  return JSON.stringify({
    title: '模型给的标题：' + first,
    summary: '模型写的一句话摘要，用以后会搜的说法',
    tags: ['写作', '论文'],
    type: isDoc ? 'doc' : 'prompt',
    collection: '写作',
    distilled: isDoc ? rows.slice(0, 2).map((r) => r.text).join('\n') : '请把 {{内容}} 整理成 {{格式}}，保留原来的语气。',
    groups,
  });
}

async function fakeAi(req, res, url, mode, tail) {
  if (tail === 'models' && req.method === 'GET') {
    aiLog.push({ t: Date.now(), op: 'models', mode, auth: !!req.headers.authorization });
    if (mode === 'http500') return send(res, 500, JSON.stringify({ error: { message: 'fake boom' } }));
    /* 「测试连接」也要能拖一会儿：秒回的话，点了按钮之后那段等待根本看不见，
       「点一下页面就闪」这类问题在开发里就验不出来。 */
    const waitModels = /^delay(\d+)$/.exec(mode);
    if (waitModels) await new Promise((r) => setTimeout(r, Math.min(Number(waitModels[1]), 8000)));
    return send(res, 200, JSON.stringify({ data: [
      { id: 'fake-mini' }, { id: 'qwen2.5:7b' }, { id: 'llama3.1:8b' }, { id: 'deepseek-r1:7b' },
      { id: 'gemma2:9b' }, { id: 'phi4' }, { id: 'mistral-nemo' }, { id: 'qwen2.5-coder:7b' },
      { id: 'yi:9b' }, { id: 'glm4:9b' }, { id: 'bge-m3' },
    ] }));
  }
  if (tail === 'chat/completions' && req.method === 'POST') {
    const body = await readBody(req);
    const user = String((((body.messages || [])[1] || {}).content) || '');
    aiLog.push({
      t: Date.now(), op: 'chat', mode,
      model: body.model,
      auth: !!req.headers.authorization,
      sentChars: user.length,
      sentHead: user.slice(0, 160),
    });
    console.log(`  [假AI] ${mode}  model=${body.model}  发出 ${user.length} 字  密钥=${req.headers.authorization ? '带' : '无'}`);
    if (mode === 'slow') {
      const timer = setTimeout(() => send(res, 200, JSON.stringify({ choices: [{ message: { content: '{}' } }] })), 120000);
      req.on('close', () => clearTimeout(timer));
      return;
    }
    if (mode === 'http500') return send(res, 500, JSON.stringify({ error: { message: 'fake boom' } }));
    if (mode === 'garbage') return send(res, 200, 'not json at all', 'text/plain; charset=utf-8');
    if (mode === 'notjson') {
      return send(res, 200, JSON.stringify({ choices: [{ message: { content: '对不起，我今天不想输出 JSON' } }] }));
    }
    if (mode === 'empty') return send(res, 200, JSON.stringify({ choices: [] }));
    const reply = () => send(res, 200, JSON.stringify({
      id: 'fake', object: 'chat.completion', model: body.model,
      choices: [{ index: 0, message: { role: 'assistant', content: fakeAiContent(body) }, finish_reason: 'stop' }],
    }));
    const wait = /^delay(\d+)$/.exec(mode);
    if (wait) {
      const timer = setTimeout(reply, Math.min(20000, Number(wait[1]) || 1500));
      req.on('close', () => clearTimeout(timer));
      return;
    }
    return reply();
  }
  return send(res, 404, JSON.stringify({ error: { message: 'fake ai: 没有这个接口 ' + tail } }));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const p = decodeURIComponent(url.pathname);

  if (p === '/__dev/mock.js') {
    return send(res, 200, mockSource(req), MIME['.js']);
  }
  if (p === '/__dev/ai-log') {
    return send(res, 200, JSON.stringify({ calls: aiLog.slice(-40) }));
  }
  const ai = p.match(/^\/__dev\/ai\/(?:([a-z0-9]+)\/)?v1\/(.+)$/);
  if (ai) return fakeAi(req, res, url, ai[1] || 'ok', ai[2]);
  if (p === '/__dev/changes') {
    return send(res, 200, JSON.stringify({ seq: changeSeq }));
  }
  /* 把界面塞进一个指定尺寸的 iframe 里看：内置浏览器的视口只有几百像素宽，
     直接打开看到的永远是窄屏布局。?w=1920&h=1080&x=0&y=0 看左上一块，
     &scale=0.3 看整屏缩略。只读，不碰库。 */
  if (p === '/__dev/frame') {
    const q = url.searchParams;
    const w = Math.max(320, Math.min(3840, Number(q.get('w')) || 1920));
    const h = Math.max(240, Math.min(2400, Number(q.get('h')) || 1080));
    const x = Number(q.get('x')) || 0;
    const y = Number(q.get('y')) || 0;
    const scale = Number(q.get('scale')) || 1;
    const app = q.get('app') || '/';
    const html = `<!doctype html><meta charset="utf-8"><title>frame ${w}x${h} @${x},${y}</title>
<style>
  html, body { margin: 0; height: 100%; background: #2a2a2a; overflow: hidden; }
  #stage { position: relative; width: 100vw; height: 100vh; overflow: hidden; }
  #f { position: absolute; border: 0; background: #fff; transform-origin: 0 0;
       left: ${-x}px; top: ${-y}px; width: ${w}px; height: ${h}px; transform: scale(${scale}); }
</style>
<div id="stage"><iframe id="f" src="${app.replace(/"/g, '&quot;')}"></iframe></div>`;
    return send(res, 200, html, 'text/html; charset=utf-8');
  }
  if (p === '/__dev/reset' && req.method === 'POST') {
    closeWatcher();
    ensureWork();
    watchWork();
    changeSeq += 1;
    return send(res, 200, JSON.stringify({ ok: true }));
  }
  if (p === '/__dev/fs' && req.method === 'POST') {
    const body = await readBody(req);
    const op = OPS[body.op];
    if (!op) return send(res, 200, JSON.stringify({ ok: false, code: 'NE_FS_OPUNKNOWN', message: String(body.op) }));
    try {
      const value = await op(body);
      return send(res, 200, JSON.stringify({ ok: true, value: value === undefined ? null : value }));
    } catch (e) {
      return send(res, 200, JSON.stringify({
        ok: false,
        code: (e && e.code) || 'NE_FS_ERR',
        message: String((e && e.message) || e),
      }));
    }
  }

  /* 静态资源：把 neutralino.js 换成 mock，其余原样 */
  const rel = p === '/' ? '/index.html' : p;
  if (rel === '/js/neutralino.js') {
    return send(res, 200, mockSource(req), MIME['.js']);
  }
  const abs = path.join(RESOURCES, rel);
  if (!abs.startsWith(RESOURCES)) return send(res, 403, 'forbidden', 'text/plain');
  let data;
  try { data = await fsp.readFile(abs); }
  catch (e) { return send(res, 404, 'not found: ' + rel, 'text/plain'); }

  if (rel === '/index.html') {
    data = Buffer.from(
      data.toString('utf8').replace(
        '<script src="/js/neutralino.js"></script>',
        '<script src="/__dev/mock.js"></script>'
      )
    );
  }
  return send(res, 200, data, MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream');
});

ensureWork();
watchWork();
server.listen(PORT, '127.0.0.1', () => {
  console.log(`quiver dev harness  http://127.0.0.1:${PORT}/`);
  console.log(`  库     -> ${MOUNTS[0].r}（exe 旁边，NL_PATH=/app）`);
  console.log(`  文档   -> ${MOUNTS[2].r}`);
  console.log(`  配置   -> ${MOUNTS[3].r}（偏好写在这里，跨刷新留着）`);
  console.log(`  reset  -> curl -X POST http://127.0.0.1:${PORT}/__dev/reset`);
});
