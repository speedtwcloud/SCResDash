#!/usr/bin/env node
// 回報 OpenWiki 是否涵蓋目前的程式碼。只讀 Git 與 openwiki/ 的紀錄，不呼叫模型，也不寫入檔案。
// 維護規則見 AGENTS.md「OpenWiki 維護」，操作步驟見 docs/development/OPENWIKI.md。
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const WIKI_DIR = 'openwiki';
const METADATA = 'openwiki/.last-update.json';
const CLAIMS_DIR = 'openwiki/.claims';
const LANGUAGE = 'zh-TW';
const REMIND_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const LABELS = { synced: '已同步', behind: '有累積變更', interrupted: '更新中斷', unknown: '無法判斷' };
const usage = `用法：npm run wiki:status [-- --strict]
  不加參數只回報狀態，一律以 0 結束。
  --strict 只有在已同步、工作樹乾淨且已安裝 OpenWiki 套件時才以 0 結束，供發版前檢查。`;

function git(root, args, input) {
  return execFileSync('git', ['--no-pager', '-c', 'core.quotePath=false', ...args], {
    cwd: root,
    encoding: 'utf8',
    input,
    stdio: ['pipe', 'pipe', 'pipe'],
    maxBuffer: 64 * 1024 * 1024,
  });
}

function tryGit(root, args) {
  try {
    return git(root, args);
  } catch {
    return null;
  }
}

const splitNul = text => text.split('\0').filter(Boolean);
const isWikiPath = file => file === WIKI_DIR || file.startsWith(`${WIKI_DIR}/`);
const samePath = (a, b) => {
  const left = path.resolve(a);
  const right = path.resolve(b);
  return process.platform === 'win32' ? left.toLowerCase() === right.toLowerCase() : left === right;
};

// 優先使用鎖定版本的 OpenWiki 判斷忽略規則，並用它自己的 noop 預檢交叉核對。
// 沒有 node_modules、或升級後內部 API 改變時回傳 null，改用純 Git 判斷。
async function loadOpenWiki(root) {
  const dist = path.join(root, 'node_modules', 'openwiki', 'dist', 'agent');
  try {
    const [ignoreModule, utils] = await Promise.all([
      import(pathToFileURL(path.join(dist, 'openwiki-ignore.js')).href),
      import(pathToFileURL(path.join(dist, 'utils.js')).href),
    ]);
    const { OpenWikiIgnore } = ignoreModule;
    const { getUpdateNoopStatus } = utils;
    if (typeof OpenWikiIgnore?.load !== 'function' || typeof getUpdateNoopStatus !== 'function') return null;
    const { version } = JSON.parse(fs.readFileSync(path.join(root, 'node_modules', 'openwiki', 'package.json'), 'utf8'));
    return { OpenWikiIgnore, getUpdateNoopStatus, version };
  } catch {
    return null;
  }
}

// 沒有 OpenWiki 套件時，用 Git 一次套用 .openwikiignore。結果是近似值：同時會套用 .gitignore 的規則。
function gitIgnored(root, files) {
  const file = path.join(root, '.openwikiignore');
  if (!files.length || !fs.existsSync(file)) return new Set();
  try {
    return new Set(splitNul(git(root, ['-c', `core.excludesFile=${file}`, 'check-ignore', '--no-index', '-z', '--stdin'], files.join('\0'))));
  } catch (error) {
    // check-ignore 在沒有任何路徑被忽略時以 1 結束。
    if (error.status === 1) return new Set();
    throw error;
  }
}

// 回傳「去掉 openwiki/ 與 .openwikiignore 路徑」的篩選函式，一次處理一批檔案。
async function createFilter(root, openwiki) {
  if (openwiki) {
    const matcher = await openwiki.OpenWikiIgnore.load(root);
    return { matcher, relevant: files => files.filter(file => !isWikiPath(file) && !matcher.ignores(file)) };
  }
  return {
    matcher: null,
    relevant: (files) => {
      const candidates = files.filter(file => !isWikiPath(file));
      const ignored = gitIgnored(root, [...new Set(candidates)]);
      return candidates.filter(file => !ignored.has(file));
    },
  };
}

