/* 可重复运行的自检：起一个隔离的 server.mjs 实例（独立 PORT + QUIVER_DEV_WORK 临时目录），
   验证「重置临时库之后文件监听不再失控」：空闲、连点重置、外部改文件、只读、CPU 占用。
   全在后台跑，失败退出码非 0；结束时关掉服务进程并删掉临时目录。

   node .dev/watch-check.mjs
   PORT=6002 node .dev/watch-check.mjs */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SERVER = path.join(HERE, 'server.mjs');
const PORT = Number(process.env.PORT) || 6001;
const BASE = `http://127.0.0.1:${PORT}`;
const TMP_WORK = path.join(os.tmpdir(), 'quiver-watch-check-' + process.pid);

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

async function getSeq() {
  const res = await fetch(BASE + '/__dev/changes', { signal: AbortSignal.timeout(3000) });
  if (!res.ok) throw new Error('GET /__dev/changes -> ' + res.status);
  const j = await res.json();
  if (typeof j.seq !== 'number') throw new Error('返回形状不对: ' + JSON.stringify(j));
  return j.seq;
}

async function postReset() {
  const res = await fetch(BASE + '/__dev/reset', { method: 'POST', signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error('POST /__dev/reset -> ' + res.status);
}

/* Windows 下读进程累计 CPU 时间（100ns 单位），返回秒 */
function readProcCpuSeconds(pid) {
  const cmd = `(Get-CimInstance Win32_Process -Filter "ProcessId=${pid}" | Select-Object -First 1 -Property KernelModeTime,UserModeTime | ConvertTo-Json -Compress)`;
  const r = spawnSync('powershell', ['-NoProfile', '-Command', cmd], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('PowerShell 取 CPU 失败: ' + (r.stderr || r.stdout));
  const j = JSON.parse(String(r.stdout || '').trim());
  const k = Number(j.KernelModeTime) || 0;
  const u = Number(j.UserModeTime) || 0;
  return (k + u) / 1e7;
}

function listFiles(dir, out = []) {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, d.name);
    if (d.isDirectory()) listFiles(abs, out);
    else if (d.isFile()) out.push(abs);
  }
  return out;
}

let child = null;
let serverLog = '';
let cleaned = false;

async function stopChild() {
  if (!child || child.exitCode !== null) return;
  const exited = new Promise((r) => child.once('exit', r));
  try { child.kill(); } catch (e) { /* 已经退出 */ }
  const ok = await Promise.race([exited.then(() => true), delay(3000).then(() => false)]);
  if (!ok) {
    // Windows 上再兜底强杀一次，保证不留孤儿进程
    spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F']);
    await Promise.race([exited, delay(2000)]);
  }
}

async function cleanup() {
  if (cleaned) return;
  cleaned = true;
  await stopChild();
  for (let i = 0; i < 6; i++) {
    try {
      fs.rmSync(TMP_WORK, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      break;
    } catch (e) {
      await delay(300);
    }
  }
}

async function waitForServer() {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error('服务提前退出（exit ' + child.exitCode + '）\n' + serverLog);
    }
    try {
      await getSeq();
      return;
    } catch (e) {
      await delay(200);
    }
  }
  throw new Error('等待服务启动超时\n' + serverLog);
}

let failed = 0;
function report(name, pass, detail) {
  if (!pass) failed += 1;
  console.log(`${name}  ${pass ? 'PASS' : 'FAIL'}  ${detail}`);
}

