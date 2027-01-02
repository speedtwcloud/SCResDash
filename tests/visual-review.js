// 從獨立的預覽服務擷取同一組頁面狀態與尺寸。截圖與報告皆留在 tmp/。
const fs = require('node:fs/promises');
const path = require('node:path');
const { fork } = require('node:child_process');
const { once } = require('node:events');
const { parseArgs } = require('node:util');

const { values } = parseArgs({ options: {
  route: { type: 'string', multiple: true },
  viewport: { type: 'string', multiple: true },
  click: { type: 'string', multiple: true },
  'wait-for': { type: 'string' },
  'full-page': { type: 'boolean' },
  role: { type: 'string', default: 'admin' },
  browser: { type: 'string', default: process.platform === 'win32' ? 'msedge' : 'chrome' },
  motion: { type: 'string', default: 'normal' },
  plugin: { type: 'string', multiple: true },
  help: { type: 'boolean' },
} });
if (values.help) {
  console.log([
    'node tests/visual-review.js [--route /admin/settings/api] [--viewport 1440x900]',
    '--route、--viewport 可重複指定；預設擷取 /admin 與 1440x900，一般使用者預設 /dashboard。',
    '--role admin|user  --browser msedge|chrome|chromium  --full-page',
    '--motion normal|reduce 指定系統動態偏好，預設使用一般動態。',
    '--click "CSS 選擇器" 可依序指定，對每個路由執行相同操作。--wait-for "CSS 選擇器" 等待目標可見。',
    '--plugin <套件目錄> 可重複指定，先安裝並啟用（主題則套用）再擷取。',
    '自動登入本機隔離站。PNG、ARIA 快照與 report.json 儲存在 tmp/visual-review/ 下的新目錄。',
  ].join('\n'));
  process.exit(0);
}

function localRoute(route) {
  const url = new URL(route, 'http://127.0.0.1');
  if (!route.startsWith('/') || url.origin !== 'http://127.0.0.1' || url.username || url.password) {
    throw new Error('只接受站內路由。');
  }
  return url.pathname + url.search + url.hash;
}

function viewportSize(value) {
  const match = /^(\d{2,4})x(\d{2,4})$/.exec(value);
  if (!match || Number(match[1]) < 1 || Number(match[2]) < 1) throw new Error('視窗大小格式應為 1440x900，寬高須大於零。');
  return { width: Number(match[1]), height: Number(match[2]) };
}

function readyOrigin(child) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('預覽啟動逾時。')), 15000);
    child.once('error', reject);
    child.once('exit', code => {
      clearTimeout(timer);
      reject(new Error(`預覽提前結束（${code}）。`));
    });
    child.once('message', ({ origin }) => {
      clearTimeout(timer);
      if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) return reject(new Error('未收到本機預覽網址。'));
      resolve(origin);
    });
  });
}

async function capture(page, origin, route, viewport, stem, directory) {
  await page.setViewportSize(viewport);
  await page.goto(origin + route);
  await page.locator('main h1').first().waitFor();
  if (new URL(page.url()).pathname !== new URL(route, origin).pathname) throw new Error(`路由已轉向：${route} → ${new URL(page.url()).pathname}`);
  await page.locator('main [aria-busy="true"]:visible, .dashboard-server-loading:visible').first().waitFor({ state: 'hidden' });
  for (const selector of values.click || []) await page.locator(selector).click();
  if (values['wait-for']) await page.locator(values['wait-for']).waitFor();
  await page.locator('[aria-busy="true"]:visible, .dashboard-server-loading:visible').first().waitFor({ state: 'hidden' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    // SweetAlert2 開場時節點已可見，動畫尚未使對話框完全顯現。
    const transitions = document.getAnimations().filter(animation => {
      const timing = animation.effect?.getComputedTiming();
      return animation.playState === 'running' && timing?.endTime <= 3000;
    });
    await Promise.allSettled(transitions.map(animation => animation.finished));
    // GSAP 的動畫不在 getAnimations() 裡，播完後會自行離開時間軸。
    const start = performance.now();
    while (window.gsap?.globalTimeline.getChildren().length && performance.now() - start < 4000) await new Promise(requestAnimationFrame);
  });
  await page.screenshot({ path: path.join(directory, stem + '.png'), fullPage: values['full-page'] });
  await fs.writeFile(path.join(directory, stem + '.aria.txt'), await page.locator('body').ariaSnapshot());
  const dom = await page.evaluate(() => ({
    lang: document.documentElement.lang,
    theme: document.body.dataset.siteTheme,
    colorMode: document.body.dataset.theme,
    mainWidth: document.querySelector('main')?.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    viewportWidth: innerWidth,
    headings: Array.from(document.querySelectorAll('main h1, main h2, [role="dialog"] h2'))
      .filter(el => el.getClientRects().length).map(el => el.textContent.trim()),
  }));
  return { route, renderedPath: new URL(page.url()).pathname, viewport, screenshot: stem + '.png', accessibility: stem + '.aria.txt', dom };
}

