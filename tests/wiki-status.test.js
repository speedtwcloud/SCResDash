const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { analyze, loadOpenWiki, strictProblems } = require('../scripts/wiki-status');

const REPO = path.resolve(__dirname, '..');
const SCRIPT = path.join(REPO, 'scripts', 'wiki-status.js');
const hasOpenWiki = fs.existsSync(path.join(REPO, 'node_modules', 'openwiki', 'package.json'));

function git(cwd, args, date) {
  const env = { ...process.env, GIT_CONFIG_NOSYSTEM: '1' };
  if (date) Object.assign(env, { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date });
  return execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim();
}

function write(root, file, text) {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
}

function commit(root, message, date = '2026-12-01 00:00:00 +0000') {
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '--no-gpg-sign', '-m', message], date);
  return git(root, ['rev-parse', 'HEAD']);
}

function metadata(gitHead, status = 'complete', language = 'zh-TW') {
  return `${JSON.stringify({ updatedAt: '2026-12-01T00:00:00.000Z', command: 'update', gitHead, model: 'host-agent/test', status, language }, null, 2)}\n`;
}

// 一個剛完成 wiki 更新的最小儲存庫：基準提交之後只多了一個 wiki 提交。
function createRepo(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wiki-status-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  git(root, ['init', '-q', '-b', 'main']);
  git(root, ['config', 'user.email', 'test@example.com']);
  git(root, ['config', 'user.name', 'Wiki Status Test']);
  write(root, '.gitignore', 'node_modules\n');
  write(root, '.openwikiignore', 'tmp/\n');
  write(root, 'src/app.js', 'module.exports = 1;\n');
  write(root, 'openwiki/quickstart.md', '# Quickstart\n');
  write(root, 'openwiki/.claims/quickstart.json', JSON.stringify({
    schemaVersion: 1,
    claims: [{ id: 'claim_app', statement: 'app', evidence: [{ resource: 'repo://src/app.js#L1-L1', version: 'test' }] }],
  }));
  const base = commit(root, 'base');
  write(root, 'openwiki/.last-update.json', metadata(base));
  commit(root, 'wiki', '2026-12-01 01:00:00 +0000');
  return { root, base };
}

// 以 OpenWiki 自己的方式寫入引用，版本對應目前的檔案內容。
async function cite(root, openwiki, ...claims) {
  const resolver = new openwiki.RepositoryEvidenceResolver({ rootDir: root });
  const sidecar = { schemaVersion: 1, pageVersion: `sha256:${createHash('sha256').update('page').digest('hex')}`, claims: [] };
  for (const [index, resources] of claims.entries()) {
    const evidence = [];
    for (const resource of resources) evidence.push((await resolver.resolve(`repo://${resource}`)).evidence);
    sidecar.claims.push({ id: `claim_${String(index).padStart(32, '0')}`, statement: `claim ${index}`, evidence });
  }
  write(root, 'openwiki/.claims/quickstart.json', JSON.stringify(sidecar));
  commit(root, 'claims');
}

test('a completed update followed only by its wiki commit is synced', async (t) => {
  const { root } = createRepo(t);
  const report = await analyze({ root });
  assert.equal(report.state, 'synced');
  assert.deepEqual(report.files, []);
  assert.deepEqual(report.blockers, []);
  assert.equal(report.remind, false);
  assert.deepEqual(strictProblems(report), ['未安裝 OpenWiki 套件，先執行 npm ci']);
});

test('source commits after the baseline are reported as behind with affected pages and new files', async (t) => {
  const { root } = createRepo(t);
  write(root, 'src/app.js', 'module.exports = 2;\n');
  write(root, 'src/new.js', 'module.exports = 3;\n');
  commit(root, 'feature', '2026-12-02 00:00:00 +0000');
  const report = await analyze({ root, now: Date.parse('2026-12-05T00:00:00Z') });
  assert.equal(report.state, 'behind');
  assert.equal(report.commits.length, 1);
  assert.deepEqual(report.files, ['src/app.js', 'src/new.js']);
  assert.deepEqual(report.affectedPages, [{ page: 'quickstart.md', claims: 1 }]);
  assert.deepEqual(report.newUncited, ['src/new.js']);
  assert.equal(report.oldestPending.ageDays, 3);
  assert.equal(report.remind, false);
  assert.ok(strictProblems(report).includes('狀態為「有累積變更」'));
});

