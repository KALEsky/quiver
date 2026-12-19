/* Neutralino 的浏览器替身：只给 .dev/ 里的界面副本用。
   - 文件系统走 /__dev/fs，落到 .dev/work/ 的临时库，碰不到真实数据
   - 窗口 / 退出 / 剪贴板都只记账，不真的弹窗、不真的退出
   - 库固定在 exe 旁边：NL_PATH 默认 /app，所以库是 /app/锦囊（和真机一样，不用再选文件夹）
   URL 参数可以摆状态：
     ?exedir=/gone           假装 exe 装在一个读不到的地方（验证「库打不开」）
     ?reset=1                清掉本地配置并把临时库重置成种子
     ?nostore=1              storage 整个读不出来（程序挪了位置 / 重装）：只靠文件里的配置
     ?ai=ok|delay1500|slow…  预设「后台整理」：指向这台机器上的假模型
     ?ai=real&aibase=…&aimodel=…  预设「后台整理」：指向真模型（两个参数都要给；密钥由开发服务从 .dev/ai-key.txt 注入）
     ?theme=light|dark|system 外观
     ?readonly=1             所有写入失败（验证只读模式）
     ?failwrite=1            只有保存失败（验证写入失败提示）
     ?open=/path/x.json      「导入 JSON」的文件选择框返回什么（不给就是取消） */