async function main() {
  fs.rmSync(TMP_WORK, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  child = spawn(process.execPath, [SERVER], {
    cwd: path.resolve(HERE, '..'),
    env: { ...process.env, PORT: String(PORT), QUIVER_DEV_WORK: TMP_WORK },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (b) => { serverLog += b.toString('utf8'); });
  child.stderr.on('data', (b) => { serverLog += b.toString('utf8'); });
  child.on('error', (e) => { serverLog += '\nspawn error: ' + e.message; });
  console.log(`服务已启动: pid=${child.pid} port=${PORT} work=${TMP_WORK}`);
  await waitForServer();

  // a. 空闲 3 秒：seq 不变
  {
    const s0 = await getSeq();
    await delay(3000);
    const s1 = await getSeq();
    report('a. 空闲 3 秒', s1 === s0, `seq ${s0} -> ${s1}（变化 ${s1 - s0}）`);
  }

  // b. 连续三次 reset，间隔 2 秒：每次只 +1，之后保持不变；10 秒内总增量 <= 10
  {
    const t0 = Date.now();
    const seqStart = await getSeq();
    let prev = seqStart;
    let ok = true;
    const steps = [];
    for (let i = 1; i <= 3; i++) {
      await postReset();
      await delay(300);
      const after = await getSeq();
      if (after !== prev + 1) ok = false;
      steps.push(`#${i} +${after - prev}(${after})`);
      prev = after;
      await delay(1700); // 距离这次 reset 共 2 秒
      const stable = await getSeq();
      if (stable !== prev) ok = false;
      steps.push(`稳定=${stable === prev ? '是' : '否(' + stable + ')'}`);
    }
    // 补足到 10 秒窗口，期间继续确认 seq 不变
    const remain = Math.max(0, 10000 - (Date.now() - t0));
    if (remain > 0) await delay(remain);
    const seqEnd = await getSeq();
    const totalDelta = seqEnd - seqStart;
    if (totalDelta > 10) ok = false;
    if (seqEnd !== prev) ok = false;
    report('b. 三次 reset', ok, `总增量 ${totalDelta}（应为 3，<=10）；${steps.join(' ')}；10s 窗口末尾 seq=${seqEnd}`);
  }

  // c. 外部改一个 items 文件：1.5 秒内 seq 恰好 +1
  {
    const items = path.join(TMP_WORK, 'app', '锦囊', 'items');
    const files = listFiles(items);
    if (!files.length) throw new Error('临时库里没有 items 文件: ' + items);
    const target = files[0];
    const before = fs.readFileSync(target, 'utf8');
    const s0 = await getSeq();
    fs.writeFileSync(target, before + '\n外部写入校验 ' + Date.now() + '\n', 'utf8');
    await delay(1500);
    const s1 = await getSeq();
    report('c. 外部写文件', s1 - s0 === 1, `seq ${s0} -> ${s1}（变化 ${s1 - s0}，应为 1）`);
  }

  // d. 只读不写 3 秒：反复 readFile / stat / 轮询 changes，seq 不变
  {
    const items = path.join(TMP_WORK, 'app', '锦囊', 'items');
    const files = listFiles(items);
    const s0 = await getSeq();
    const t0 = Date.now();
    let bad = false;
    while (Date.now() - t0 < 3000) {
      for (const f of files.slice(0, 20)) {
        fs.readFileSync(f);
        fs.statSync(f);
      }
      const s = await getSeq();
      if (s !== s0) { bad = true; break; }
      await delay(100);
    }
    const s1 = await getSeq();
    report('d. 只读 3 秒', !bad && s1 === s0, `seq ${s0} -> ${s1}（变化 ${s1 - s0}）`);
  }

  // e. 5 秒墙钟内进程 CPU 时间 < 0.5 秒
  {
    const c0 = readProcCpuSeconds(child.pid);
    const w0 = Date.now();
    await delay(5000);
    const wall = (Date.now() - w0) / 1000;
    const c1 = readProcCpuSeconds(child.pid);
    const cpu = c1 - c0;
    report('e. 空闲 CPU', cpu < 0.5, `墙钟 ${wall.toFixed(2)}s，CPU ${cpu.toFixed(3)}s（应 < 0.5s）`);
  }

  if (failed) console.log('\n服务输出:\n' + serverLog);
}

process.on('SIGINT', async () => { await cleanup(); process.exit(130); });
process.on('SIGTERM', async () => { await cleanup(); process.exit(143); });

try {
  await main();
} catch (e) {
  failed += 1;
  console.error('运行出错:', (e && e.stack) || e);
  if (serverLog) console.error('服务输出:\n' + serverLog);
} finally {
  await cleanup();
}

const tmpLeft = fs.existsSync(TMP_WORK);
console.log(`\n清理: 服务已关闭，临时目录${tmpLeft ? '仍存在: ' + TMP_WORK : '已删除'}`);
console.log(failed ? `结果: ${failed} 项失败` : '结果: 全部通过');
process.exit(failed ? 1 : 0);