test('the seven-day reminder depends on the oldest uncovered commit, not on the last update', async (t) => {
  const { root } = createRepo(t);
  const later = Date.parse('2026-12-30T00:00:00Z');
  assert.equal((await analyze({ root, now: later })).remind, false);
  write(root, 'src/app.js', 'module.exports = 2;\n');
  commit(root, 'feature', '2026-12-20 00:00:00 +0000');
  assert.equal((await analyze({ root, now: Date.parse('2026-12-26T00:00:00Z') })).remind, false);
  const report = await analyze({ root, now: Date.parse('2026-12-27T00:00:00Z') });
  assert.equal(report.oldestPending.ageDays, 7);
  assert.equal(report.remind, true);
});

test('wiki-only and .openwikiignore changes stay synced', async (t) => {
  const { root } = createRepo(t);
  write(root, 'tmp/notes.txt', 'scratch\n');
  write(root, 'openwiki/extra.md', '# Extra\n');
  commit(root, 'ignored');
  assert.equal((await analyze({ root })).state, 'synced');
});

test('uncommitted changes are not counted as behind but block updating and --strict', async (t) => {
  const { root } = createRepo(t);
  write(root, 'src/app.js', 'module.exports = 2;\n');
  const report = await analyze({ root });
  assert.equal(report.state, 'synced');
  assert.deepEqual(report.uncommitted, ['src/app.js']);
  assert.match(report.blockers.join(), /工作樹有 1 個未提交的變更/);
  assert.ok(strictProblems(report).includes('工作樹有未提交的變更'));
});

test('an interrupted run is reported from the metadata or from any worktree', async (t) => {
  const { root, base } = createRepo(t);
  write(root, 'openwiki/.last-update.json', metadata(base, 'interrupted'));
  commit(root, 'interrupted');
  assert.equal((await analyze({ root })).state, 'interrupted');

  write(root, 'openwiki/.last-update.json', metadata(base));
  commit(root, 'complete again');
  const other = `${root}-other`;
  t.after(() => fs.rmSync(other, { recursive: true, force: true }));
  git(root, ['worktree', 'add', '-q', '--detach', other]);
  write(other, 'openwiki/.run.json', '{}\n');
  const report = await analyze({ root });
  assert.equal(report.state, 'interrupted');
  assert.equal(report.runs.length, 1);
  assert.equal(report.runs[0].current, false);
  assert.match(report.blockers.join(), /另一個 worktree 正在更新/);
});

test('missing metadata or a baseline outside local history cannot be judged', async (t) => {
  const { root } = createRepo(t);
  write(root, 'openwiki/.last-update.json', metadata('0'.repeat(40)));
  assert.equal((await analyze({ root })).state, 'unknown');
  fs.rmSync(path.join(root, 'openwiki/.last-update.json'));
  const report = await analyze({ root });
  assert.equal(report.state, 'unknown');
  assert.ok(strictProblems(report).includes('狀態為「無法判斷」'));
});

test('a ref such as the parent of a release tag is judged from its own history', async (t) => {
  const { root } = createRepo(t);
  write(root, 'package.json', '{"version":"1.0.0"}\n');
  commit(root, 'release 1.0.0');
  git(root, ['tag', 'v1.0.0']);
  assert.equal((await analyze({ root, ref: 'v1.0.0^' })).state, 'synced');

  write(root, 'src/app.js', 'module.exports = 2;\n');
  commit(root, 'feature');
  write(root, 'package.json', '{"version":"1.1.0"}\n');
  commit(root, 'release 1.1.0');
  git(root, ['tag', 'v1.1.0']);
  assert.equal((await analyze({ root, ref: 'v1.1.0^' })).state, 'behind');
  assert.equal((await analyze({ root, ref: 'v9.9.9^' })).state, 'unknown');
});