(function () {
  'use strict';

  const qs = new URLSearchParams(location.search);
  const dev = (window.__dev = {
    calls: [], clipboard: '', opened: [], exited: false, events: [], seq: 0,
    log(kind, detail) { this.calls.push({ kind, detail, t: Date.now() }); },
    emit(name, data) { dispatch(name, data); },
  });

  const PREFIX = 'nl.storage.';
  const NOSTORE = qs.get('nostore') === '1';
  /* Neutralino 的 storage 只认 [a-zA-Z0-9_-]{1,50}，带点的 key 会被服务端直接拒掉。
     开发环境照着这条规矩来——否则「记住密钥」这类功能在开发里永远没事，装出来才发现根本没存住。 */
  const KEY_RE = /^[a-zA-Z0-9_-]{1,50}$/;
  const badKey = (key) => new Error('storage key 不合法（只认字母、数字、下划线、连字符）：' + key);
  const storage = {
    async setData(key, data) {
      if (!KEY_RE.test(key)) throw badKey(key);
      if (NOSTORE) throw new Error('NE_ST_NOSTKEX: ' + key);
      localStorage.setItem(PREFIX + key, String(data));
      return null;
    },
    async getData(key) {
      if (!KEY_RE.test(key)) throw badKey(key);
      if (NOSTORE) throw new Error('NE_ST_NOSTKEX: ' + key);
      const v = localStorage.getItem(PREFIX + key);
      if (v === null) throw new Error('NE_ST_NOSTKEX: ' + key);
      return v;
    },
    async removeData(key) {
      if (!KEY_RE.test(key)) throw badKey(key);
      if (NOSTORE) throw new Error('NE_ST_NOSTKEX: ' + key);
      localStorage.removeItem(PREFIX + key);
      return null;
    },
  };

  /* ── 事件 ── */
  const handlers = new Map();
  function dispatch(name, data) {
    dev.events.push({ name, data });
    const list = handlers.get(name) || [];
    for (const fn of list.slice()) { try { fn({ detail: data }); } catch (e) { console.error(e); } }
  }

  /* ── 文件系统（HTTP 桥） ── */
  let ready = Promise.resolve();
  /* rawBridge 不等闸门：init 里「先把记住的库清掉」那一步自己就排在闸门后面，
     再让它等闸门就成了自己等自己，整个页面会卡在第一次文件操作上。 */
  async function rawBridge(op, args) {
    const res = await fetch('/__dev/fs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({ op }, args)),
    });
    const out = await res.json();
    if (!out.ok) {
      const err = new Error(out.message || out.code || 'NE_FS_ERR');
      err.code = out.code;
      throw err;
    }
    return out.value;
  }
  async function bridge(op, args) {
    await ready;
    return rawBridge(op, args);
  }

  const READONLY = qs.get('readonly') === '1';
  const FAILWRITE = qs.get('failwrite') === '1';
  /* 这两个开关可以在运行时改（window.__dev.readonly = false），
     用来验证「中途恢复可写」这类流程：比如换一个可写文件夹之后，只读横幅该撤掉。 */
  dev.readonly = READONLY;
  dev.failwrite = FAILWRITE;
  const guardWrite = (op, path) => {
    if (dev.readonly) { const e = new Error('NE_FS_WRPERM: ' + op); e.code = 'NE_FS_WRPERM'; throw e; }
    /* 探针文件要放行：库打开时会写一次 .shiyi/.write-probe 来判断能不能写，
       连它一起拦掉的话，?failwrite=1 就变成「只读模式」，验证不到写入失败的提示。 */
    const isProbe = /[\\/]\.shiyi[\\/]\.write-probe$/.test(String(path || ''));
    if (dev.failwrite && !isProbe && (op === 'writeFile' || op === 'copy' || op === 'appendFile')) {
      const e = new Error('NE_FS_WRPERM: ' + op); e.code = 'NE_FS_WRPERM'; throw e;
    }
  };

  const filesystem = {
    async readDirectory(path, opts) { return bridge('readDirectory', { path, recursive: !!(opts && opts.recursive) }); },
    async readFile(path) { return bridge('readFile', { path }); },
    async writeFile(path, data) { guardWrite('writeFile', path); return bridge('writeFile', { path, data }); },
    async appendFile(path, data) { guardWrite('appendFile', path); return bridge('appendFile', { path, data }); },
    async createDirectory(path) { guardWrite('createDirectory', path); return bridge('createDirectory', { path }); },
    async remove(path) { guardWrite('remove', path); return bridge('remove', { path }); },
    async copy(src, dest, opts) { guardWrite('copy', dest); return bridge('copy', { src, dest, opts: opts || {} }); },
    async getStats(path) { return bridge('getStats', { path }); },
    async createWatcher(path) { dev.log('createWatcher', path); return 1; },
    async removeWatcher(id) { dev.log('removeWatcher', id); return null; },
  };

  /* ── 其它命名空间：只记账 ── */
  const noop = (name) => async (...args) => { dev.log(name, args); return null; };

  window.NL_MODE = 'window';
  window.NL_PORT = 0;
  window.NL_ARGS = [];
  window.NL_TOKEN = 'dev';
  window.NL_APPID = 'com.shiyi.app';
  window.NL_PATH = qs.get('exedir') || '/app';
  window.NL_DATAPATH = '/';
  window.NL_OS = 'Windows';
  window.NL_CWD = '/';
  window.NL_RESMODE = 'bundle';

  window.Neutralino = {
    init() {
      /* 状态预设 */
      if (qs.get('reset') === '1') {
        for (const k of Object.keys(localStorage)) {
          if (k.startsWith(PREFIX) || k === 'shiyi.theme') localStorage.removeItem(k);
        }
        ready = fetch('/__dev/reset', { method: 'POST' }).then(() => {}).catch(() => {});
      }
      /* 库不再由这里指定：应用自己去开 <NL_PATH>/锦囊。 */
      {
        /* 应用读的是 storage 里的 shiyi_config（key 里不能带点，见上面 KEY_RE）和
           <data>/锦囊/config.json，两边比 savedAt 取新的。预设要真生效，就得写进这个 key，
           并且盖一个比文件里更新的时间戳。 */
        const STORE_KEY = PREFIX + 'shiyi_config';
        const cfg = {
          statsEnabled: true,
          sortBy: 'relevance',
        };
        if (qs.get('theme')) cfg.theme = qs.get('theme');
        /* 自动整理的设置要跨刷新留着：不然每次打开页面都被这份预设覆盖掉，
           没法验证「开启之后粘贴会发请求」这类流程。?reset=1 仍然会把它清干净。 */
        const aiMode = qs.get('ai');
        if (aiMode === 'real') {
          /* 真模型：地址和模型名都必须从地址栏给（?ai=real&aibase=…&aimodel=…）。
             这里不写任何默认地址——仓库里不该出现谁的私有网关，忘了给就明说。
             密钥不写进地址栏、也不写进代码：开发服务看到 ai=real 时，会把
             .dev/ai-key.txt 里的密钥塞进 storage（那个文件已被 .gitignore 挡住）。 */
          const base = qs.get('aibase');
          const model = qs.get('aimodel');
          if (base && model) {
            cfg.ai = { enabled: true, baseUrl: base, model, rememberKey: true };
            cfg.savedAt = Date.now();
          } else {
            console.warn('?ai=real 需要同时给 aibase=… 和 aimodel=…，'
              + '例如 ?ai=real&aibase=http://127.0.0.1:11434/v1&aimodel=qwen2.5:7b');
          }
        } else if (aiMode) {
          /* 指向这台机器上的假模型（同源，不出这台电脑） */
          cfg.ai = {
            enabled: true,
            baseUrl: location.origin + '/__dev/ai/' + aiMode + '/v1',
            model: 'fake-mini',
            rememberKey: false,
            timeoutMs: 8000,
          };
          cfg.savedAt = Date.now();
        } else {
          try {
            const prev = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {};
            if (prev.ai) cfg.ai = prev.ai;
          } catch (e) { /* 上一份配置坏了就当没有 */ }
        }
        if (!NOSTORE) localStorage.setItem(STORE_KEY, JSON.stringify(cfg));
      }
      if (qs.get('theme') === 'light' || qs.get('theme') === 'dark') {
        localStorage.setItem('shiyi.theme', qs.get('theme'));
      } else if (qs.get('theme') === 'system') {
        localStorage.removeItem('shiyi.theme');
      }

      /* 模拟文件监听：轮询服务端的变更序号 */
      setInterval(async () => {
        try {
          const r = await fetch('/__dev/changes');
          const j = await r.json();
          if (dev.seq && j.seq !== dev.seq) dispatch('watchFile', { path: window.NL_PATH });
          dev.seq = j.seq;
        } catch (e) { /* 服务端没了就不监听了 */ }
      }, 1200);
    },
    events: {
      on(name, fn) { if (!handlers.has(name)) handlers.set(name, []); handlers.get(name).push(fn); return null; },
      off(name, fn) {
        const list = handlers.get(name) || [];
        const i = list.indexOf(fn);
        if (i >= 0) list.splice(i, 1);
        return null;
      },
      dispatch(name, data) { dispatch(name, data); return null; },
      broadcast(name, data) { dispatch(name, data); return null; },
    },
    filesystem,
    storage,
    clipboard: {
      async writeText(text) {
        dev.clipboard = String(text);
        dev.log('clipboard.writeText', String(text).slice(0, 80));
        try { if (navigator.clipboard) await navigator.clipboard.writeText(String(text)); } catch (e) { /* 没权限就算了 */ }
        return null;
      },
      async readText() { return dev.clipboard; },
    },
    os: {
      async getPath(name) {
        if (name === 'documents') return '/home/dev/Documents';
        return '/home/dev';
      },
      async getEnv() { return null; },
      async setEnv() { return null; },
      async showFolderDialog() { const p = qs.get('pick') || '/vault'; dev.log('showFolderDialog', p); return p; },
      async showSaveDialog() { const p = '/home/dev/Documents/锦囊-导出.json'; dev.log('showSaveDialog', p); return p; },
      /* 真机返回的是选中路径的数组，取消是空数组 */
      async showOpenDialog() { const p = qs.get('open'); dev.log('showOpenDialog', p || '(取消)'); return p ? [p] : []; },
      async showMessageBox(o) { dev.log('showMessageBox', o); return 0; },
      async showNotification(o) { dev.log('showNotification', o); return null; },
      async open(url) { dev.opened.push(url); dev.log('os.open', url); return null; },
      async spawnProcess() { return null; },
      async execCommand() { return { pid: 0, stdOut: '', stdErr: '', exitCode: 0 }; },
      setTray: noop('setTray'),
    },
    window: {
      setTitle: noop('setTitle'),
      setSize: noop('setSize'),
      center: noop('center'),
      show: noop('show'),
      hide: noop('hide'),
      focus: noop('focus'),
      getSize: async () => ({ width: 1920, height: 1080 }),
      getPosition: async () => ({ x: 0, y: 0 }),
      setMainMenu: noop('setMainMenu'),
      async snapshot() { throw new Error('dev harness: 不截图'); },
    },
    computer: {
      async getDisplays() {
        return [{ id: 0, isPrimary: true, dpi: 96, resolution: { width: 1920, height: 1080 } }];
      },
      async getArch() { return 'x64'; },
    },
    app: {
      async exit() { dev.exited = true; dev.log('app.exit', null); return null; },
      async getConfig() { return {}; },
    },
    debug: {
      async log(msg) { console.log('[nl]', msg); return null; },
    },
  };
})();
