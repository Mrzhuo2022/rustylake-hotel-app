/**
 * 端到端验证脚本（不依赖 curl / 临时文件）
 *
 * 启动 server 子进程 → 发请求 → SIGTERM → 检查退出码
 *
 * 用法：node packages/server/test/e2e.mjs
 */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const BASE = 'http://localhost:8787';

async function req(method, path, { body, headers = {}, cookie } = {}) {
  const h = { 'Content-Type': 'application/json', ...headers };
  if (cookie) h.Cookie = cookie;
  const res = await fetch(BASE + path, {
    method,
    headers: h,
    body: body ? JSON.stringify(body) : undefined,
  });
  let payload = null;
  const text = await res.text();
  try {
    payload = JSON.parse(text);
  } catch {
    payload = text;
  }
  // 收集 set-cookie
  const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  return { status: res.status, body: payload, setCookie };
}

function extractCookie(setCookieArr, name) {
  for (const sc of setCookieArr) {
    if (sc.startsWith(name + '=')) {
      return sc.split(';')[0];
    }
  }
  return '';
}

const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  console.log(`  ${cond ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);
}

async function main() {
  // 起服务
  const server = spawn('node', ['packages/server/src/index.js'], {
    cwd: process.cwd(),
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: '8787' },
  });

  let stdout = '';
  let stderr = '';
  let startupFailed = null;
  server.stdout.on('data', (d) => (stdout += d.toString()));
  server.stderr.on('data', (d) => (stderr += d.toString()));
  // 关键：监听子进程 error / exit，避免端口被占时请求落到旧进程而误判
  server.on('error', (e) => {
    startupFailed = new Error(`无法启动 server 子进程: ${e.message}`);
  });
  const exitInfo = new Promise((resolve) => server.on('exit', (code, signal) => resolve({ code, signal })));

  // 等启动
  await sleep(2500);

  // 检查是否启动失败（端口被占、语法错等）
  const exited = await Promise.race([
    exitInfo.then((info) => info),
    sleep(50).then(() => null),
  ]);
  if (startupFailed || exited) {
    console.error('\n❌ server 子进程启动失败：');
    console.error('  ', startupFailed ? startupFailed.message : `已退出 code=${exited?.code} signal=${exited?.signal}`);
    console.error('\n[stderr]:\n', stderr.slice(-1000));
    console.error('\n[stdout]:\n', stdout.slice(-500));
    console.error('\n  请确认 8787 端口未被占用（taskkill /F /IM node.exe 或 lsof -i :8787）');
    process.exit(3);
  }

  // 健康探活：确认真能响应
  try {
    const probe = await fetch(BASE + '/api/health');
    if (!probe.ok) throw new Error(`health 返回 ${probe.status}`);
  } catch (e) {
    console.error('\n❌ server 启动了但 health 探活失败:', e.message);
    console.error('\n[stderr]:\n', stderr.slice(-1000));
    process.exit(3);
  }

  console.log('\n=== A. 健康检查 ===');
  const h = await req('GET', '/api/health');
  check('health 返回 ok', h.body.ok === true, `status=${h.status}`);
  await sleep(100);

  console.log('\n=== B. 健康检查不进日志 ===');
  await req('GET', '/api/health');
  await req('GET', '/api/health');
  await sleep(100);
  // 精确匹配日志行（带时间戳前缀），避免误匹配启动横幅
  const healthLogLines = (stdout.match(/\d{4}-\d{2}-\d{2}T.*GET \/api\/health/g) || []).length;
  check('健康检查不入日志', healthLogLines === 0, `日志行里 GET /api/health 出现 ${healthLogLines} 次`);

  console.log('\n=== C. 业务请求入日志 ===');
  await req('GET', '/api/menu');
  await sleep(100);
  const menuLogLines = (stdout.match(/\d{4}-\d{2}-\d{2}T.*GET \/api\/menu/g) || []).length;
  check('业务请求入日志', menuLogLines >= 1, `日志行 GET /api/menu 出现 ${menuLogLines} 次`);

  console.log('\n=== D. 后厨登录防爆破 ===');
  // 连续 5 次错误
  for (let i = 1; i <= 5; i++) {
    const r = await req('POST', '/api/kitchen/login', { body: { passphrase: 'wrong' } });
    if (i < 5) check(`第 ${i} 次错误口令 → 401`, r.status === 401);
    else check(`第 5 次错误口令 → 401（开始锁定）`, r.status === 401);
  }
  // 第 6 次：应被限流
  const r6 = await req('POST', '/api/kitchen/login', { body: { passphrase: 'wrong' } });
  check('第 6 次被限流 → 429', r6.status === 429, `实际 ${r6.status} ${r6.body?.error || ''}`);
  // 锁定期内即使正确口令也拒
  const r7 = await req('POST', '/api/kitchen/login', { body: { passphrase: 'rusty-lake-1932' } });
  check('锁定期内正确口令也被拒', r7.status === 429, `实际 ${r7.status}`);

  console.log('\n=== E. 限流可恢复（等锁过期）===');
  // 等锁过期：第5次失败锁定 5s
  console.log('  等待 6s 让锁过期...');
  await sleep(6000);
  const r8 = await req('POST', '/api/kitchen/login', { body: { passphrase: 'rusty-lake-1932' } });
  check('锁过期后正确口令可通过', r8.status === 200 && r8.body?.ok === true, `实际 ${r8.status}`);
  const kitchenCookie = extractCookie(r8.setCookie, 'rl_kitchen');

  console.log('\n=== F. 登录后可访问看板 ===');
  const t = await req('GET', '/api/kitchen/tickets', { cookie: kitchenCookie });
  check('登录后看板返回数组', Array.isArray(t.body), `实际 status=${t.status}`);

  console.log('\n=== G. 优雅关闭（SIGTERM）===');
  // 注意：Windows 不支持 SIGTERM，child.kill('SIGTERM') 会直接 TerminateProcess，
  //   优雅关闭 handler 收不到。仅 Unix 能验证；Windows 跳过此节。
  if (process.platform === 'win32') {
    console.log('  [跳过] Windows 不支持 SIGTERM，优雅关闭需在 Linux/Mac 验证');
    server.kill();
  } else {
    const exitPromise = new Promise((resolve) => {
      server.on('exit', (code) => resolve(code));
    });
    server.kill('SIGTERM');
    const exitCode = await exitPromise;
    check('SIGTERM 后正常退出（码 0）', exitCode === 0, `实际退出码 ${exitCode}`);
    const hasShutdownLog = stdout.includes('shutdown') && stdout.includes('DB 已关闭');
    check('关闭日志含 DB 关闭', hasShutdownLog);
  }

  // 汇总
  console.log('\n========================================');
  const pass = results.filter((r) => r.ok).length;
  const fail = results.filter((r) => !r.ok).length;
  console.log(`  通过 ${pass} / 失败 ${fail} / 共 ${results.length}`);
  if (fail > 0) {
    console.log('  失败项:');
    results.filter((r) => !r.ok).forEach((r) => console.log(`    ✗ ${r.name}: ${r.detail}`));
  }
  console.log('========================================');
  if (stderr) {
    console.log('\n[server stderr]:');
    console.log(stderr.slice(-500));
  }
  process.exit(fail > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error('测试脚本出错:', e);
  process.exit(2);
});
