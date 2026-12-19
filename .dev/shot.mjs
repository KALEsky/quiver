/* 开发用：无头浏览器驱动。真截图 + 真输入事件（键盘/鼠标），全程后台运行，
   绝不往桌面上弹窗口（--headless=new，不创建可见窗口）。
   只连本机 127.0.0.1 的开发服务，不出这台电脑。

   用法（步骤按出现顺序执行）：

     node .dev/shot.mjs --w 1920 --h 1080 --url "/" \
          --waitfor "document.querySelector('#mid .item')" --wait 400 \
          --shot .dev/shots/a.png \
          --clicksel ".item:nth-child(2)" --wait 300 --shot .dev/shots/b.png \
          --focus "#search-input" --wait 200 --type "审稿" --shot .dev/shots/c.png

   步骤：
     --w / --h / --dpr   视口尺寸与像素比（默认 1920×1080 @1x）
     --url <path>        相对 http://127.0.0.1:PORT 的地址，默认 /
     --size <WxH>        中途改视口
     --wait <ms>         干等
     --waitfor <js>      轮询到表达式为真（默认 15s）
     --eval <js>         在页面里执行并把返回值打印出来（支持 await）
     --run <脚本> [参数…]  在宿主上同步跑一个 Node 脚本（相对 .dev/），页面开着也能跑；
                         用来在两步之间从外面改库文件，模拟「别处刚改过」
     --clicksel <css>    点元素中心（真实鼠标事件）
     --click <x,y>       点坐标
     --modclick <mods,css>  按着修饰键点元素中心：shift,.item-check:nth-of-type(3)
     --hover <css>       悬停到元素中心
     --key <combo>       组合键：ctrl+f / Escape / Enter / ArrowDown / c
     --focus <css>       聚焦元素
     --type <text>       往当前焦点里输入文字
     --typefile <file>   同上，但文字从文件里读（相对 .dev/）。给很长的文本用：
                         Windows 的命令行最长 32767 个字符，一整篇塞不进一个参数里
     --shot <file>       截图（PNG），目录不存在会自动建
     --full              下一次 --shot 用整页高度（默认只截视口）
   结束时会打印控制台里的 error / 未捕获异常，并把它们算进退出码。
   环境变量：PORT（默认 5173）、CHROME（浏览器路径） */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 5173;
const BASE = `http://127.0.0.1:${PORT}`;

function findChrome() {
  const cands = [
    process.env.CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  ].filter(Boolean);
  for (const c of cands) if (fs.existsSync(c)) return c;
  throw new Error('找不到 Chrome/Edge，可以用 CHROME=路径 指定');
}

const argv = process.argv.slice(2);
const steps = [];
let W = 1920, H = 1080, DPR = 1, URL_PATH = '/';
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  const v = () => argv[++i];
  if (a === '--w') W = Number(v());
  else if (a === '--h') H = Number(v());
  else if (a === '--dpr') DPR = Number(v());
  else if (a === '--url') URL_PATH = v();
  else if (a === '--full') steps.push({ op: 'full' });
  else if (a === '--run') {
    /* 脚本自己的参数也归它：一直吃到下一个 -- 开关为止 */
    const args = [];
    while (i + 1 < argv.length && !argv[i + 1].startsWith('--')) args.push(argv[++i]);
    if (!args.length) throw new Error('--run 后面要跟脚本路径');
    steps.push({ op: 'run', arg: args });
  }
  else if (a === '--typefile') steps.push({ op: 'typefile', arg: v() });
  else if (a.startsWith('--')) steps.push({ op: a.slice(2), arg: v() });
  else throw new Error('看不懂的参数：' + a);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const MODS = { ctrl: 2, shift: 8, alt: 1, meta: 4 };
const NAMED = {
  Enter: { key: 'Enter', code: 'Enter', vk: 13, text: '\r' },
  Escape: { key: 'Escape', code: 'Escape', vk: 27 },
  Tab: { key: 'Tab', code: 'Tab', vk: 9 },
  ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', vk: 38 },
  ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', vk: 40 },
  ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', vk: 37 },
  ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', vk: 39 },
  Backspace: { key: 'Backspace', code: 'Backspace', vk: 8 },
  Delete: { key: 'Delete', code: 'Delete', vk: 46 },
  Home: { key: 'Home', code: 'Home', vk: 36 },
  End: { key: 'End', code: 'End', vk: 35 },
  Space: { key: ' ', code: 'Space', vk: 32, text: ' ' },
};
/* F1–F12：应用里 F3 / Shift+F3 是「下一处 / 上一处」，得真按键才验得到 */
for (let n = 1; n <= 12; n++) NAMED['F' + n] = { key: 'F' + n, code: 'F' + n, vk: 111 + n };
/* 「/」在命令行里会被 MSYS 改写成 Git 的安装路径（--key / 变成 --key E:/…），
   所以既认字面量「/」，也认名字 Slash；要用环境变量 MSYS_NO_PATHCONV=1 才传得进来。 */