function readMetadata(root, ref) {
  let text = null;
  if (ref) {
    text = tryGit(root, ['show', `${ref}:${METADATA}`]);
  } else {
    try {
      text = fs.readFileSync(path.join(root, METADATA), 'utf8');
    } catch {
      text = null;
    }
  }
  if (text === null) return null;
  try {
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object' || !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(String(data.gitHead))) return null;
    return data;
  } catch {
    return null;
  }
}

function commitsSince(root, base, head, relevant) {
  const commits = [];
  for (const line of git(root, ['log', '--format=@@%H %ct', '--name-only', `${base}..${head}`]).split('\n')) {
    if (line.startsWith('@@')) {
      const [hash, time] = line.slice(2).split(' ');
      commits.push({ hash, time: Number(time) * 1000, files: [] });
    } else if (line && commits.length) {
      commits.at(-1).files.push(line);
    }
  }
  const kept = new Set(relevant(commits.flatMap(commit => commit.files)));
  return commits.filter(commit => commit.files.some(file => kept.has(file))).map(({ hash, time }) => ({ hash, time }));
}

function uncommittedFiles(root) {
  const entries = splitNul(git(root, ['status', '--porcelain=v1', '-z', '--untracked-files=all']));
  const files = [];
  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index];
    files.push(entry.slice(3));
    // 改名或複製時，下一個項目是原路徑。
    if (/^[RC]/.test(entry)) index++;
  }
  return files;
}

function activeRuns(root) {
  const output = tryGit(root, ['worktree', 'list', '--porcelain']) || '';
  const worktrees = output.split('\n').filter(line => line.startsWith('worktree ')).map(line => line.slice('worktree '.length));
  if (!worktrees.length) worktrees.push(root);
  return worktrees
    .filter(worktree => fs.existsSync(path.join(worktree, WIKI_DIR, '.run.json')))
    .map(worktree => ({ path: worktree, current: samePath(worktree, root) }));
}

function readClaims(root) {
  const pages = new Map();
  const walk = (folder) => {
    let entries = [];
    try {
      entries = fs.readdirSync(folder, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.endsWith('.json')) {
        const page = `${path.relative(path.join(root, CLAIMS_DIR), full).split(path.sep).join('/').slice(0, -'.json'.length)}.md`;
        try {
          const claims = JSON.parse(fs.readFileSync(full, 'utf8')).claims || [];
          pages.set(page, claims.map(claim => new Set((claim.evidence || [])
            .map(evidence => String(evidence.resource || ''))
            .filter(resource => resource.startsWith('repo://'))
            .map(resource => resource.slice('repo://'.length).split('#')[0]))));
        } catch {
          // 讀不到的 Claims 檔不影響狀態判斷，只會少列受影響頁面。
        }
      }
    }
  };
  walk(path.join(root, CLAIMS_DIR));
  return pages;
}

function describeClaims(root, files, added) {
  const changed = new Set(files);
  const cited = new Set();
  const affectedPages = [];
  for (const [page, claims] of readClaims(root)) {
    let count = 0;
    for (const sources of claims) {
      for (const source of sources) cited.add(source);
      if ([...sources].some(source => changed.has(source))) count++;
    }
    if (count) affectedPages.push({ page, claims: count });
  }
  affectedPages.sort((a, b) => b.claims - a.claims || a.page.localeCompare(b.page));
  // 先列程式碼，文件與範例排後面，方便一眼看到尚未寫進 wiki 的功能。
  const rank = file => ['src/', 'public/', 'scripts/', 'tests/'].findIndex(prefix => file.startsWith(prefix)) >>> 0;
  const newUncited = added.filter(file => !cited.has(file)).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  return { affectedPages, newUncited };
}

/**
 * 比較 OpenWiki 上次完成的基準與目前提交。
 * ref 省略時檢查目前 checkout（含工作樹與 worktree 中的進行中更新）；
 * 給 ref 時只看那個提交的歷史，例如發版簽署時的 `vX.Y.Z^`。
 */
