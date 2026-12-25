const { execFileSync } = require('node:child_process');
const { existsSync, readFileSync, statSync } = require('node:fs');
const { dirname, relative, resolve } = require('node:path');
const { marked } = require('marked');

const root = resolve(__dirname, '..');
// 部署封包內的 README 以完整網址連回主分支，這些檔案也要存在。
const REPOSITORY = /^https:\/\/github\.com\/speedtwcloud\/SCResDash\/(?:blob|raw|tree)\/main\//i;
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', '*.md'], {
  cwd: root,
  encoding: 'utf8',
}).split('\0').filter(Boolean);

const documents = new Map();
function tokens(file) {
  if (!documents.has(file)) documents.set(file, marked.lexer(readFileSync(file, 'utf8')));
  return documents.get(file);
}

const plainText = (items) => items.map(item => (item.tokens ? plainText(item.tokens) : item.text ?? '')).join('');

// GitHub 由標題產生錨點：轉小寫、移除標點、空白改為連字號，重複的標題加上編號。
const anchorsByFile = new Map();
function anchors(file) {
  if (anchorsByFile.has(file)) return anchorsByFile.get(file);
  const found = new Set();
  marked.walkTokens(tokens(file), (token) => {
    if (token.type === 'html') for (const [, id] of token.text.matchAll(/\s(?:id|name)="([^"]+)"/g)) found.add(id);
    if (token.type !== 'heading') return;
    const slug = plainText(token.tokens).trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '').replaceAll(' ', '-');
    let name = slug;
    for (let count = 1; found.has(name); count++) name = `${slug}-${count}`;
    found.add(name);
  });
  anchorsByFile.set(file, found);
  return found;
}

function problem(source, href) {
  const [, address, anchor] = /^([^#]*)(?:#(.*))?$/s.exec(href);
  const name = decodeURIComponent(address.replace(REPOSITORY, '').replace(/\?.*$/s, ''));
  const target = REPOSITORY.test(address) ? resolve(root, name) : name ? resolve(dirname(source), name) : source;
  if (!existsSync(target)) return '找不到檔案或目錄';
  if (!anchor || !target.endsWith('.md') || !statSync(target).isFile()) return '';
  return anchors(target).has(decodeURIComponent(anchor)) ? '' : `${relative(root, target).replaceAll('\\', '/')} 沒有這個標題`;
}

let checked = 0;
let broken = 0;
for (const file of files) {
  const source = resolve(root, file);
  if (!existsSync(source)) continue;
  marked.walkTokens(tokens(source), (token) => {
    if (token.type !== 'link' && token.type !== 'image') return;
    const { href } = token;
    if (!href || (/^(?:[a-z][a-z\d+.-]*:|\/|\?)/i.test(href) && !REPOSITORY.test(href))) return;

    checked++;
    let reason;
    try {
      reason = problem(source, href);
    } catch {
      reason = '網址格式不正確';
    }
    if (!reason) return;
    console.error(`${file}: ${href}（${reason}）`);
    broken++;
  });
}

if (broken) {
  console.error(`有 ${broken} 個 Markdown 連結找不到檔案、目錄或標題。`);
  process.exitCode = 1;
} else {
  console.log(`已檢查 ${checked} 個 Markdown 連結，檔案與標題均存在。`);
}