test('the CLI only exits non-zero with --strict', async (t) => {
  const { root } = createRepo(t);
  const plain = spawnSync(process.execPath, [SCRIPT], { cwd: root, encoding: 'utf8' });
  assert.equal(plain.status, 0);
  assert.match(plain.stdout, /OpenWiki：已同步/);
  const strict = spawnSync(process.execPath, [SCRIPT, '--strict'], { cwd: root, encoding: 'utf8' });
  assert.equal(strict.status, 1);
  assert.match(strict.stderr, /npm ci/);
});

test('the pinned OpenWiki package still provides the helpers wiki:status relies on', { skip: !hasOpenWiki && 'node_modules/openwiki is not installed' }, async (t) => {
  const openwiki = await loadOpenWiki(REPO);
  assert.ok(openwiki, 'OpenWiki 內部 API 已變更，請更新 scripts/wiki-status.js');

  const { root } = createRepo(t);
  // 讓暫存儲存庫使用本專案安裝的 OpenWiki，走與實際執行相同的路徑。
  fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(root, 'node_modules'), 'junction');
  await cite(root, openwiki, ['src/app.js#L1-L1']);
  const synced = await analyze({ root, openwiki });
  assert.equal(synced.state, 'synced');
  assert.deepEqual(synced.citations, { claims: 1, lineEndings: 0, invalid: [], error: '' });
  assert.deepEqual(strictProblems(synced), []);
  const cli = spawnSync(process.execPath, [SCRIPT, '--strict'], { cwd: root, encoding: 'utf8' });
  assert.equal(cli.status, 0, cli.stderr);
  assert.match(cli.stdout, new RegExp(`OpenWiki ${openwiki.version}`));

  // 更新完成、尚未提交時：不判成無法判斷，而是提示先提交，--strict 仍擋下。
  write(root, 'openwiki/quickstart.md', '# Quickstart\n\nUpdated.\n');
  const pending = await analyze({ root, openwiki });
  assert.equal(pending.state, 'synced');
  assert.equal(pending.wikiUncommitted, 1);
  assert.match(strictProblems(pending).join(), /openwiki\/ 有未提交的變更/);
  commit(root, 'wiki pages');
  assert.deepEqual(strictProblems(await analyze({ root, openwiki })), []);

  write(root, 'tmp/notes.txt', 'scratch\n');
  commit(root, 'ignored only');
  assert.equal((await analyze({ root, openwiki })).state, 'synced');
  write(root, 'src/app.js', 'module.exports = 2;\n');
  commit(root, 'feature');
  assert.equal((await analyze({ root, openwiki })).state, 'behind');
});