const ALIAS = { '/': 'Slash', '.': 'Period', ',': 'Comma' };
NAMED.Slash = { key: '/', code: 'Slash', vk: 191, text: '/' };
NAMED.Period = { key: '.', code: 'Period', vk: 190, text: '.' };
NAMED.Comma = { key: ',', code: 'Comma', vk: 188, text: ',' };
function keyInfo(combo) {
  const parts = String(combo).split('+');
  let last = parts.pop();
  let modifiers = 0;
  for (const p of parts) {
    const m = MODS[p.toLowerCase()];
    if (!m) throw new Error('不认识的修饰键：' + p);
    modifiers |= m;
  }
  if (ALIAS[last]) last = ALIAS[last];
  if (NAMED[last]) return { ...NAMED[last], modifiers };
  if (last.length === 1) {
    const up = last.toUpperCase();
    const isAlpha = /[A-Z]/.test(up);
    return {
      key: last, code: isAlpha ? 'Key' + up : 'Digit' + up,
      vk: isAlpha ? up.charCodeAt(0) : 48 + Number(up),
      text: modifiers & (2 | 4) ? undefined : last, modifiers,
    };
  }
  throw new Error('不认识的键：' + last);
}

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'quiver-shot-'));
const chrome = spawn(findChrome(), [
  '--headless=new',
  '--remote-debugging-port=0',
  `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--disable-extensions',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows', '--disable-features=Translate,MediaRouter',
  '--hide-scrollbars', '--force-device-scale-factor=1', '--font-render-hinting=none',
  `--window-size=${W},${H}`, 'about:blank',
], { stdio: 'ignore' });

let exitCode = 0;
const problems = [];
let ws, nextId = 1;
const pending = new Map();
const listeners = [];

function send(method, params = {}, sessionId) {
  const id = nextId++;
  const msg = { id, method, params };
  if (sessionId) msg.sessionId = sessionId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, method });
    ws.send(JSON.stringify(msg));
  });
}
function on(fn) { listeners.push(fn); }

async function waitForPort() {
  const file = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 150; i++) {
    if (fs.existsSync(file)) {
      const [port, wsPath] = fs.readFileSync(file, 'utf8').trim().split('\n');
      if (port && wsPath) return { port: Number(port), wsPath };
    }
    await sleep(100);
  }
  throw new Error('浏览器没起来（等不到 DevToolsActivePort）');
}

async function main() {
  const { port, wsPath } = await waitForPort();
  ws = new WebSocket(`ws://127.0.0.1:${port}${wsPath}`);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('连不上浏览器')); });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) p.reject(new Error(`${p.method}: ${m.error.message}`));
      else p.resolve(m.result);
      return;
    }
    for (const fn of listeners) fn(m);
  };

  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (method, params) => send(method, params, sessionId);

  let loaded = null;
  on((m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === 'Page.loadEventFired' && loaded) loaded();
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      problems.push('未捕获异常: ' + ((d.exception && d.exception.description) || d.text));
    }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      problems.push('console.error: ' + m.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    }
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') {
      problems.push('日志: ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
    }
  });
  await S('Page.enable');
  await S('Runtime.enable');
  await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DPR, mobile: false });

  const evalJs = async (expression) => {
    const r = await S('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) {
      throw new Error('eval 失败: ' + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text));
    }
    return r.result.value;
  };

  const loadedOnce = new Promise((res) => { loaded = res; });
  await S('Page.navigate', { url: BASE + URL_PATH });
  await Promise.race([loadedOnce, sleep(20000)]);

  const center = async (css) => {
    const pt = await evalJs(`(() => {
      const el = document.querySelector(${JSON.stringify(css)});
      if (!el) return null;
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    if (!pt) throw new Error('找不到元素：' + css);
    return pt;
  };
  const mouse = async (type, x, y) => {
    await S('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 });
  };

  let full = false;
  for (const st of steps) {
    const a = st.arg;
    if (st.op === 'full') { full = true; continue; }
    if (st.op === 'wait') await sleep(Number(a));
    else if (st.op === 'waitfor') {
      const t0 = Date.now();
      let ok = false;
      while (Date.now() - t0 < 15000) {
        try { if (await evalJs(a)) { ok = true; break; } } catch (e) { /* 页面还没准备好 */ }
        await sleep(100);
      }
      if (!ok) problems.push('等待超时：' + a);
    } else if (st.op === 'eval') {
      const v = await evalJs(a);
      console.log('  eval → ' + (typeof v === 'string' ? v : JSON.stringify(v)));
    } else if (st.op === 'run') {
      const { spawnSync } = await import('node:child_process');
      const [script, ...rest] = a;
      const r = spawnSync(process.execPath, [path.resolve(HERE, script), ...rest], {
        cwd: path.resolve(HERE, '..'), encoding: 'utf8',
      });
      const out = ((r.stdout || '') + (r.stderr || '')).trim();
      console.log('  run → ' + (out || '（没有输出）'));
      if (r.status !== 0) problems.push('脚本没跑成：' + script);
    } else if (st.op === 'size') {
      const [w, h] = String(a).split('x').map(Number);
      W = w; H = h;
      await S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: DPR, mobile: false });
      await sleep(250);
    } else if (st.op === 'focus') {
      await evalJs(`(() => { const el = document.querySelector(${JSON.stringify(a)}); if (!el) throw new Error('找不到 ' + ${JSON.stringify(a)}); el.focus(); })()`);
    } else if (st.op === 'type') {
      await S('Input.insertText', { text: String(a) });
      await sleep(60);
    } else if (st.op === 'typefile') {
      /* 文字从文件里读：很长的文本塞不进命令行参数（Windows 上限 32767 个字符），
         但走的还是浏览器输入层，和 --type 是同一条路。 */
      const text = fs.readFileSync(path.resolve(HERE, a), 'utf8');
      await S('Input.insertText', { text });
      await sleep(120);
    } else if (st.op === 'key') {
      const k = keyInfo(a);
      const printable = !!k.text && !k.modifiers;
      /* 回车只发一次：keyDown 带 text 时浏览器自己就会补一个 keypress，
         再单独发一个 char 就成了两次 keypress——按钮是「按一下 keypress 点一次」，
         于是按一下回车点了两下（实测「继续显示后面」一次多渲染了 80 段）。 */
      await S('Input.dispatchKeyEvent', {
        type: printable ? 'keyDown' : 'rawKeyDown', modifiers: k.modifiers,
        key: k.key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk,
        ...(printable ? { text: k.text } : {}),
      });
      await S('Input.dispatchKeyEvent', {
        type: 'keyUp', modifiers: k.modifiers, key: k.key, code: k.code,
        windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk,
      });
      await sleep(80);
    } else if (st.op === 'click' || st.op === 'clicksel') {
      const pt = st.op === 'click' ? { x: Number(String(a).split(',')[0]), y: Number(String(a).split(',')[1]) } : await center(a);
      await S('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt.x, y: pt.y, buttons: 0 });
      await mouse('mousePressed', pt.x, pt.y);
      await mouse('mouseReleased', pt.x, pt.y);
      await sleep(120);
    } else if (st.op === 'modclick') {
      /* 真按着修饰键点：走浏览器输入层，不是页面里伪造一个 shiftKey 的事件 */
      const cut = String(a).indexOf(',');
      if (cut < 0) throw new Error('--modclick 要写成「shift,.选择器」');
      let modifiers = 0;
      for (const p of String(a).slice(0, cut).split('+')) {
        const m = MODS[p.trim().toLowerCase()];
        if (!m) throw new Error('不认识的修饰键：' + p);
        modifiers |= m;
      }
      const pt = await center(String(a).slice(cut + 1));
      await S('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt.x, y: pt.y, buttons: 0, modifiers });
      await S('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', buttons: 1, clickCount: 1, modifiers });
      await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', buttons: 0, clickCount: 1, modifiers });
      await sleep(120);
    } else if (st.op === 'hover') {
      const pt = await center(a);
      await S('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt.x, y: pt.y, buttons: 0 });
      await sleep(150);
    } else if (st.op === 'shot') {
      const file = path.resolve(HERE, a);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const params = { format: 'png', captureBeyondViewport: full };
      const r = await S('Page.captureScreenshot', params);
      fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
      console.log('  截图 → ' + file + '  (' + fs.statSync(file).size + ' 字节)');
      full = false;
    } else {
      throw new Error('不认识的步骤：--' + st.op);
    }
  }

  const info = await evalJs('JSON.stringify({ title: document.title, w: innerWidth, h: innerHeight, theme: document.documentElement.dataset.theme })');
  console.log('  页面 ' + info);
  await send('Browser.close').catch(() => {});
}

main().catch((e) => {
  console.error('  ✗ ' + (e && e.message ? e.message : e));
  exitCode = 1;
}).finally(async () => {
  try { ws && ws.close(); } catch (e) { /* 已经关了 */ }
  await sleep(300);
  try { chrome.kill(); } catch (e) { /* 已经退了 */ }
  for (let i = 0; i < 8; i++) {
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }); break; }
    catch (e) { await sleep(250); }
  }
  if (problems.length) {
    console.log('  页面报了 ' + problems.length + ' 个错误：');
    for (const p of problems.slice(0, 20)) console.log('   · ' + p);
    exitCode = exitCode || 2;
  } else {
    console.log('  页面没有报错');
  }
  process.exit(exitCode);
});