async function captureBatch(browser, scenarios, directory, results) {
  const pluginArgs = (values.plugin || []).flatMap(source => ['--plugin', path.resolve(source)]);
  const child = fork(path.join(__dirname, 'preview.js'), ['--role', values.role, '--port', '0', ...pluginArgs], { windowsHide: true });
  let context;
  try {
    const origin = await readyOrigin(child);
    context = await browser.newContext({ locale: 'zh-TW', colorScheme: 'light',
      reducedMotion: values.motion === 'reduce' ? 'reduce' : 'no-preference', serviceWorkers: 'block' });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      return url.origin === origin ? route.continue() : route.abort('blockedbyclient');
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const record = (type, detail) => results.errors.push({ page: new URL(page.url()).pathname, type, detail });
    page.on('console', msg => { if (msg.type() === 'error') record('console', msg.text()); });
    page.on('pageerror', error => record('pageerror', error.message));
    page.on('requestfailed', req => {
      const reason = req.failure()?.errorText;
      // 換到下一個路由時，頁面閒置後才載入的檔案可能還沒下載完，瀏覽器會取消它。
      if (reason !== 'net::ERR_ABORTED') record('requestfailed', `${new URL(req.url()).pathname} ${reason}`);
    });
    page.on('response', res => { if (res.status() >= 400) record('http', `${res.status()} ${new URL(res.url()).pathname}`); });
    await page.goto(origin + '/auth/discord');
    await page.locator('main h1').first().waitFor();
    const actualRole = await page.evaluate(async () => {
      const data = await (await fetch('/api/bootstrap')).json();
      if (!data.user) throw new Error('預覽登入失敗。');
      return data.user.admin ? 'admin' : 'user';
    });
    if (actualRole !== values.role) throw new Error('登入角色與預覽設定不符。');
    for (const {route, viewport, stem} of scenarios) {
      results.captures.push(await capture(page, origin, route, viewport, stem, directory));
    }
  } finally {
    try {
      await context?.close();
    } finally {
      if (child.connected) {
        const exited = once(child, 'exit');
        child.disconnect();
        await exited;
      }
    }
  }
}

async function main() {
  if (!['admin', 'user'].includes(values.role)) throw new Error('角色請選擇 admin 或 user。');
  if (!['msedge', 'chrome', 'chromium'].includes(values.browser)) throw new Error('請選擇 msedge、chrome 或 chromium。');
  if (!['normal', 'reduce'].includes(values.motion)) throw new Error('動態偏好請選擇 normal 或 reduce。');
  const routes = (values.route || [values.role === 'admin' ? '/admin' : '/dashboard']).map(localRoute);
  const sizes = (values.viewport || ['1440x900']).map(viewportSize);
  const scenarios = routes.flatMap((route, i) => {
    const slug = new URL(route, 'http://127.0.0.1').pathname.replace(/[^a-z0-9-]+/gi, '-').replace(/^-|-$/g, '');
    return sizes.map((viewport, j) => ({ route, viewport, stem: `${i + 1}-${slug}-${j + 1}-${viewport.width}x${viewport.height}` }));
  });
  const { chromium } = require('playwright-core');
  const outputRoot = path.resolve(__dirname, '../tmp/visual-review');
  await fs.mkdir(outputRoot, { recursive: true });
  const directory = await fs.mkdtemp(path.join(outputRoot, 'capture-'));
  console.log(`視覺驗證產物：${directory}`);
  const results = { role: values.role, channel: values.browser, motion: values.motion, clicks: values.click || [], captures: [], errors: [] };
  let browser;
  try {
    browser = await chromium.launch({ channel: values.browser });
    results.browserVersion = browser.version();
    // 每次重播互動由相同的合成資料和空白瀏覽器狀態開始。
    const batches = values.click?.length ? scenarios.map(scenario => [scenario]) : [scenarios];
    for (const batch of batches) {
      await captureBatch(browser, batch, directory, results);
    }
    console.log(`已擷取 ${results.captures.length} 個畫面，瀏覽器錯誤紀錄 ${results.errors.length} 筆。`);
    if (results.errors.length) process.exitCode = 1;
  } catch (error) {
    results.failure = error.message;
    throw error;
  } finally {
    try {
      await browser?.close();
    } finally {
      await fs.writeFile(path.join(directory, 'report.json'), JSON.stringify(results, null, 2) + '\n');
    }
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