async function analyze({ root, ref = null, now = Date.now(), openwiki = null } = {}) {
  const report = {
    state: 'unknown',
    reasons: [],
    ref,
    checker: openwiki ? `OpenWiki ${openwiki.version}` : null,
    baseline: null,
    head: null,
    commits: [],
    files: [],
    affectedPages: [],
    newUncited: [],
    oldestPending: null,
    remind: false,
    runs: [],
    uncommitted: [],
    wikiUncommitted: 0,
    blockers: [],
  };
  const unknown = (reason) => {
    report.state = 'unknown';
    report.reasons.push(reason);
    return report;
  };

  const head = tryGit(root, ['rev-parse', '--verify', `${ref || 'HEAD'}^{commit}`])?.trim();
  if (!head) return unknown(ref ? `找不到 ${ref}` : '找不到目前的提交');
  report.head = head;
  const metadata = readMetadata(root, ref);
  if (!metadata) return unknown(`${METADATA} 不存在或格式不正確`);
  report.baseline = {
    commit: metadata.gitHead,
    status: String(metadata.status || ''),
    language: String(metadata.language || ''),
    model: String(metadata.model || ''),
    updatedAt: String(metadata.updatedAt || ''),
  };
  if (tryGit(root, ['cat-file', '-e', `${metadata.gitHead}^{commit}`]) === null) {
    return unknown(`基準提交 ${metadata.gitHead.slice(0, 7)} 不在本機歷史中（淺層 clone 或歷史被改寫）`);
  }

  const filter = await createFilter(root, openwiki);
  report.files = filter.relevant(splitNul(git(root, ['diff', '--name-only', '-z', metadata.gitHead, head])));
  report.commits = report.files.length ? commitsSince(root, metadata.gitHead, head, filter.relevant) : [];
  if (report.commits.length) {
    const oldest = report.commits.reduce((a, b) => (b.time < a.time ? b : a));
    const ageDays = Math.max(0, Math.floor((now - oldest.time) / DAY_MS));
    report.oldestPending = { commit: oldest.hash, time: oldest.time, ageDays };
    report.remind = ageDays >= REMIND_DAYS;
  }

  if (!ref) {
    const changed = uncommittedFiles(root);
    report.uncommitted = filter.relevant(changed);
    // 剛完成的更新在提交前會留下 openwiki/ 的變更；它不影響基準，但 OpenWiki 的 noop 預檢會視為未完成。
    report.wikiUncommitted = changed.filter(file => file.startsWith('openwiki/')).length;
    report.runs = activeRuns(root);
    if (report.files.length) {
      const added = filter.relevant(splitNul(git(root, ['diff', '--name-only', '-z', '--diff-filter=A', metadata.gitHead, head])));
      Object.assign(report, describeClaims(root, report.files, added));
    }
  }

  if (report.baseline.status === 'interrupted' || report.runs.length) {
    report.state = 'interrupted';
    if (report.baseline.status === 'interrupted') report.reasons.push('OpenWiki 上次的更新標記為中斷');
    for (const run of report.runs) report.reasons.push(`${run.current ? '此 checkout' : run.path} 有進行中的更新（openwiki/.run.json）`);
  } else if (report.baseline.status !== 'complete') {
    unknown(`更新紀錄的狀態是「${report.baseline.status || '空白'}」`);
  } else if (report.files.length || report.baseline.language !== LANGUAGE) {
    report.state = 'behind';
    if (report.baseline.language !== LANGUAGE) report.reasons.push(`wiki 語言是 ${report.baseline.language || '未知'}，需以 ${LANGUAGE} 更新`);
  } else {
    report.state = 'synced';
  }

  // 與 OpenWiki 自己的 noop 預檢交叉核對，避免升級後兩邊定義不一致。
  if (!ref && openwiki && report.state === 'synced' && !report.uncommitted.length && !report.wikiUncommitted) {
    const preflight = await openwiki.getUpdateNoopStatus(root, filter.matcher, LANGUAGE);
    if (!preflight.shouldSkip) unknown(`OpenWiki 判斷仍需更新（${preflight.reason}），與本指令的判斷不一致`);
  }

  if (!ref) {
    const originMain = tryGit(root, ['rev-parse', '--verify', 'refs/remotes/origin/main^{commit}'])?.trim();
    if (report.uncommitted.length) report.blockers.push(`工作樹有 ${report.uncommitted.length} 個未提交的變更`);
    if (report.wikiUncommitted) report.blockers.push('openwiki/ 有未提交的變更');
    if (originMain && originMain !== head) report.blockers.push('目前提交不是本機記錄的 origin/main（先 git fetch，再切到最新的 main）');
    for (const run of report.runs.filter(item => !item.current)) report.blockers.push(`另一個 worktree 正在更新：${run.path}`);
  }
  return report;
}