test('citations tell line endings apart from changed, moved and missing sources', { skip: !hasOpenWiki && 'node_modules/openwiki is not installed' }, async (t) => {
  const openwiki = await loadOpenWiki(REPO);
  const lines = prefix => Array.from({ length: 12 }, (_, index) => `${prefix}${index + 1};`);
  const text = (rows, ending = '\n') => rows.map(row => `${row}${ending}`).join('');
  const setup = async () => {
    const { root } = createRepo(t);
    write(root, 'src/a.js', text(lines('a')));
    write(root, 'src/b.js', text(lines('b')));
    commit(root, 'sources');
    await cite(root, openwiki, ['src/a.js#L5-L7', 'src/b.js#L5-L8'], ['src/a.js']);
    return root;
  };
  const inspect = async (root) => {
    const report = await analyze({ root, openwiki });
    return { ...report.citations, blocked: strictProblems(report).some(problem => problem.includes('引用')), blockers: report.blockers.join() };
  };
  const first = 'claim_00000000000000000000000000000000';

  const root = await setup();
  assert.deepEqual(await inspect(root).then(({ claims, lineEndings, invalid, blocked }) => ({ claims, lineEndings, invalid, blocked })),
    { claims: 2, lineEndings: 0, invalid: [], blocked: false });

  // 只有換行不同：提醒改用別的 checkout 更新，但不擋發版。
  write(root, 'src/a.js', text(lines('a'), '\r\n'));
  let found = await inspect(root);
  assert.deepEqual([found.lineEndings, found.invalid, found.blocked], [2, [], false]);
  assert.match(found.blockers, /全新的 worktree/);

  // 引用的段落下移，換行也不同，內容仍然相同。
  write(root, 'src/a.js', text(['new;', ...lines('a')], '\r\n'));
  found = await inspect(root);
  assert.deepEqual(found.invalid.map(item => item.resources), [['src/a.js']]);
  assert.equal(found.lineEndings, 1);

  // 同一條 Claim 的一筆引用只有換行不同，另一筆真的改變。OpenWiki 的預檢只會列出前者。
  write(root, 'src/a.js', text(lines('a'), '\r\n'));
  write(root, 'src/b.js', text(lines('b').with(5, 'changed;')));
  found = await inspect(root);
  assert.deepEqual(found.invalid, [{ page: 'quickstart.md', claim: first, resources: ['src/b.js#L5-L8'] }]);
  assert.equal(found.blocked, true);

  // 其他空白差異與混合換行都不算只有換行不同。
  for (const source of [text(lines('a')).trimEnd(), `\uFEFF${text(lines('a'))}`, text(lines('a')).replace('a6;\n', 'a6; \n'), text(lines('a')).replace('a6;\n', 'a6;\r')]) {
    const other = await setup();
    write(other, 'src/a.js', source);
    assert.ok((await inspect(other)).invalid.some(item => item.resources.includes('src/a.js')), JSON.stringify(source));
  }
  const mixed = await setup();
  write(mixed, 'src/a.js', text(lines('a')).replace('a6;\n', 'a6;\r\n'));
  assert.equal((await inspect(mixed)).lineEndings, 2);

  // 段落移動後有多處相同文字，或檔案已移除，都無法確認。
  const moved = await setup();
  const block = lines('b').slice(4, 8);
  write(moved, 'src/b.js', text(['x;', ...block, 'y;', ...block, 'z;'], '\r\n'));
  assert.deepEqual((await inspect(moved)).invalid.map(item => item.claim), [first]);
  fs.rmSync(path.join(moved, 'src/b.js'));
  assert.deepEqual((await inspect(moved)).invalid.map(item => item.resources), [['src/b.js#L5-L8']]);
});

test('citations that cannot be checked never pass --strict', { skip: !hasOpenWiki && 'node_modules/openwiki is not installed' }, async (t) => {
  const { ClaimsStore, ...changed } = await loadOpenWiki(REPO);
  assert.equal(typeof ClaimsStore, 'function', 'OpenWiki 內部 API 已變更，請更新 scripts/wiki-status.js');
  const { root } = createRepo(t);
  assert.match(strictProblems(await analyze({ root, openwiki: changed })).join(), /無法檢查引用/);
  // createRepo 寫入的 Claims 檔不完整，OpenWiki 會拒絕讀取。
  const openwiki = { ...changed, ClaimsStore };
  assert.match(strictProblems(await analyze({ root, openwiki })).join(), /無法檢查引用/);

  // 只有一頁少了引用紀錄，或引用紀錄沒有對應的頁面，其他頁面有效也不算通過。
  await cite(root, openwiki, ['src/app.js']);
  assert.doesNotMatch(strictProblems(await analyze({ root, openwiki })).join(), /引用/);
  const sidecar = fs.readFileSync(path.join(root, 'openwiki/.claims/quickstart.json'), 'utf8');
  write(root, 'openwiki/operations/update.md', '# Update\n');
  assert.match(strictProblems(await analyze({ root, openwiki })).join(), /對不上：openwiki\/operations\/update\.md/);
  fs.rmSync(path.join(root, 'openwiki/operations/update.md'));
  write(root, 'openwiki/.claims/removed.json', sidecar);
  assert.match(strictProblems(await analyze({ root, openwiki })).join(), /對不上：openwiki\/removed\.md/);
});