function strictProblems(report) {
  const problems = [];
  if (report.state !== 'synced') problems.push(`狀態為「${LABELS[report.state]}」`);
  if (report.uncommitted.length) problems.push('工作樹有未提交的變更');
  if (report.wikiUncommitted) problems.push('openwiki/ 有未提交的變更，先提交再執行');
  if (!report.checker) problems.push('未安裝 OpenWiki 套件，先執行 npm ci');
  return problems;
}

function day(time) {
  return new Date(time).toISOString().slice(0, 10);
}

function format(report) {
  const lines = [`OpenWiki：${LABELS[report.state]}${report.ref ? `（${report.ref}）` : ''}`];
  const base = report.baseline;
  if (base) {
    const date = base.updatedAt ? `，${base.updatedAt.slice(0, 10)} 完成` : '';
    lines.push(`基準：${base.commit.slice(0, 7)}${date}，狀態 ${base.status || '未知'}，語言 ${base.language || '未知'}`);
  }
  for (const reason of report.reasons) lines.push(`原因：${reason}`);
  if (report.files.length) {
    const uncited = report.newUncited.length ? `，其中 ${report.newUncited.length} 個新檔尚未被任何 Claim 引用` : '';
    lines.push(`之後：${report.commits.length} 個提交、${report.files.length} 個檔案${uncited}`);
    if (report.affectedPages.length) {
      lines.push('可能受影響的頁面（以原始碼為準）：');
      for (const item of report.affectedPages) lines.push(`  openwiki/${item.page}（${item.claims} 條 Claim 引用已變更的檔案）`);
    }
    if (report.newUncited.length) {
      const shown = report.newUncited.slice(0, 8);
      lines.push(`尚未被引用的新檔：${shown.join('、')}${report.newUncited.length > shown.length ? ` 等 ${report.newUncited.length} 個` : ''}`);
    }
  }
  if (report.oldestPending) {
    const { commit, time, ageDays } = report.oldestPending;
    lines.push(`最早未涵蓋的提交：${commit.slice(0, 7)}（${day(time)}，${ageDays} 天前）`);
    if (report.remind) lines.push(`已累積超過 ${REMIND_DAYS} 天，建議這次任務結束後更新 wiki。`);
  }
  if (!report.ref) {
    if (report.uncommitted.length) lines.push(`工作樹：${report.uncommitted.length} 個未提交的變更，不計入落後`);
    if (report.wikiUncommitted) lines.push(`openwiki/：${report.wikiUncommitted} 個未提交的變更。剛更新完就先只提交 openwiki/，再執行 --strict`);
    lines.push(`可在此更新：${report.blockers.length ? `否（${report.blockers.join('；')}）` : '是'}`);
  }
  lines.push(report.checker ? `判斷依據：${report.checker} 的忽略規則與 noop 預檢` : '判斷依據：Git（未安裝 OpenWiki 套件，數字為近似值）');
  return lines.join('\n');
}

async function main(args) {
  if (args.includes('--help') || args.includes('-h')) {
    console.log(usage);
    return;
  }
  const extra = args.filter(arg => arg !== '--strict');
  if (extra.length) {
    console.error(`不認得的參數：${extra.join(' ')}\n${usage}`);
    process.exitCode = 1;
    return;
  }
  const root = tryGit(process.cwd(), ['rev-parse', '--show-toplevel'])?.trim();
  if (!root) {
    console.error('請在 Git 儲存庫內執行。');
    process.exitCode = 1;
    return;
  }
  const openwiki = await loadOpenWiki(root);
  const report = await analyze({ root, openwiki });
  console.log(format(report));
  if (args.includes('--strict')) {
    const problems = strictProblems(report);
    if (problems.length) {
      console.error(`--strict 未通過：${problems.join('；')}。依 docs/development/OPENWIKI.md 更新 wiki 後再執行。`);
      process.exitCode = 1;
    } else {
      console.log('--strict 通過。');
    }
  }
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { analyze, format, loadOpenWiki, strictProblems, LABELS };
